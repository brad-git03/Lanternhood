-- The Last Lantern: Progress Reset (Global Wipe + Single-Account Reset) & Wipe Audit Log
-- Run this migration in your Supabase SQL Editor AFTER 005_gift_codes.sql.

-- 1. Single-row public reset state so every client (guest or signed-in) can detect a global wipe
create table if not exists public.server_reset_state (
  id text primary key default 'global' check (id = 'global'),
  wipe_epoch integer not null default 0 check (wipe_epoch >= 0),
  last_reset_label text not null default '',
  last_reset_at timestamptz
);

insert into public.server_reset_state (id, wipe_epoch, last_reset_label, last_reset_at)
values ('global', 0, '', null)
on conflict (id) do nothing;

alter table public.server_reset_state enable row level security;

drop policy if exists "Anyone can read server reset state" on public.server_reset_state;
create policy "Anyone can read server reset state"
  on public.server_reset_state
  for select
  to anon, authenticated
  using (id = 'global');

-- 2. Track per-account reset timestamp on profiles (for single-account resets)
alter table public.profiles
  add column if not exists progress_reset_at timestamptz;

-- 3. Track wipe_epoch on player_saves to block stale mid-session autosaves from overwriting a fresh wipe
alter table public.player_saves
  add column if not exists wipe_epoch integer not null default 0;

create or replace function public.check_player_save_wipe_epoch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_epoch integer;
begin
  select s.wipe_epoch into v_current_epoch
  from public.server_reset_state s
  where s.id = 'global';

  if coalesce(new.wipe_epoch, 0) < coalesce(v_current_epoch, 0) then
    raise exception 'Progress reset required: client wipe epoch % is behind server epoch %',
      coalesce(new.wipe_epoch, 0), coalesce(v_current_epoch, 0)
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_player_save_wipe_epoch on public.player_saves;
create trigger enforce_player_save_wipe_epoch
  before insert or update on public.player_saves
  for each row execute function public.check_player_save_wipe_epoch();

revoke execute on function public.check_player_save_wipe_epoch() from public, anon, authenticated;

-- 4. Wipe audit history table (admin-read via RPC, superadmin-write via RPC)
create table if not exists public.progress_resets (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('global', 'account')),
  wipe_epoch integer not null,
  label text not null default '',
  target_user_id uuid,
  target_username text,
  target_email text,
  triggered_by uuid references auth.users(id) on delete set null,
  triggered_by_email text,
  deleted_accounts integer not null default 0,
  deleted_saves integer not null default 0,
  deleted_mail integer not null default 0,
  deleted_gift_codes integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists progress_resets_created_idx
  on public.progress_resets (created_at desc);

alter table public.progress_resets enable row level security;
revoke all on public.progress_resets from public, anon, authenticated;

-- 5. RPC: List recent progress reset audit records (any admin)
create or replace function public.admin_list_progress_resets()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Forbidden: admin access required' using errcode = '42501';
  end if;

  return (
    select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc, r.id), '[]'::jsonb)
    from (
      select *
      from public.progress_resets
      order by created_at desc
      limit 50
    ) r
  );
end;
$$;

