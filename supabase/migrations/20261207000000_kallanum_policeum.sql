-- Kallanum Policeum – online multiplayer schema
-- All writes go through SECURITY DEFINER RPC functions. Clients only have SELECT,
-- and Row Level Security makes sure a player can only read their OWN secret role
-- until the round has been resolved.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.rooms (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  host_user_id  uuid not null references auth.users(id) on delete cascade,
  status        text not null default 'lobby'
                check (status in ('lobby', 'revealing', 'investigating', 'result', 'finished')),
  round         int  not null default 0,
  config        jsonb not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.room_players (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 20),
  seat         int  not null,
  total_score  int  not null default 0,
  seen_round   int  not null default 0,  -- = rooms.round once this player has looked at their chit
  joined_at    timestamptz not null default now(),
  unique (room_id, user_id)
);
create unique index room_players_name_uniq on public.room_players (room_id, lower(btrim(name)));
create index room_players_user_idx on public.room_players (user_id);

-- Public per-round info. police_player_id is only filled when the investigation starts,
-- thief/accused/scores only once the round is resolved.
create table public.rounds (
  room_id           uuid not null references public.rooms(id) on delete cascade,
  round             int  not null,
  status            text not null check (status in ('revealing', 'investigating', 'result')),
  police_player_id  uuid,
  accused_player_id uuid,
  thief_player_id   uuid,
  correct           boolean,
  scores            jsonb,
  created_at        timestamptz not null default now(),
  primary key (room_id, round)
);

-- SECRET: one row per player per round.
create table public.round_roles (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  round      int  not null,
  player_id  uuid not null references public.room_players(id) on delete cascade,
  user_id    uuid not null,
  char_id    text not null,
  name_en    text not null,
  name_ml    text not null,
  points     int  not null,
  kind       text not null check (kind in ('police', 'thief', 'normal')),
  icon       text not null,
  primary key (room_id, round, player_id)
);
create index round_roles_user_idx on public.round_roles (user_id);

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER so they can be used inside RLS policies without recursion)
-- ---------------------------------------------------------------------------

create or replace function public.is_room_member(p_room uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from room_players where room_id = p_room and user_id = auth.uid());
$$;

create or replace function public.round_is_resolved(p_room uuid, p_round int)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from rounds where room_id = p_room and round = p_round and status = 'result');
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: read-only for members, no direct writes for anyone
-- ---------------------------------------------------------------------------

alter table public.rooms        enable row level security;
alter table public.room_players enable row level security;
alter table public.rounds       enable row level security;
alter table public.round_roles  enable row level security;

create policy rooms_select on public.rooms
  for select to authenticated using (public.is_room_member(id));

create policy room_players_select on public.room_players
  for select to authenticated using (public.is_room_member(room_id));

create policy rounds_select on public.rounds
  for select to authenticated using (public.is_room_member(room_id));

-- A player sees only their own chit, plus every chit of a round that has been resolved.
create policy round_roles_select on public.round_roles
  for select to authenticated using (
    user_id = auth.uid()
    or (public.is_room_member(room_id) and public.round_is_resolved(room_id, round))
  );

revoke all on public.rooms, public.room_players, public.rounds, public.round_roles from anon, authenticated;
grant select on public.rooms, public.room_players, public.rounds, public.round_roles to authenticated;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create or replace function public._gen_room_code()
returns text language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 symbols, no 0/O/1/I
  b bytea;
  c text;
begin
  loop
    b := gen_random_bytes(6);
    c := '';
    for i in 0..5 loop
      c := c || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from rooms where code = c);
  end loop;
  return c;
end $$;

-- Validates the structure of a game config; if p_players is not null also validates
-- that the deck matches the player count with exactly one police and one thief.
create or replace function public._validate_config(p_config jsonb, p_players int)
returns void language plpgsql immutable set search_path = public as $$
declare
  ch jsonb;
  total int := 0;
  police int := 0;
  thief int := 0;
  cnt int;
