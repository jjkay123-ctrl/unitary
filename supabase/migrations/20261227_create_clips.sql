-- Applied to Supabase project xyjpstrnyeiqhbajkxbs.
-- Public media URLs are used for published Clips. The public bucket intentionally
-- has no SELECT policy, so clients cannot list the entire bucket through Storage.

create table if not exists public.clips (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  caption text not null default '',
  mentions text[] not null default '{}',
  hashtags text[] not null default '{}',
  tagged_user_ids uuid[] not null default '{}',
  location text,
  music_title text,
  overlays jsonb not null default '[]'::jsonb,
  trim_start double precision not null default 0,
  trim_end double precision,
  video_url_high text not null,
  video_url_low text not null,
  thumbnail_url text not null,
  duration_seconds double precision not null,
  width integer not null,
  height integer not null,
  status text not null default 'ready'
    check (status in ('processing','ready','failed')),
  created_at timestamptz not null default now()
);

create index if not exists clips_ready_created_idx
  on public.clips(status, created_at desc);
create index if not exists clips_user_created_idx
  on public.clips(user_id, created_at desc);

alter table public.clips enable row level security;
grant select, insert, update, delete on public.clips to authenticated;

drop policy if exists "Clips are visible to signed-in users" on public.clips;
create policy "Clips are visible to signed-in users"
  on public.clips for select to authenticated
  using (status = 'ready');

drop policy if exists "Users can publish their own Clips" on public.clips;
create policy "Users can publish their own Clips"
  on public.clips for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can edit their own Clips" on public.clips;
create policy "Users can edit their own Clips"
  on public.clips for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own Clips" on public.clips;
create policy "Users can delete their own Clips"
  on public.clips for delete to authenticated
  using (auth.uid() = user_id);

insert into storage.buckets
  (id, name, public, file_size_limit, allowed_mime_types)
values
  ('clips', 'clips', true, 104857600,
   array['video/mp4','video/webm','video/quicktime','image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = 104857600,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view Clip media" on storage.objects;
drop policy if exists "Users can upload their own Clip media" on storage.objects;
create policy "Users can upload their own Clip media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'clips'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete their own Clip media" on storage.objects;
create policy "Users can delete their own Clip media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'clips'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