-- 6. RPC: Global nuclear progress wipe (superadmin only)
-- Clears all saves (including admins), all mail, all gift codes & redemptions,
-- and deletes all non-admin user accounts (cascading their profiles & sessions).
-- Preserves admin accounts (auth.users, profiles, admin_users) and game_config.
create or replace function public.admin_reset_all_progress(p_label text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_role text := public.admin_mail_role();
  v_label text := left(trim(coalesce(p_label, '')), 120);
  v_now timestamptz := now();
  v_admin_email text;
  v_new_epoch integer;
  v_deleted_gift_codes integer := 0;
  v_deleted_mail integer := 0;
  v_deleted_saves integer := 0;
  v_deleted_accounts integer := 0;
  v_record public.progress_resets%rowtype;
begin
  if v_role is distinct from 'superadmin' then
    raise exception 'Forbidden: superadmin access required' using errcode = '42501';
  end if;

  select u.email::text into v_admin_email
  from auth.users u
  where u.id = auth.uid()
  limit 1;

  -- Serialize concurrent wipes and advance global wipe epoch
  insert into public.server_reset_state (id, wipe_epoch, last_reset_label, last_reset_at)
  values ('global', 0, '', null)
  on conflict (id) do nothing;

  select s.wipe_epoch + 1 into v_new_epoch
  from public.server_reset_state s
  where s.id = 'global'
  for update;

  -- Delete in FK-safe order
  delete from public.gift_code_redemptions;

  delete from public.gift_codes;
  get diagnostics v_deleted_gift_codes = row_count;

  delete from public.mail_user_state;
  delete from public.mail_recipients;

  delete from public.mail;
  get diagnostics v_deleted_mail = row_count;

  delete from public.player_saves;
  get diagnostics v_deleted_saves = row_count;

  delete from auth.users u
  where not exists (
    select 1 from public.admin_users a where a.user_id = u.id
  );
  get diagnostics v_deleted_accounts = row_count;

  -- Mark surviving admin profiles as reset so their local saves clear on next sign-in
  update public.profiles
  set progress_reset_at = v_now,
      updated_at = v_now;

  update public.server_reset_state
  set wipe_epoch = v_new_epoch,
      last_reset_label = v_label,
      last_reset_at = v_now
  where id = 'global';

  insert into public.progress_resets (
    scope,
    wipe_epoch,
    label,
    triggered_by,
    triggered_by_email,
    deleted_accounts,
    deleted_saves,
    deleted_mail,
    deleted_gift_codes,
    created_at
  )
  values (
    'global',
    v_new_epoch,
    v_label,
    auth.uid(),
    v_admin_email,
    v_deleted_accounts,
    v_deleted_saves,
    v_deleted_mail,
    v_deleted_gift_codes,
    v_now
  )
  returning * into v_record;

  return to_jsonb(v_record);
end;
$$;

-- 7. RPC: Single-account progress reset (superadmin only)
-- Keeps the user's login account and profile, clears their save, mail state, and gift code redemptions,
-- and stamps profiles.progress_reset_at so their local IndexedDB save clears on next login.
create or replace function public.admin_reset_account_progress(
  p_user_id uuid,
  p_label text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_role text := public.admin_mail_role();
  v_label text := left(trim(coalesce(p_label, '')), 120);
  v_now timestamptz := now();
  v_admin_email text;
  v_target_email text;
  v_target_username text;
  v_current_epoch integer := 0;
  v_deleted_saves integer := 0;
  v_record public.progress_resets%rowtype;
begin
  if v_role is distinct from 'superadmin' then
    raise exception 'Forbidden: superadmin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'Target user ID is required.' using errcode = '22023';
  end if;

  select u.email::text, coalesce(p.username, u.raw_user_meta_data->>'username', '')
  into v_target_email, v_target_username
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = p_user_id
  limit 1;

  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;

  select u.email::text into v_admin_email
  from auth.users u
  where u.id = auth.uid()
  limit 1;

  select coalesce(s.wipe_epoch, 0) into v_current_epoch
  from public.server_reset_state s
  where s.id = 'global';

  delete from public.gift_code_redemptions where user_id = p_user_id;
  delete from public.mail_user_state where user_id = p_user_id;
  delete from public.mail_recipients where user_id = p_user_id;

  delete from public.player_saves where user_id = p_user_id;
  get diagnostics v_deleted_saves = row_count;

  update public.profiles
  set progress_reset_at = v_now,
      updated_at = v_now
  where id = p_user_id;

  insert into public.progress_resets (
    scope,
    wipe_epoch,
    label,
    target_user_id,
    target_username,
    target_email,
    triggered_by,
    triggered_by_email,
    deleted_accounts,
    deleted_saves,
    deleted_mail,
    deleted_gift_codes,
    created_at
  )
  values (
    'account',
    v_current_epoch,
    v_label,
    p_user_id,
    nullif(trim(v_target_username), ''),
    v_target_email,
    auth.uid(),
    v_admin_email,
    0,
    v_deleted_saves,
    0,
    0,
    v_now
  )
  returning * into v_record;

  return to_jsonb(v_record);
end;
$$;

revoke all on function public.admin_list_progress_resets() from public, anon, authenticated;
revoke all on function public.admin_reset_all_progress(text) from public, anon, authenticated;
revoke all on function public.admin_reset_account_progress(uuid, text) from public, anon, authenticated;

grant execute on function public.admin_list_progress_resets() to authenticated;
grant execute on function public.admin_reset_all_progress(text) to authenticated;
grant execute on function public.admin_reset_account_progress(uuid, text) to authenticated;