begin
  if jsonb_typeof(p_config) <> 'object' or jsonb_typeof(p_config->'characters') <> 'array'
     or jsonb_typeof(p_config->'rules') <> 'object' then
    raise exception 'INVALID_CONFIG';
  end if;
  if jsonb_array_length(p_config->'characters') > 20 then raise exception 'INVALID_CONFIG'; end if;

  for ch in select * from jsonb_array_elements(p_config->'characters') loop
    if jsonb_typeof(ch->'points') <> 'number' or jsonb_typeof(ch->'count') <> 'number'
       or (ch->>'kind') not in ('police', 'thief', 'normal')
       or coalesce(ch->>'id', '') = ''
       or char_length(coalesce(ch->>'nameEn', '')) > 20 or char_length(coalesce(ch->>'nameMl', '')) > 20
       or (btrim(coalesce(ch->>'nameEn', '')) = '' and btrim(coalesce(ch->>'nameMl', '')) = '')
       or (ch->>'points')::numeric <> trunc((ch->>'points')::numeric)
       or abs((ch->>'points')::numeric) > 100000
       or (ch->>'count')::numeric <> trunc((ch->>'count')::numeric)
       or (ch->>'count')::int not between 0 and 10 then
      raise exception 'INVALID_CONFIG';
    end if;
    cnt := (ch->>'count')::int;
    total := total + cnt;
    if ch->>'kind' = 'police' then police := police + cnt; end if;
    if ch->>'kind' = 'thief'  then thief  := thief  + cnt; end if;
  end loop;

  if jsonb_typeof(p_config->'rules'->'policeWrongPoints') <> 'number'
     or jsonb_typeof(p_config->'rules'->'thiefBonusOnEscape') <> 'number'
     or jsonb_typeof(p_config->'rules'->'thiefPointsWhenCaught') <> 'number'
     or abs((p_config->'rules'->>'policeWrongPoints')::numeric) > 100000
     or abs((p_config->'rules'->>'thiefBonusOnEscape')::numeric) > 100000
     or abs((p_config->'rules'->>'thiefPointsWhenCaught')::numeric) > 100000
     or jsonb_typeof(p_config->'roundsLimit') <> 'number'
     or (p_config->>'roundsLimit')::int not between 0 and 50 then
    raise exception 'INVALID_CONFIG';
  end if;

  if p_players is not null then
    if p_players not between 4 and 10 or total <> p_players or police <> 1 or thief <> 1 then
      raise exception 'INVALID_CONFIG';
    end if;
  end if;
end $$;

create or replace function public._me(p_room uuid)
returns public.room_players language plpgsql stable security definer set search_path = public as $$
declare p room_players;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into p from room_players where room_id = p_room and user_id = auth.uid();
  if not found then raise exception 'NOT_IN_ROOM'; end if;
  return p;
end $$;

-- Opens the investigation: publishes who the police is.
create or replace function public._open_investigation(p_room uuid, p_round int)
returns void language plpgsql security definer set search_path = public as $$
begin
  update rounds
     set status = 'investigating',
         police_player_id = (select player_id from round_roles
                              where room_id = p_room and round = p_round and kind = 'police')
   where room_id = p_room and round = p_round and status = 'revealing';
  update rooms set status = 'investigating', updated_at = now() where id = p_room;
end $$;

-- ---------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------

