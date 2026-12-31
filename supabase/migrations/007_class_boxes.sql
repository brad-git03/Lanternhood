-- A receipt reserves one unit from a claimed mail attachment and stores its fixed reward.
create table public.class_box_openings (
  user_id uuid not null,
  mail_id uuid not null,
  box_id text not null,
  opening_number integer not null check (opening_number > 0),
  class_id text not null,
  primary key (user_id, box_id, opening_number),
  foreign key (mail_id, user_id) references public.mail_user_state (mail_id, user_id) on delete cascade
);
alter table public.class_box_openings enable row level security;
revoke all on public.class_box_openings from public, anon, authenticated;

create function public.open_random_class_box(p_box_id text, p_opening_number integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  player uuid := auth.uid();
  source_mail uuid;
  reward_class text;
  reward_pool text[];
  exclusive_classes constant text[] := array[
    'reaper', 'samurai', 'necromancer', 'dragoon', 'gunner', 'fencer',
    'druid', 'cryomancer', 'ninja', 'crusader', 'aegis-sage'
  ];
  standard_classes constant text[] := array[
    'warden', 'wizard', 'priest', 'bard', 'merchant', 'rogue', 'brawler', 'alchemist', 'archer'
  ];
begin
  if player is null then
    raise exception 'Sign in to open this box.';
  end if;
  if p_box_id is null or p_box_id not in ('random-class-box', 'random-exclusive-class-box')
    or p_opening_number is null or p_opening_number < 1 then
    raise exception 'Invalid class box opening.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(player::text, 0));
  select o.class_id into reward_class
  from public.class_box_openings o
  where o.user_id = player and o.box_id = p_box_id and o.opening_number = p_opening_number;
  if found then return reward_class; end if;

  if p_opening_number <> 1 + (
    select coalesce(max(o.opening_number), 0) from public.class_box_openings o
    where o.user_id = player and o.box_id = p_box_id
  ) then
    raise exception 'Your class box progress is out of sync.';
  end if;

  select s.mail_id into source_mail
  from public.mail_user_state s
  join public.mail m on m.id = s.mail_id
  where s.user_id = player and s.claimed_at is not null
    and (
      select coalesce(sum((a->>'qty')::integer), 0)
      from pg_catalog.jsonb_array_elements(m.attachments) a
      where a->>'kind' = 'item' and a->>'id' = p_box_id
    ) > (
      select count(*) from public.class_box_openings o
      where o.user_id = player and o.mail_id = s.mail_id and o.box_id = p_box_id
    )
  order by s.claimed_at, s.mail_id
  limit 1;
  if not found then
    raise exception 'No claimed class box is available to open.';
  end if;

  if p_box_id = 'random-exclusive-class-box' or pg_catalog.random() < 0.05 then
    reward_pool := exclusive_classes;
  else
    reward_pool := standard_classes;
  end if;
  reward_class := reward_pool[1 + floor(pg_catalog.random() * cardinality(reward_pool))::integer];
  insert into public.class_box_openings (user_id, mail_id, box_id, opening_number, class_id)
  values (player, source_mail, p_box_id, p_opening_number, reward_class);
  return reward_class;
end;
$$;

revoke execute on function public.open_random_class_box(text, integer) from public, anon;
grant execute on function public.open_random_class_box(text, integer) to authenticated;
