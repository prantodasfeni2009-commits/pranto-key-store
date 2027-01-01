create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Pranto',
  role text not null default 'user' check (role in ('user', 'owner')),
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  group_name text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  platform text not null check (char_length(platform) between 1 and 80),
  category text not null check (char_length(category) between 1 and 80),
  public_username text,
  description text not null default '' check (char_length(description) <= 1200),
  thumbnail_url text,
  screenshot_path text,
  website_url text,
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists collections_public_newest_idx
  on public.collections (created_at desc) where visibility = 'public';
create index if not exists collections_owner_updated_idx
  on public.collections (owner_id, updated_at desc);

create or replace view public.public_collections with (security_invoker = true) as
  select id, title, platform, category, public_username, description, thumbnail_url,
         website_url, visibility, created_at, updated_at
  from public.collections
  where visibility = 'public';
revoke select on public.collections from anon;
grant select (id, title, platform, category, public_username, description, thumbnail_url,
              website_url, visibility, created_at, updated_at)
  on public.collections to anon;
grant select on public.public_collections to anon, authenticated;

create table if not exists public.private_credentials (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null unique references public.collections(id) on delete cascade,
  encrypted_username text not null default '',
  username_iv text not null default '',
  encrypted_password text not null default '',
  password_iv text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.collections to authenticated;
grant select, insert, update, delete on public.private_credentials to authenticated;

create or replace function public.update_my_display_name(new_display_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or char_length(trim(new_display_name)) not between 1 and 80 then
    raise exception 'A display name between 1 and 80 characters is required';
  end if;
  update public.profiles set display_name = trim(new_display_name) where id = auth.uid();
end;
$$;
revoke all on function public.update_my_display_name(text) from public;
grant execute on function public.update_my_display_name(text) to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'Pranto')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.collections enable row level security;
alter table public.private_credentials enable row level security;

drop policy if exists "Profiles are readable by their owner" on public.profiles;
create policy "Profiles are readable by their owner"
  on public.profiles for select to authenticated using (id = (select auth.uid()));

drop policy if exists "Owner manages own categories" on public.categories;
create policy "Owner manages own categories"
  on public.categories for all to authenticated
  using (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
  ))
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
  ));

drop policy if exists "Published collections are public" on public.collections;
create policy "Published collections are public"
  on public.collections for select to anon, authenticated using (visibility = 'public');
drop policy if exists "Owner reads own collections" on public.collections;
create policy "Owner reads own collections"
  on public.collections for select to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
    )
  );
drop policy if exists "Owner inserts own collections" on public.collections;
create policy "Owner inserts own collections"
  on public.collections for insert to authenticated with check (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
    )
  );
drop policy if exists "Owner updates own collections" on public.collections;
create policy "Owner updates own collections"
  on public.collections for update to authenticated
  using (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
  ))
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
  ));
drop policy if exists "Owner deletes own collections" on public.collections;
create policy "Owner deletes own collections"
  on public.collections for delete to authenticated using (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner'
    )
  );

drop policy if exists "Owner manages own encrypted credentials" on public.private_credentials;
create policy "Owner manages own encrypted credentials"
  on public.private_credentials for all to authenticated
  using (exists (
    select 1 from public.collections c
    join public.profiles p on p.id = c.owner_id
    where c.id = collection_id and c.owner_id = (select auth.uid()) and p.role = 'owner'
  ))
  with check (exists (
    select 1 from public.collections c
    join public.profiles p on p.id = c.owner_id
    where c.id = collection_id and c.owner_id = (select auth.uid()) and p.role = 'owner'
  ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('collection-thumbnails', 'collection-thumbnails', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('private-screenshots', 'private-screenshots', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Public can read collection thumbnails" on storage.objects;
create policy "Public can read collection thumbnails"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'collection-thumbnails');
drop policy if exists "Owner uploads own collection media" on storage.objects;
create policy "Owner uploads own collection media"
  on storage.objects for insert to authenticated with check (
    bucket_id in ('collection-thumbnails', 'private-screenshots')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner')
  );
drop policy if exists "Owner updates own collection media" on storage.objects;
create policy "Owner updates own collection media"
  on storage.objects for update to authenticated using (
    bucket_id in ('collection-thumbnails', 'private-screenshots')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner')
  );
drop policy if exists "Owner deletes own collection media" on storage.objects;
create policy "Owner deletes own collection media"
  on storage.objects for delete to authenticated using (
    bucket_id in ('collection-thumbnails', 'private-screenshots')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner')
  );
