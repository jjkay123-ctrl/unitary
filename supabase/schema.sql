-- Unitary initial Supabase schema
-- Apply in the Supabase SQL Editor. Safe to re-run; it does not delete existing data.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default '',
  bio text not null default '',
  avatar_path text,
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  media_path text,
  visibility text not null default 'public' check (visibility in ('public','followers','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_content_or_media check (length(trim(content)) > 0 or media_path is not null)
);
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_no_self check (follower_id <> following_id)
);
create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table if not exists public.unitary_documents (
  row_id text primary key,
  collection_name text not null,
  document_id text not null,
  parent_id text,
  owner_id uuid references auth.users(id) on delete cascade,
  visibility text not null default 'private' check (visibility in ('public','private','followers')),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists posts_created_at_idx on public.posts(created_at desc);
create index if not exists posts_user_id_idx on public.posts(user_id, created_at desc);
create index if not exists comments_post_id_idx on public.comments(post_id, created_at);
create index if not exists comments_user_id_idx on public.comments(user_id);
create index if not exists follows_following_id_idx on public.follows(following_id);
create index if not exists post_likes_user_id_idx on public.post_likes(user_id);
create index if not exists documents_collection_idx on public.unitary_documents(collection_name, document_id);
create index if not exists documents_owner_idx on public.unitary_documents(owner_id);

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.follows enable row level security;
alter table public.post_likes enable row level security;
alter table public.comments enable row level security;
alter table public.unitary_documents enable row level security;

drop policy if exists "Profiles are viewable" on public.profiles;
create policy "Profiles are viewable" on public.profiles for select to anon, authenticated using (true);
drop policy if exists "Users create own profile" on public.profiles;
create policy "Users create own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Posts visible by audience" on public.posts;
create policy "Posts visible by audience" on public.posts for select to anon, authenticated using (
  (visibility = 'public' and exists (select 1 from public.profiles p where p.id = user_id and p.is_private = false))
  or user_id = (select auth.uid())
  or (visibility in ('followers','public') and exists (
    select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = user_id
  ))
);
drop policy if exists "Users create own posts" on public.posts;
create policy "Users create own posts" on public.posts for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users update own posts" on public.posts;
create policy "Users update own posts" on public.posts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete own posts" on public.posts;
create policy "Users delete own posts" on public.posts for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Follows are visible" on public.follows;
create policy "Follows are visible" on public.follows for select to anon, authenticated using (true);
drop policy if exists "Users follow from own account" on public.follows;
create policy "Users follow from own account" on public.follows for insert to authenticated with check ((select auth.uid()) = follower_id and follower_id <> following_id);
drop policy if exists "Users unfollow from own account" on public.follows;
create policy "Users unfollow from own account" on public.follows for delete to authenticated using ((select auth.uid()) = follower_id);

drop policy if exists "Likes visible with posts" on public.post_likes;
create policy "Likes visible with posts" on public.post_likes for select to anon, authenticated using (exists (select 1 from public.posts p where p.id = post_id));
drop policy if exists "Users like as themselves" on public.post_likes;
create policy "Users like as themselves" on public.post_likes for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.posts p where p.id = post_id));
drop policy if exists "Users remove own likes" on public.post_likes;
create policy "Users remove own likes" on public.post_likes for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Comments visible with posts" on public.comments;
create policy "Comments visible with posts" on public.comments for select to anon, authenticated using (exists (select 1 from public.posts p where p.id = post_id));
drop policy if exists "Users comment as themselves" on public.comments;
create policy "Users comment as themselves" on public.comments for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.posts p where p.id = post_id));
drop policy if exists "Users delete own comments" on public.comments;
create policy "Users delete own comments" on public.comments for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Documents visible by visibility" on public.unitary_documents;
create policy "Documents visible by visibility" on public.unitary_documents for select to anon, authenticated using (visibility = 'public' or owner_id = (select auth.uid()));
drop policy if exists "Users create own documents" on public.unitary_documents;
create policy "Users create own documents" on public.unitary_documents for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "Users update own documents" on public.unitary_documents;
create policy "Users update own documents" on public.unitary_documents for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "Users delete own documents" on public.unitary_documents;
create policy "Users delete own documents" on public.unitary_documents for delete to authenticated using (owner_id = (select auth.uid()));

create or replace function public.handle_new_unitary_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    nullif(lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username',''), '[^a-zA-Z0-9_]', '', 'g')), ''),
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_unitary_user() from public, anon, authenticated;
drop trigger if exists on_unitary_auth_user_created on auth.users;
create trigger on_unitary_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_unitary_user();

grant select on public.profiles, public.posts, public.follows, public.post_likes, public.comments to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.follows, public.post_likes, public.comments to authenticated;
grant select, insert, update, delete on public.unitary_documents to authenticated;

-- ==========================================
-- UNITARY DIRECT MESSAGES + REALTIME
-- ==========================================

create table if not exists public.unitary_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint unitary_messages_no_self_message check (sender_id <> recipient_id)
);

alter table public.unitary_messages enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'unitary_messages'
      and policyname = 'Participants read messages'
  ) then
    create policy "Participants read messages"
      on public.unitary_messages for select to authenticated
      using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'unitary_messages'
      and policyname = 'Users send messages'
  ) then
    create policy "Users send messages"
      on public.unitary_messages for insert to authenticated
      with check ((select auth.uid()) = sender_id and sender_id <> recipient_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'unitary_messages'
      and policyname = 'Recipients mark messages read'
  ) then
    create policy "Recipients mark messages read"
      on public.unitary_messages for update to authenticated
      using (recipient_id = (select auth.uid()))
      with check (recipient_id = (select auth.uid()));
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'unitary_messages'
  ) then
    alter publication supabase_realtime add table public.unitary_messages;
  end if;
end
$$;

grant select, insert, update on public.unitary_messages to authenticated;
