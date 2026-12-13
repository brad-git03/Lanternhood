-- The Last Lantern: User Profiles, Username Uniqueness, and Cloud Saves
-- Run this migration in your Supabase SQL Editor (or via `supabase db push`).

-- 1. Profiles table (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  terms_accepted_at timestamptz not null default now(),
  terms_version text not null default '2026-12-13',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_-]{3,20}$')
);

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Cloud saves table (1:1 with auth.users)
create table if not exists public.player_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.player_saves enable row level security;

drop policy if exists "Users can read own save" on public.player_saves;
create policy "Users can read own save"
  on public.player_saves
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own save" on public.player_saves;
create policy "Users can insert own save"
  on public.player_saves
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own save" on public.player_saves;
create policy "Users can update own save"
  on public.player_saves
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own save" on public.player_saves;
create policy "Users can delete own save"
  on public.player_saves
  for delete
  using (auth.uid() = user_id);

-- 3. Auto-create profile row on new auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_terms_at timestamptz;
  v_terms_ver text;
begin
  v_username := nullif(trim(coalesce(new.raw_user_meta_data->>'username', '')), '');
  if v_username is null then
    return new;
  end if;

  begin
    v_terms_at := (new.raw_user_meta_data->>'terms_accepted_at')::timestamptz;
  exception when others then
    v_terms_at := now();
  end;

  v_terms_ver := coalesce(nullif(trim(new.raw_user_meta_data->>'terms_version'), ''), '2026-12-13');

  insert into public.profiles (id, username, terms_accepted_at, terms_version)
  values (new.id, v_username, coalesce(v_terms_at, now()), v_terms_ver);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. RPC: Check if a username is available (case-insensitive)
create or replace function public.is_username_available(p_username text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := trim(coalesce(p_username, ''));
begin
  if v_clean !~ '^[A-Za-z0-9_-]{3,20}$' then
    return false;
  end if;
  return not exists (
    select 1 from public.profiles where lower(username) = lower(v_clean)
  );
end;
$$;

grant execute on function public.is_username_available(text) to anon, authenticated;

-- 5. RPC: Resolve username -> email for username-or-email Sign In
create or replace function public.get_email_by_username(p_username text)
returns text
language sql
security definer
set search_path = public, auth
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(trim(coalesce(p_username, '')))
  limit 1;
$$;

grant execute on function public.get_email_by_username(text) to anon, authenticated;
