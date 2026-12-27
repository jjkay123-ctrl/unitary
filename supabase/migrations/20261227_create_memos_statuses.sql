-- Memos: private, audience-aware 24-hour status updates.
-- Media is stored in a PRIVATE bucket so signed URL reads are subject to Storage RLS.
create table if not exists public.statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_url text,
  thumbnail_url text,
  media_type text not null check (media_type in ('photo','video','text')),
  caption text not null default '',
  text_content text,
  background_color text,
  font_style text not null default 'sans',
  overlays jsonb not null default '[]'::jsonb,
  audience_type text not null default 'contacts' check (audience_type in ('contacts','except','only')),
  audience_user_ids uuid[] not null default '{}'::uuid[],
  duration_seconds integer not null default 5 check (duration_seconds between 1 and 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint statuses_expiry_window check (expires_at > created_at and expires_at <= created_at + interval '24 hours'),
  constraint statuses_media_required check (
    (media_type = 'text' and coalesce(text_content,'') <> '') or
    (media_type in ('photo','video') and coalesce(media_url,'') <> '')
  )
);
create index if not exists statuses_user_created_idx on public.statuses(user_id, created_at desc);
create index if not exists statuses_expiry_idx on public.statuses(expires_at);
create index if not exists statuses_audience_ids_idx on public.statuses using gin(audience_user_ids);

create table if not exists public.status_views (
  id uuid primary key default gen_random_uuid(),
  status_id uuid not null references public.statuses(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  constraint status_views_unique unique(status_id, viewer_id)
);
create index if not exists status_views_status_idx on public.status_views(status_id, viewed_at desc);

-- Reuse the existing one-to-one chat table for replies, keeping a structured
-- reference so the chat UI can render the quoted status preview.
alter table public.unitary_messages add column if not exists status_reply jsonb;

alter table public.statuses enable row level security;
alter table public.status_views enable row level security;

drop policy if exists "Statuses visible to allowed followers" on public.statuses;
create policy "Statuses visible to allowed followers" on public.statuses
for select to authenticated
using (
  user_id = (select auth.uid())
  or (
    expires_at > now()
    and exists (
      select 1 from public.follows f
      where f.follower_id = (select auth.uid())
        and f.following_id = statuses.user_id
    )
    and (
      audience_type = 'contacts'
      or (audience_type = 'except' and not ((select auth.uid()) = any(coalesce(audience_user_ids, '{}'::uuid[]))))
      or (audience_type = 'only' and (select auth.uid()) = any(coalesce(audience_user_ids, '{}'::uuid[])))
    )
  )
);

drop policy if exists "Users publish own statuses" on public.statuses;
create policy "Users publish own statuses" on public.statuses
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and expires_at > now()
  and expires_at <= now() + interval '24 hours'
  and duration_seconds between 1 and 60
);

drop policy if exists "Users update own statuses" on public.statuses;
create policy "Users update own statuses" on public.statuses
for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and expires_at > now()
  and expires_at <= created_at + interval '24 hours'
);

drop policy if exists "Users delete own statuses" on public.statuses;
create policy "Users delete own statuses" on public.statuses
for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Viewers record their own status views" on public.status_views;
create policy "Viewers record their own status views" on public.status_views
for insert to authenticated
with check (
  viewer_id = (select auth.uid())
  and exists (
    select 1 from public.statuses s
    where s.id = status_id and s.user_id <> (select auth.uid())
      and s.expires_at > now()
  )
);

drop policy if exists "Viewers and owners read status views" on public.status_views;
create policy "Viewers and owners read status views" on public.status_views
for select to authenticated
using (
  viewer_id = (select auth.uid())
  or exists (
    select 1 from public.statuses s
    where s.id = status_id and s.user_id = (select auth.uid())
  )
);

grant select, insert, update, delete on public.statuses to authenticated;
grant select, insert on public.status_views to authenticated;
grant select, insert, update on public.unitary_messages to authenticated;