create or replace function public.create_room(p_name text, p_config jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r rooms;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 20 then raise exception 'INVALID_NAME'; end if;
  perform _validate_config(p_config, null);
  insert into rooms (code, host_user_id, config)
       values (_gen_room_code(), auth.uid(), p_config)
    returning * into r;
  insert into room_players (room_id, user_id, name, seat) values (r.id, auth.uid(), btrim(p_name), 0);
  return jsonb_build_object('room_id', r.id, 'code', r.code);
end $$;

create or replace function public.join_room(p_code text, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r rooms;
  existing room_players;
  n int;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 20 then raise exception 'INVALID_NAME'; end if;
  select * into r from rooms where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  -- Reconnect: same anonymous user is already in this room.
  select * into existing from room_players where room_id = r.id and user_id = auth.uid();
  if found then
    return jsonb_build_object('room_id', r.id, 'code', r.code);
  end if;

  if r.status not in ('lobby', 'result') then raise exception 'GAME_IN_PROGRESS'; end if;
  select count(*) into n from room_players where room_id = r.id;
  if n >= 10 then raise exception 'ROOM_FULL'; end if;
  if exists (select 1 from room_players where room_id = r.id and lower(btrim(name)) = lower(btrim(p_name))) then
    raise exception 'NAME_TAKEN';
  end if;

  insert into room_players (room_id, user_id, name, seat)
  values (r.id, auth.uid(), btrim(p_name),
          coalesce((select max(seat) + 1 from room_players where room_id = r.id), 0));
  update rooms set updated_at = now() where id = r.id;
  return jsonb_build_object('room_id', r.id, 'code', r.code);
end $$;

-- Host deals a new round. Roles are shuffled here with cryptographically secure randomness.
create or replace function public.start_round(p_room uuid, p_config jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  r rooms;
  n int;
  next_round int;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_user_id <> auth.uid() then raise exception 'NOT_HOST'; end if;
  if r.status not in ('lobby', 'result') then raise exception 'INVALID_STATE'; end if;

  -- The config can only change before the first round of a game.
  if r.round = 0 and p_config is not null then
    r.config := p_config;
  end if;
  if (r.config->>'roundsLimit')::int > 0 and r.round >= (r.config->>'roundsLimit')::int then
    raise exception 'GAME_OVER';
  end if;

  select count(*) into n from room_players where room_id = p_room;
  perform _validate_config(r.config, n);
  next_round := r.round + 1;

  insert into rounds (room_id, round, status) values (p_room, next_round, 'revealing');

  with deck as (
    select ch, row_number() over (order by gen_random_bytes(16)) as pos
      from jsonb_array_elements(r.config->'characters') ch,
           generate_series(1, (ch->>'count')::int)
  ), seats as (
    select id, user_id, row_number() over (order by seat) as pos
      from room_players where room_id = p_room
  )
  insert into round_roles (room_id, round, player_id, user_id, char_id, name_en, name_ml, points, kind, icon)
  select p_room, next_round, s.id, s.user_id,
         d.ch->>'id', coalesce(d.ch->>'nameEn', ''), coalesce(d.ch->>'nameMl', ''),
         (d.ch->>'points')::int, d.ch->>'kind', coalesce(d.ch->>'icon', 'user')
    from seats s join deck d on d.pos = s.pos;

  update rooms
     set status = 'revealing', round = next_round, config = r.config, updated_at = now()
   where id = p_room;
end $$;

create or replace function public.mark_seen(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r rooms;
  me room_players;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  me := _me(p_room);
  if r.status <> 'revealing' then return; end if;
  update room_players set seen_round = r.round where id = me.id;
  if not exists (select 1 from room_players where room_id = p_room and seen_round < r.round) then
    perform _open_investigation(p_room, r.round);
  end if;
end $$;

-- Host: continue even if a disconnected player has not opened their chit.
create or replace function public.force_investigation(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_user_id <> auth.uid() then raise exception 'NOT_HOST'; end if;
  if r.status <> 'revealing' then raise exception 'INVALID_STATE'; end if;
  perform _open_investigation(p_room, r.round);
end $$;

-- Police accuses a suspect. Scoring happens here; the client never computes scores.
create or replace function public.submit_accusation(p_room uuid, p_suspect uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r rooms;
  me room_players;
  rd rounds;
  v_thief uuid;
  v_correct boolean;
  v_scores jsonb;
  rules jsonb;
begin
  select * into r from rooms where id = p_room for update;   -- serialises concurrent submissions
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  me := _me(p_room);
  if r.status <> 'investigating' then raise exception 'INVALID_STATE'; end if;  -- blocks duplicates
  select * into rd from rounds where room_id = p_room and round = r.round;
  if rd.police_player_id is distinct from me.id then raise exception 'NOT_POLICE'; end if;
  if p_suspect = me.id or not exists (
       select 1 from round_roles where room_id = p_room and round = r.round and player_id = p_suspect) then
    raise exception 'INVALID_SUSPECT';
  end if;

  select player_id into v_thief from round_roles where room_id = p_room and round = r.round and kind = 'thief';
  v_correct := (p_suspect = v_thief);
  rules := r.config->'rules';

  select jsonb_object_agg(player_id::text,
           case
             when kind = 'police' then case when v_correct then points else (rules->>'policeWrongPoints')::int end
             when kind = 'thief'  then case when v_correct then (rules->>'thiefPointsWhenCaught')::int
                                            else points + (rules->>'thiefBonusOnEscape')::int end
             else points
           end)
    into v_scores
    from round_roles where room_id = p_room and round = r.round;

  update rounds
     set status = 'result', accused_player_id = p_suspect, thief_player_id = v_thief,
         correct = v_correct, scores = v_scores
   where room_id = p_room and round = r.round;

  update room_players p
     set total_score = p.total_score + coalesce((v_scores->>p.id::text)::int, 0)
   where p.room_id = p_room;

  update rooms
     set status = case when (r.config->>'roundsLimit')::int > 0 and r.round >= (r.config->>'roundsLimit')::int
                       then 'finished' else 'result' end,
         updated_at = now()
   where id = p_room;
end $$;

-- Host: void the current round (e.g. the police disconnected). No points awarded.
create or replace function public.cancel_round(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_user_id <> auth.uid() then raise exception 'NOT_HOST'; end if;
  if r.status not in ('revealing', 'investigating') then raise exception 'INVALID_STATE'; end if;
  delete from round_roles where room_id = p_room and round = r.round;
  delete from rounds where room_id = p_room and round = r.round;
  update room_players set seen_round = least(seen_round, r.round - 1) where room_id = p_room;
  update rooms
     set round = r.round - 1,
         status = case when r.round - 1 = 0 then 'lobby' else 'result' end,
         updated_at = now()
   where id = p_room;
end $$;

create or replace function public.end_game(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_user_id <> auth.uid() then raise exception 'NOT_HOST'; end if;
  if r.status <> 'result' then raise exception 'INVALID_STATE'; end if;
  update rooms set status = 'finished', updated_at = now() where id = p_room;
end $$;

-- Host: same room, same players, scores back to zero.
create or replace function public.rematch(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_user_id <> auth.uid() then raise exception 'NOT_HOST'; end if;
  if r.status not in ('result', 'finished') then raise exception 'INVALID_STATE'; end if;
  delete from round_roles where room_id = p_room;
  delete from rounds where room_id = p_room;
  update room_players set total_score = 0, seen_round = 0 where room_id = p_room;
  update rooms set status = 'lobby', round = 0, updated_at = now() where id = p_room;
end $$;

-- Host: change characters / rules while in the lobby.
create or replace function public.update_config(p_room uuid, p_config jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_user_id <> auth.uid() then raise exception 'NOT_HOST'; end if;
  if r.status <> 'lobby' then raise exception 'INVALID_STATE'; end if;
  perform _validate_config(p_config, null);
  update rooms set config = p_config, updated_at = now() where id = p_room;
end $$;

create or replace function public.kick_player(p_room uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if r.host_user_id <> auth.uid() then raise exception 'NOT_HOST'; end if;
  if r.status not in ('lobby', 'result', 'finished') then raise exception 'INVALID_STATE'; end if;
  delete from room_players where id = p_player and room_id = p_room and user_id <> auth.uid();
  update rooms set updated_at = now() where id = p_room;
end $$;

-- Leave a room. Mid-round the round is voided first. Host role passes to the next seat;
-- the room is deleted when the last player leaves.
create or replace function public.leave_room(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r rooms;
  me room_players;
  next_host uuid;
begin
  select * into r from rooms where id = p_room for update;
  if not found then return; end if;
  me := _me(p_room);
  if r.status in ('revealing', 'investigating') then
    delete from round_roles where room_id = p_room and round = r.round;
    delete from rounds where room_id = p_room and round = r.round;
    update room_players set seen_round = least(seen_round, r.round - 1) where room_id = p_room;
    update rooms set round = r.round - 1, status = case when r.round - 1 = 0 then 'lobby' else 'result' end
     where id = p_room;
  end if;
  delete from room_players where id = me.id;
  if not exists (select 1 from room_players where room_id = p_room) then
    delete from rooms where id = p_room;
    return;
  end if;
  if r.host_user_id = auth.uid() then
    select user_id into next_host from room_players where room_id = p_room order by seat limit 1;
    update rooms set host_user_id = next_host where id = p_room;
  end if;
  update rooms set updated_at = now() where id = p_room;
end $$;

-- Only signed-in (incl. anonymous) users may call the RPCs; internal helpers are not exposed.
revoke all on function public._gen_room_code() from public, anon, authenticated;
revoke all on function public._validate_config(jsonb, int) from public, anon, authenticated;
revoke all on function public._me(uuid) from public, anon, authenticated;
revoke all on function public._open_investigation(uuid, int) from public, anon, authenticated;

revoke all on function public.create_room(text, jsonb), public.join_room(text, text),
  public.start_round(uuid, jsonb), public.mark_seen(uuid), public.force_investigation(uuid),
  public.submit_accusation(uuid, uuid), public.cancel_round(uuid), public.end_game(uuid),
  public.rematch(uuid), public.update_config(uuid, jsonb), public.kick_player(uuid, uuid),
  public.leave_room(uuid) from public, anon;
grant execute on function public.create_room(text, jsonb), public.join_room(text, text),
  public.start_round(uuid, jsonb), public.mark_seen(uuid), public.force_investigation(uuid),
  public.submit_accusation(uuid, uuid), public.cancel_round(uuid), public.end_game(uuid),
  public.rematch(uuid), public.update_config(uuid, jsonb), public.kick_player(uuid, uuid),
  public.leave_room(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: clients get change notifications (RLS-filtered) and refetch.
-- round_roles is intentionally NOT published; clients fetch their own row via RLS.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.rooms, public.room_players, public.rounds;

-- Housekeeping: delete rooms idle for more than 24h (call from a cron job, see README).
create or replace function public.cleanup_stale_rooms()
returns int language sql security definer set search_path = public as $$
  with d as (delete from rooms where updated_at < now() - interval '24 hours' returning 1)
  select count(*)::int from d;
$$;
revoke all on function public.cleanup_stale_rooms() from public, anon, authenticated;
