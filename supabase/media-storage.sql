-- Unitary media storage for profile photos, post images, and Reels.
-- Safe to run more than once; does not remove existing data.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('unitary-media','unitary-media',true,104857600,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public=true,file_size_limit=104857600,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Unitary media is publicly readable" on storage.objects;
create policy "Unitary media is publicly readable" on storage.objects for select using (bucket_id='unitary-media');
drop policy if exists "Members upload to own media folder" on storage.objects;
create policy "Members upload to own media folder" on storage.objects for insert to authenticated with check (bucket_id='unitary-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Members update own media" on storage.objects;
create policy "Members update own media" on storage.objects for update to authenticated using (bucket_id='unitary-media' and (storage.foldername(name))[1]=(select auth.uid())::text) with check (bucket_id='unitary-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Members delete own media" on storage.objects;
create policy "Members delete own media" on storage.objects for delete to authenticated using (bucket_id='unitary-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
