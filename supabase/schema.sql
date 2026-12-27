-- Two Bowls database setup
-- Paste this whole file into Supabase → SQL Editor → New query, then press Run.
-- Safe to run again: it only creates what is missing and refreshes the rules.

-- ───────────────────────── Profiles (one per person who signs up)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Cook' check (char_length(display_name) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 200),
  is_admin boolean not null default false,
  avatar text not null default '',
  created_at timestamptz not null default now()
);

-- Profile photo: a path in the photos bucket, or a Google photo link
alter table public.profiles add column if not exists avatar text not null default '';
alter table public.profiles drop constraint if exists profiles_avatar_check;
alter table public.profiles add constraint profiles_avatar_check
  check (avatar = '' or avatar like 'https://%' or avatar ~ '^[0-9a-f-]{36}/[^/]+$');

-- Create a profile automatically when someone signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
      nullif(trim(new.raw_user_meta_data->>'full_name'), ''),   -- Google sign-in
      nullif(trim(new.raw_user_meta_data->>'name'), ''),
      split_part(new.email, '@', 1), 'Cook'), 40),
    case when new.raw_user_meta_data->>'avatar_url' like 'https://%' then left(new.raw_user_meta_data->>'avatar_url', 500) else '' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Is the signed-in person an admin? (used by the rules below)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- ───────────────────────── Recipes
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  type text not null default '' check (type in ('', 'Main Dish', 'Side Dish', 'Appetizer', 'Snacks/Desserts', 'Drinks')),
  category text not null default 'Other' check (char_length(category) <= 40),
  level smallint not null default 1 check (level between 1 and 3),
  time_min integer check (time_min between 0 and 10000),
  servings numeric check (servings between 0 and 1000),
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  notes text not null default '' check (char_length(notes) <= 4000),
  source text not null default '' check (source = '' or source like 'https://%'),
  photos text[] not null default '{}' check (cardinality(photos) <= 12),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Reference links (websites or videos), up to 10 per recipe
alter table public.recipes add column if not exists links jsonb not null default '[]'::jsonb;
alter table public.recipes drop constraint if exists recipes_links_check;
alter table public.recipes add constraint recipes_links_check
  check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 10);
create index if not exists recipes_owner_idx on public.recipes(owner);
create index if not exists recipes_public_idx on public.recipes(is_public, created_at desc);

-- ───────────────────────── Saved (♥) recipes, per person
create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

-- ───────────────────────── Each person's current grocery list
create table if not exists public.grocery_lists (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  data jsonb not null default '{"sel":{},"chk":{},"extra":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── Saved shopping trips (purchase history), per person
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  date date not null default current_date,
  dishes jsonb not null default '[]'::jsonb,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists trips_user_idx on public.trips(user_id, date desc);

-- ───────────────────────── Site settings (the pinned spotlight)
create table if not exists public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb
);

-- ───────────────────────── Table access for the website
-- Newer Supabase projects don't grant this automatically. Row Level Security below
-- still decides exactly which rows each person can see or change.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.recipes, public.settings to anon, authenticated;
grant select, insert, update, delete on public.recipes, public.favorites, public.grocery_lists, public.trips to authenticated;
grant insert, update, delete on public.settings to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- Give a profile to anyone who signed up before this file was run
insert into public.profiles (id, display_name)
select u.id, left(coalesce(
    nullif(trim(u.raw_user_meta_data->>'display_name'), ''),
    nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(u.raw_user_meta_data->>'name'), ''),
    split_part(u.email, '@', 1), 'Cook'), 40)
from auth.users u
on conflict (id) do nothing;

-- Use the Google photo for anyone who hasn't set their own
update public.profiles p set avatar = left(u.raw_user_meta_data->>'avatar_url', 500)
from auth.users u
where u.id = p.id and p.avatar = '' and u.raw_user_meta_data->>'avatar_url' like 'https://%';

-- ───────────────────────── Access rules (Row Level Security)
alter table public.profiles enable row level security;
alter table public.recipes enable row level security;
alter table public.favorites enable row level security;
alter table public.grocery_lists enable row level security;
alter table public.trips enable row level security;
alter table public.settings enable row level security;

-- Profiles: everyone can see names; you can edit only your own name and bio (never is_admin)
drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select using (true);
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from anon, authenticated;
grant update (display_name, bio, avatar) on public.profiles to authenticated;

-- Recipes: public ones are visible to everyone; private ones only to their owner
drop policy if exists "read recipes" on public.recipes;
create policy "read recipes" on public.recipes for select
  using (is_public or owner = auth.uid());
drop policy if exists "add own recipes" on public.recipes;
create policy "add own recipes" on public.recipes for insert to authenticated
  with check (owner = auth.uid());
drop policy if exists "edit own recipes" on public.recipes;
create policy "edit own recipes" on public.recipes for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "delete own recipes" on public.recipes;
create policy "delete own recipes" on public.recipes for delete to authenticated
  using (owner = auth.uid() or public.is_admin());

-- Personal tables: only you can see or change your own rows
drop policy if exists "own favorites" on public.favorites;
create policy "own favorites" on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own grocery list" on public.grocery_lists;
create policy "own grocery list" on public.grocery_lists for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own trips" on public.trips;
create policy "own trips" on public.trips for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Settings: everyone can read; only admins can change
drop policy if exists "read settings" on public.settings;
create policy "read settings" on public.settings for select using (true);
drop policy if exists "admins write settings" on public.settings;
create policy "admins write settings" on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Keep updated_at fresh
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- ───────────────────────── Photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

-- People can upload, replace and delete photos only inside their own folder (<their user id>/...)
drop policy if exists "read photos" on storage.objects;
create policy "read photos" on storage.objects for select
  using (bucket_id = 'photos');
drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "update own photos" on storage.objects;
create policy "update own photos" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "delete own photos" on storage.objects;
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Refresh Supabase's API so new columns (like avatar) work right away
notify pgrst, 'reload schema';
