-- The Last Lantern: System Admin Panel Allowlist & Read-Only RPCs
-- Run this migration in your Supabase SQL Editor AFTER 001_auth_and_cloud_saves.sql.
--
-- After running this migration, grant yourself admin access by running:
--   insert into public.admin_users (user_id, role, notes)
--   select id, 'superadmin', 'Initial system admin'
--   from auth.users
--   where lower(email) = lower('your-admin-email@example.com')
--   on conflict (user_id) do nothing;

-- 1. Admin allowlist table (1:1 with auth.users)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin',
  notes text,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "Admins can read own admin record" on public.admin_users;
create policy "Admins can read own admin record"
  on public.admin_users
  for select
  using (auth.uid() = user_id);

-- 2. Helper RPC: Check whether the currently authenticated user is a system admin
create or replace function public.is_current_user_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_current_user_admin() from public;
grant execute on function public.is_current_user_admin() to authenticated;

-- 3. Read-only RPC: List all registered accounts and summarized player progression
create or replace function public.admin_list_players()
returns table (
  user_id uuid,
  email text,
  username text,
  email_confirmed_at timestamptz,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  terms_version text,
  terms_accepted_at timestamptz,
  is_admin boolean,
  has_save boolean,
  save_updated_at timestamptz,
  player_name text,
  player_uid text,
  onboarded boolean,
  starter_hero_id text,
  level integer,
  xp integer,
  marks integer,
  adventurer_rank integer,
  adventurer_rank_xp integer,
  journal_chapter integer,
  crypt_highest_cleared integer,
  guild_war_rank integer,
  guild_war_trophies integer,
  claimed_runs_count integer,
  active_party jsonb,
  materials jsonb,
  gacha jsonb
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Forbidden: admin access required' using errcode = '42501';
  end if;

  return query
  select
    u.id as user_id,
    coalesce(u.email::text, '') as email,
    coalesce(
      nullif(trim(p.username), ''),
      nullif(trim(u.raw_user_meta_data->>'username'), ''),
      ''
    ) as username,
    u.email_confirmed_at,
    u.created_at,
    u.last_sign_in_at,
    p.terms_version,
    p.terms_accepted_at,
    (a.user_id is not null) as is_admin,
    (s.user_id is not null) as has_save,
    s.updated_at as save_updated_at,
    nullif(trim(s.save_data->>'playerName'), '') as player_name,
    nullif(trim(s.save_data->>'playerUid'), '') as player_uid,
    case
      when lower(coalesce(s.save_data->>'onboarded', '')) = 'true' then true
      else false
    end as onboarded,
    nullif(trim(s.save_data->>'starterHeroId'), '') as starter_hero_id,
    case
      when (s.save_data->>'level') ~ '^-?[0-9]+$' then (s.save_data->>'level')::integer
      else 1
    end as level,
    case
      when (s.save_data->>'xp') ~ '^-?[0-9]+$' then (s.save_data->>'xp')::integer
      else 0
    end as xp,
    case
      when (s.save_data->>'marks') ~ '^-?[0-9]+$' then (s.save_data->>'marks')::integer
      else 0
    end as marks,
    case
      when (s.save_data->>'adventurerRank') ~ '^-?[0-9]+$' then (s.save_data->>'adventurerRank')::integer
      else 1
    end as adventurer_rank,
    case
      when (s.save_data->>'adventurerRankXp') ~ '^-?[0-9]+$' then (s.save_data->>'adventurerRankXp')::integer
      else 0
    end as adventurer_rank_xp,
    case
      when (s.save_data->>'journalChapter') ~ '^-?[0-9]+$' then (s.save_data->>'journalChapter')::integer
      else 1
    end as journal_chapter,
    case
      when (s.save_data->>'cryptHighestCleared') ~ '^-?[0-9]+$' then (s.save_data->>'cryptHighestCleared')::integer
      else 0
    end as crypt_highest_cleared,
    case
      when (s.save_data->>'guildWarRank') ~ '^-?[0-9]+$' then (s.save_data->>'guildWarRank')::integer
      else 1
    end as guild_war_rank,
    case
      when (s.save_data->>'guildWarTrophies') ~ '^-?[0-9]+$' then (s.save_data->>'guildWarTrophies')::integer
      else 0
    end as guild_war_trophies,
    case
      when jsonb_typeof(s.save_data->'claimedRuns') = 'array' then jsonb_array_length(s.save_data->'claimedRuns')
      else 0
    end as claimed_runs_count,
    case
      when jsonb_typeof(s.save_data->'activeParty') = 'array' then s.save_data->'activeParty'
      else '[]'::jsonb
    end as active_party,
    case
      when jsonb_typeof(s.save_data->'materials') = 'object' then s.save_data->'materials'
      else '{}'::jsonb
    end as materials,
    case
      when jsonb_typeof(s.save_data->'gacha') = 'object' then s.save_data->'gacha'
      else '{}'::jsonb
    end as gacha
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.player_saves s on s.user_id = u.id
  left join public.admin_users a on a.user_id = u.id
  order by u.created_at desc;
end;
$$;

revoke all on function public.admin_list_players() from public;
grant execute on function public.admin_list_players() to authenticated;

-- 4. Read-only RPC: Fetch the full JSON cloud save for a single player (used by Inspector drawer)
create or replace function public.admin_get_player_save(p_user_id uuid)
returns table (
  user_id uuid,
  save_data jsonb,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Forbidden: admin access required' using errcode = '42501';
  end if;

  return query
  select s.user_id, s.save_data, s.updated_at
  from public.player_saves s
  where s.user_id = p_user_id
  limit 1;
end;
$$;

revoke all on function public.admin_get_player_save(uuid) from public;
grant execute on function public.admin_get_player_save(uuid) to authenticated;