-- Private bucket: 16 MB hard cap protects the fallback path if WASM encoding fails.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('status', 'status', false, 16777216, array['image/jpeg','video/mp4'])
on conflict (id) do update set
  public = false,
  file_size_limit = 16777216,
  allowed_mime_types = array['image/jpeg','video/mp4'];

drop policy if exists "Status media upload own folder" on storage.objects;
create policy "Status media upload own folder" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'status'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Status media visible to allowed viewers" on storage.objects;
create policy "Status media visible to allowed viewers" on storage.objects
for select to authenticated
using (
  bucket_id = 'status'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.statuses s
      where s.id::text = (storage.foldername(name))[2]
        and s.user_id::text = (storage.foldername(name))[1]
        and s.expires_at > now()
        and exists (
          select 1 from public.follows f
          where f.follower_id = (select auth.uid())
            and f.following_id = s.user_id
        )
        and (
          s.audience_type = 'contacts'
          or (s.audience_type = 'except' and not ((select auth.uid()) = any(coalesce(s.audience_user_ids, '{}'::uuid[]))))
          or (s.audience_type = 'only' and (select auth.uid()) = any(coalesce(s.audience_user_ids, '{}'::uuid[])))
        )
    )
  )
);

drop policy if exists "Status media delete own folder" on storage.objects;
create policy "Status media delete own folder" on storage.objects
for delete to authenticated
using (
  bucket_id = 'status'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);


-- Views can only be recorded by a viewer who is allowed to see the status.
drop policy if exists "Viewers record their own status views" on public.status_views;
create policy "Viewers record their own status views" on public.status_views
for insert to authenticated
with check (
  viewer_id = (select auth.uid())
  and exists (
    select 1
    from public.statuses s
    join public.follows f
      on f.follower_id = (select auth.uid())
     and f.following_id = s.user_id
    where s.id = status_id
      and s.user_id <> (select auth.uid())
      and s.expires_at > now()
      and (
        s.audience_type = 'contacts'
        or (s.audience_type = 'except' and not ((select auth.uid()) = any(coalesce(s.audience_user_ids, '{}'::uuid[]))))
        or (s.audience_type = 'only' and (select auth.uid()) = any(coalesce(s.audience_user_ids, '{}'::uuid[])))
      )
  )
);


-- Expiry is enforced by RLS for both rows and private media, including the owner's view.
drop policy if exists "Statuses visible to allowed followers" on public.statuses;
create policy "Statuses visible to allowed followers" on public.statuses
for select to authenticated
using (
  expires_at > now()
  and (
    user_id = (select auth.uid())
    or (
      exists (
        select 1 from public.follows f
        where f.follower_id = (select auth.uid())
          and f.following_id = statuses.user_id
      )
      and (
        audience_type = 'contacts'
        or (audience_type = 'except' and not ((select auth.uid()) = any(coalesce(audience_user_ids, '{}'::uuid[]))))
        or (audience_type = 'only' and (select auth.uid()) = any(coalesce(audience_user_ids, '{}'::uuid[])))
      )
    )
  )
);

drop policy if exists "Status media visible to allowed viewers" on storage.objects;
create policy "Status media visible to allowed viewers" on storage.objects
for select to authenticated
using (
  bucket_id = 'status'
  and exists (
    select 1 from public.statuses s
    where s.id::text = (storage.foldername(name))[2]
      and s.user_id::text = (storage.foldername(name))[1]
      and s.expires_at > now()
      and (
        s.user_id = (select auth.uid())
        or (
          exists (
            select 1 from public.follows f
            where f.follower_id = (select auth.uid())
              and f.following_id = s.user_id
          )
          and (
            s.audience_type = 'contacts'
            or (s.audience_type = 'except' and not ((select auth.uid()) = any(coalesce(s.audience_user_ids, '{}'::uuid[]))))
            or (s.audience_type = 'only' and (select auth.uid()) = any(coalesce(s.audience_user_ids, '{}'::uuid[])))
          )
        )
      )
  )
);
