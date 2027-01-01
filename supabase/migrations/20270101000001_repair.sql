-- Run this file in Supabase SQL Editor if an earlier migration was interrupted.
-- It is safe to rerun.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('collection-thumbnails', 'collection-thumbnails', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('private-screenshots', 'private-screenshots', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read collection thumbnails" on storage.objects;
create policy "Public can read collection thumbnails"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'collection-thumbnails');

drop policy if exists "Owner uploads own collection media" on storage.objects;
create policy "Owner uploads own collection media"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('collection-thumbnails', 'private-screenshots')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Owner updates own collection media" on storage.objects;
create policy "Owner updates own collection media"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('collection-thumbnails', 'private-screenshots')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('collection-thumbnails', 'private-screenshots')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Owner deletes own collection media" on storage.objects;
create policy "Owner deletes own collection media"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('collection-thumbnails', 'private-screenshots')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
