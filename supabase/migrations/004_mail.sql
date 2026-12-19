-- Run after 002_admin_panel.sql.
create table public.mail (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('in-game', 'system', 'admin')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 10000),
  attachments jsonb not null default '[]',
  audience text not null check (audience in ('broadcast', 'targeted')),
  send_at timestamptz not null default now(),
  expires_at timestamptz check (expires_at > send_at),
  include_future boolean not null default false,
  recalled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.mail_recipients (
  mail_id uuid not null references public.mail on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (mail_id, user_id)
);
create index mail_recipients_user_idx on public.mail_recipients (user_id, mail_id);

create table public.mail_user_state (
  mail_id uuid not null references public.mail on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  read_at timestamptz,
  deleted_at timestamptz,
  claimed_at timestamptz,
  credited_at timestamptz,
  primary key (mail_id, user_id)
);
create index mail_user_state_user_idx on public.mail_user_state (user_id, mail_id);
create index mail_send_idx on public.mail (send_at desc);

alter table public.mail enable row level security;
alter table public.mail_recipients enable row level security;
alter table public.mail_user_state enable row level security;
revoke all on public.mail, public.mail_recipients, public.mail_user_state from public, anon, authenticated;

create function public.mail_validate_attachments(p_attachments jsonb)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare
  a jsonb;
  v_kind text;
  v_id text;
  v_qty numeric;
begin
  if jsonb_typeof(p_attachments) is distinct from 'array' then return false; end if;
  if jsonb_array_length(p_attachments) > 20 then return false; end if;
  for a in select value from jsonb_array_elements(p_attachments) loop
    if jsonb_typeof(a) is distinct from 'object'
      or jsonb_typeof(a->'qty') is distinct from 'number' then return false; end if;
    v_kind := coalesce(a->>'kind', '');
    v_id := coalesce(a->>'id', '');
    v_qty := (a->>'qty')::numeric;
    if v_qty < 1 or v_qty > 1000000 or trunc(v_qty) <> v_qty then return false; end if;
    if v_kind in ('marks', 'shards') then
      if a ? 'id' then return false; end if;
    elsif v_kind = 'material' then
      if v_id not in ('cyanCrystal', 'purpleCrystal', 'redHerb', 'blueHerb', 'woodLog', 'oakLog', 'salmon', 'goldSalmon') then
        return false;
      end if;
    elsif v_kind in ('item', 'ticket', 'gacha-material') then
      if jsonb_typeof(a->'id') is distinct from 'string' or v_id !~ '^[a-z0-9][a-z0-9_-]{0,119}$' or v_id = 'constructor' then
        return false;
      end if;
    else
      return false;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.mail add constraint mail_valid_attachments check (public.mail_validate_attachments(attachments));

-- A save upload acknowledges local credit permanently, even if an older backup
-- later replaces that save. The acknowledgement rolls back if the upload fails.
create function public.mail_acknowledge_save()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if jsonb_typeof(new.save_data->'claimedMail') = 'array' then
    update public.mail_user_state s set credited_at = now()
    where s.user_id = new.user_id and s.claimed_at is not null and s.credited_at is null
      and (new.save_data->'claimedMail') ? s.mail_id::text;
  end if;
  return new;
end
$$;
create trigger acknowledge_mail_save after insert or update of save_data on public.player_saves
for each row execute function public.mail_acknowledge_save();

create function public.mail_visible(p_user uuid)
returns table (
  id uuid, category text, title text, body text, attachments jsonb,
  send_at timestamptz, expires_at timestamptz, read_at timestamptz,
  claimed_at timestamptz, credited boolean
)
language sql stable set search_path = ''
as $$
  select m.id, m.category, m.title, m.body, m.attachments, m.send_at, m.expires_at,
    s.read_at, s.claimed_at, s.credited_at is not null
  from auth.users u
  cross join public.mail m
  left join public.mail_user_state s on s.mail_id = m.id and s.user_id = u.id
  where u.id = p_user and s.deleted_at is null and (
    s.claimed_at is not null or (
      not m.recalled and m.send_at <= now() and (m.expires_at is null or m.expires_at > now()) and (
        (m.audience = 'broadcast' and (m.include_future or u.created_at <= m.send_at))
        or (m.audience = 'targeted' and exists (
          select 1 from public.mail_recipients r where r.mail_id = m.id and r.user_id = u.id
        ))
      )
    )
  )
$$;

create function public.list_mail()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(m) order by m.send_at desc, m.id), '[]'::jsonb)
  from public.mail_visible(auth.uid()) m
$$;

