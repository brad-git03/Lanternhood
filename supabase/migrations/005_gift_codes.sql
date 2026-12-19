create table public.gift_codes (
  code text primary key check (code ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$'),
  attachments jsonb not null check (public.mail_validate_attachments(attachments) and attachments <> '[]'::jsonb),
  expires_at timestamptz not null,
  deactivated_at timestamptz
);

create table public.gift_code_redemptions (
  code text not null references public.gift_codes,
  user_id uuid not null references auth.users on delete cascade,
  mail_id uuid unique not null references public.mail deferrable initially deferred,
  primary key (code, user_id)
);

alter table public.gift_codes enable row level security;
alter table public.gift_code_redemptions enable row level security;
revoke all on public.gift_codes, public.gift_code_redemptions from public, anon, authenticated;

create function public.normalize_gift_code(p_code text)
returns text language sql immutable set search_path = ''
as $$
  select translate(regexp_replace(p_code, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
    'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
$$;

create function public.redeem_gift_code(p_code text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code public.gift_codes%rowtype;
  v_mail_id uuid := gen_random_uuid();
begin
  if v_user is null then return 'sign-in'; end if;

  -- Keep expiry and deactivation checks consistent with a concurrent admin update.
  select * into v_code from public.gift_codes
    where code = public.normalize_gift_code(p_code) for share;
  if not found then return 'invalid'; end if;
  if exists (select 1 from public.gift_code_redemptions r where r.code = v_code.code and r.user_id = v_user) then
    return 'already-redeemed';
  end if;
  if v_code.expires_at <= clock_timestamp() then return 'expired'; end if;
  if v_code.deactivated_at is not null then return 'inactive'; end if;

  -- Reserve once per account. The deferred reference requires the mail to
  -- exist at commit, and a failed delivery rolls back the reservation.
  insert into public.gift_code_redemptions (code, user_id, mail_id)
    values (v_code.code, v_user, v_mail_id)
    on conflict (code, user_id) do nothing;
  if not found then return 'already-redeemed'; end if;

  insert into public.mail (id, category, title, body, attachments, audience)
    values (v_mail_id, 'system', 'Gift Code Reward',
      format('You redeemed "%s". Claim your reward below.', v_code.code), v_code.attachments, 'targeted');
  insert into public.mail_recipients (mail_id, user_id) values (v_mail_id, v_user);
  return 'redeemed';
end
$$;

create function public.admin_list_gift_codes()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.admin_mail_role() is distinct from 'superadmin' then
    raise exception 'Only superadmins can manage gift codes.' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(entry) order by entry.expires_at desc, entry.code), '[]'::jsonb)
    from (
      select c.*,
        (select count(*) from public.gift_code_redemptions r where r.code = c.code) as redemption_count
      from public.gift_codes c
    ) entry
  );
end
$$;

create function public.admin_publish_gift_code(p_code text, p_attachments jsonb, p_expires_at timestamptz)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_code text := public.normalize_gift_code(p_code);
begin
  if public.admin_mail_role() is distinct from 'superadmin' then
    raise exception 'Only superadmins can manage gift codes.' using errcode = '42501';
  end if;
  if v_code is null or v_code !~ '^[A-Z0-9][A-Z0-9_-]{0,39}$' then
    raise exception 'Use 1 to 40 letters, numbers, hyphens or underscores, starting with a letter or number.' using errcode = '22023';
  end if;
  if not public.mail_validate_attachments(p_attachments) or p_attachments = '[]'::jsonb then
    raise exception 'Add at least one valid reward.' using errcode = '22023';
  end if;
  if p_expires_at is null or not isfinite(p_expires_at) or p_expires_at <= clock_timestamp() then
    raise exception 'Choose an expiry in the future.' using errcode = '22023';
  end if;
  insert into public.gift_codes (code, attachments, expires_at)
    values (v_code, p_attachments, p_expires_at)
    on conflict (code) do nothing;
  if not found then raise exception 'This gift code already exists.' using errcode = '23505'; end if;
end
$$;

create function public.admin_deactivate_gift_code(p_code text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.admin_mail_role() is distinct from 'superadmin' then
    raise exception 'Only superadmins can manage gift codes.' using errcode = '42501';
  end if;
  update public.gift_codes set deactivated_at = coalesce(deactivated_at, now())
    where code = public.normalize_gift_code(p_code);
end
$$;

revoke execute on function public.normalize_gift_code(text), public.redeem_gift_code(text),
  public.admin_list_gift_codes(), public.admin_publish_gift_code(text, jsonb, timestamptz),
  public.admin_deactivate_gift_code(text) from public, anon, authenticated;
grant execute on function public.redeem_gift_code(text), public.admin_list_gift_codes(),
  public.admin_publish_gift_code(text, jsonb, timestamptz), public.admin_deactivate_gift_code(text) to authenticated;
