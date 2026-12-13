-- The Last Lantern: Global Live Game Config & Feature Rollout Flags
-- Run this migration in your Supabase SQL Editor AFTER 002_admin_panel.sql.

-- 1. Single-row global game configuration table
create table if not exists public.game_config (
  id text primary key default 'global' check (id = 'global'),
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  updated_by_email text
);

alter table public.game_config enable row level security;

-- Public read so every game client (guest or signed-in) can fetch live rates and feature flags
drop policy if exists "Anyone can read global game config" on public.game_config;
create policy "Anyone can read global game config"
  on public.game_config
  for select
  to anon, authenticated
  using (id = 'global');

-- Seed the default global config row
insert into public.game_config (id, config)
values (
  'global',
  '{
    "expRate": 1,
    "dropRate": 1,
    "marksRate": 1,
    "featureGatingEnabled": true,
    "unlockAllFieldStages": false,
    "bypassRankHeroGates": false,
    "featureOverrides": {}
  }'::jsonb
)
on conflict (id) do nothing;

-- 2. Admin-only RPC to publish updated global config
create or replace function public.admin_update_game_config(p_config jsonb)
returns table (
  config jsonb,
  updated_at timestamptz,
  updated_by_email text
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
begin
  if not public.is_current_user_admin() then
    raise exception 'Forbidden: admin access required' using errcode = '42501';
  end if;

  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'Invalid config payload: expected JSON object' using errcode = '22023';
  end if;

  select u.email::text into v_email
  from auth.users u
  where u.id = auth.uid()
  limit 1;

  insert into public.game_config (id, config, updated_at, updated_by, updated_by_email)
  values ('global', p_config, now(), auth.uid(), v_email)
  on conflict (id) do update
    set config = excluded.config,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by,
        updated_by_email = excluded.updated_by_email;

  return query
  select gc.config, gc.updated_at, gc.updated_by_email
  from public.game_config gc
  where gc.id = 'global';
end;
$$;

revoke all on function public.admin_update_game_config(jsonb) from public;
grant execute on function public.admin_update_game_config(jsonb) to authenticated;