create function public.read_mail(p_mail_id uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.mail_user_state (mail_id, user_id, read_at)
  select m.id, auth.uid(), now() from public.mail_visible(auth.uid()) m where m.id = p_mail_id
  on conflict (mail_id, user_id) do update
  set read_at = coalesce(public.mail_user_state.read_at, excluded.read_at)
$$;

create function public.claim_mail(p_mail_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_mail public.mail%rowtype;
  v_claimed_at timestamptz;
  v_credited_at timestamptz;
begin
  -- Serialize with recall. A reservation made before recall or expiry remains retryable.
  select * into v_mail from public.mail m where m.id = p_mail_id for share;
  if not found or v_user is null then
    raise exception 'This mail reward is unavailable.';
  end if;
  select s.claimed_at, s.credited_at into v_claimed_at, v_credited_at from public.mail_user_state s
    where s.mail_id = p_mail_id and s.user_id = v_user;
  if v_claimed_at is null then
    if v_mail.attachments = '[]'::jsonb
      or not exists (select 1 from public.mail_visible(v_user) m where m.id = p_mail_id) then
      raise exception 'This mail reward is unavailable.';
    end if;
    insert into public.mail_user_state (mail_id, user_id, read_at, claimed_at)
      values (p_mail_id, v_user, now(), now())
    on conflict (mail_id, user_id) do update
    set read_at = coalesce(public.mail_user_state.read_at, excluded.read_at),
      claimed_at = coalesce(public.mail_user_state.claimed_at, excluded.claimed_at)
    returning claimed_at, credited_at into v_claimed_at, v_credited_at;
  end if;
  return jsonb_build_object('attachments', v_mail.attachments, 'claimed_at', v_claimed_at,
    'credited', v_credited_at is not null);
end
$$;

create function public.delete_read_mail()
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.mail_user_state s set deleted_at = now()
  from public.mail_visible(auth.uid()) m
  where s.mail_id = m.id and s.user_id = auth.uid() and s.deleted_at is null
    and m.read_at is not null and (m.attachments = '[]'::jsonb or m.credited);
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

create function public.admin_mail_role()
returns text language sql stable security definer set search_path = ''
as $$
  select a.role from public.admin_users a where a.user_id = auth.uid()
$$;

create function public.admin_send_mail(
  p_category text, p_title text, p_body text, p_attachments jsonb, p_audience text,
  p_recipients uuid[], p_identifiers text[], p_send_at timestamptz, p_expires_at timestamptz, p_include_future boolean
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := public.admin_mail_role();
  v_id uuid;
  v_send_at timestamptz := greatest(coalesce(p_send_at, now()), now());
  v_expires_at timestamptz := p_expires_at;
  v_recipients uuid[] := coalesce(p_recipients, '{}'::uuid[]);
  v_identifier text;
  v_key text;
  v_matches uuid[];
begin
  if v_role is null then raise exception 'Admin access required.' using errcode = '42501'; end if;
  if not public.mail_validate_attachments(p_attachments) then
    raise exception 'Invalid mail attachments.' using errcode = '22023';
  end if;
  if p_attachments <> '[]'::jsonb then
    if v_role <> 'superadmin' then
      raise exception 'Only superadmins can attach rewards.' using errcode = '42501';
    end if;
    v_expires_at := coalesce(v_expires_at, v_send_at + interval '30 days');
  end if;
  if p_audience = 'targeted' then
    foreach v_identifier in array coalesce(p_identifiers, '{}'::text[]) loop
      v_identifier := trim(v_identifier);
      v_key := lower(ltrim(v_identifier, '@#'));
      select array_agg(u.id) into v_matches
      from auth.users u
      left join public.profiles p on p.id = u.id
      left join public.player_saves s on s.user_id = u.id
      where v_key <> '' and (
        (left(v_identifier, 1) <> '#' and v_key = lower(coalesce(p.username, u.raw_user_meta_data->>'username')))
        or (left(v_identifier, 1) <> '@' and (v_key = lower(s.save_data->>'playerUid') or v_key = u.id::text))
      );
      if coalesce(cardinality(v_matches), 0) <> 1 then
        raise exception 'Recipient "%" was missing or ambiguous. Use their unique account ID or username.', v_identifier
          using errcode = '22023';
      end if;
      v_recipients := v_recipients || v_matches;
    end loop;
    if cardinality(v_recipients) = 0 then
      raise exception 'Select at least one recipient.' using errcode = '22023';
    end if;
  end if;
  if v_expires_at <= v_send_at then
    raise exception 'Expiry must be after send time.' using errcode = '22023';
  end if;
  insert into public.mail (category, title, body, attachments, audience, send_at, expires_at, include_future)
  values (p_category, trim(p_title), p_body, p_attachments, p_audience, v_send_at, v_expires_at,
    p_audience = 'broadcast' and coalesce(p_include_future, false))
  returning id into v_id;
  if p_audience = 'targeted' then
    insert into public.mail_recipients (mail_id, user_id)
    select distinct v_id, r.user_id from unnest(v_recipients) r(user_id);
  end if;
  return v_id;
end
$$;

create function public.admin_list_mail()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.admin_mail_role() is null then raise exception 'Admin access required.' using errcode = '42501'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(sent) order by sent.created_at desc, sent.id), '[]'::jsonb)
    from (
      select m.*, (select count(*) from public.mail_user_state s where s.mail_id = m.id and s.claimed_at is not null) as claim_count
      from public.mail m
    ) sent
  );
end
$$;

create function public.admin_recall_mail(p_mail_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.admin_mail_role() is null then raise exception 'Admin access required.' using errcode = '42501'; end if;
  update public.mail set recalled = true where id = p_mail_id;
end
$$;

revoke execute on function public.mail_validate_attachments(jsonb), public.mail_visible(uuid),
  public.mail_acknowledge_save() from public, anon, authenticated;
revoke execute on function public.list_mail(), public.read_mail(uuid), public.claim_mail(uuid),
  public.delete_read_mail(), public.admin_mail_role(), public.admin_list_mail(), public.admin_recall_mail(uuid),
  public.admin_send_mail(text, text, text, jsonb, text, uuid[], text[], timestamptz, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.list_mail(), public.read_mail(uuid), public.claim_mail(uuid),
  public.delete_read_mail(), public.admin_mail_role(), public.admin_list_mail(), public.admin_recall_mail(uuid),
  public.admin_send_mail(text, text, text, jsonb, text, uuid[], text[], timestamptz, timestamptz, boolean)
  to authenticated;
