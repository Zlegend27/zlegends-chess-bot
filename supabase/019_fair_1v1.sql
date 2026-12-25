-- Run this once in the Supabase dashboard's SQL Editor. Safe to re-run.
-- One transaction: if any part fails, nothing changes.
--
-- Tested locally against a copy of the schema (supabase/rules.test.js).
-- It only adds: one new table and three new functions. It doesn't touch
-- games, accounts, ratings or scores. The site works before it's run (the
-- two browsers settle 1v1 results between themselves, as they used to) and
-- starts using it, by itself, for games that begin afterwards.
--
-- What it fixes. A 1v1 result was agreed between the two browsers. If one
-- player lost connection, the other could claim the win and leave, and the
-- first, back online with nobody there to tell them, could claim a win too.
-- Now the database keeps each game's moves and clocks and gives it ONE
-- result, which both players read, however late:
--   * time: by the database's own clock, so being offline doesn't stop it;
--   * leaving: only if that player really hasn't been heard from for about
--     a minute, and the one claiming has been here all that time;
--   * resigning or aborting: only for yourself, or before move 2;
--   * a draw: only once both have asked for it;
--   * checkmate, stalemate and the draw rules: worked out by the browser of
--     the player who moved, and checked by the other player's, which can
--     void a game whose moves or ending aren't real ("No result").
--
-- Only a game's two players can read or change it, only through these
-- functions, and never the table itself. Games are deleted after 30 days,
-- and with either player's account.

begin;

create table if not exists public.pvp_games (
  id text primary key check (char_length(id) between 20 and 90),
  white uuid not null references auth.users(id) on delete cascade,
  black uuid not null references auth.users(id) on delete cascade,
  tc text not null,
  ranked boolean not null default false,
  moves text[] not null default '{}',
  -- Time left when the current turn began, in ms; null without a clock.
  white_ms int,
  black_ms int,
  turn_at timestamptz,
  -- When each player was last heard from, and since when without a gap.
  white_seen timestamptz,
  black_seen timestamptz,
  white_since timestamptz,
  black_since timestamptz,
  draw_by smallint check (draw_by in (1, -1)),
  -- 1 White, -1 Black, 0 nobody; null while the game goes on.
  winner smallint check (winner in (1, -1, 0)),
  reason text,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check (white <> black)
);
alter table public.pvp_games enable row level security;
revoke all on public.pvp_games from anon, authenticated;
create index if not exists pvp_games_created_idx on public.pvp_games (created_at desc);
create index if not exists pvp_games_white_idx on public.pvp_games (white);
create index if not exists pvp_games_black_idx on public.pvp_games (black);
drop trigger if exists pvp_games_flood on public.pvp_games;
create trigger pvp_games_flood before insert on public.pvp_games
  for each row execute function public.flood_guard('120');

-- The clocks offered in the lobby (TIME_CONTROLS in src/utils/lobby.js; a
-- test checks the two lists match).
create or replace function public.pvp_clock(tc text, out base_ms int, out inc_ms int)
language sql immutable set search_path = '' as $$
  select c.base, c.inc from (values
    ('5+0', 300000, 0), ('10+0', 600000, 0), ('3+2', 180000, 2000), ('none', null, 0)
  ) c(id, base, inc) where c.id = tc;
$$;

-- How long a move may take to arrive (and, in Chess Tactica, to play out
-- on the board before the clock starts) without costing time.
create or replace function public.pvp_slack(match text)
returns int language sql immutable set search_path = '' as $$
  select case when match like 'tc-%' then 10000 else 2000 end;
$$;

-- What a player is told about their game.
create or replace function public.pvp_state(g public.pvp_games)
returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_build_object(
    'both', g.white_seen is not null and g.black_seen is not null,
    'moves', to_jsonb(g.moves), 'w', g.white_ms, 'b', g.black_ms,
    'age', case when g.turn_at is null then null
      else floor(extract(epoch from coalesce(g.ended_at, clock_timestamp()) - g.turn_at) * 1000)::bigint end,
    'offer', g.draw_by, 'winner', g.winner, 'reason', g.reason);
$$;

-- Opens the caller's game: locks it, notes they're here, starts White's
-- clock once both are, and ends the game if the clock has run out.
create or replace function public.pvp_enter(match text)
returns public.pvp_games language plpgsql security definer set search_path = '' as $$
declare
  g public.pvp_games;
  me uuid := auth.uid();
  t timestamptz;
  side int;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into g from public.pvp_games p where p.id = match and me in (p.white, p.black) for update;
  if not found then return null; end if;
  t := clock_timestamp();
  if me = g.white then
    if g.white_seen is null or t - g.white_seen > interval '75 seconds' then g.white_since := t; end if;
    g.white_seen := t;
  else
    if g.black_seen is null or t - g.black_seen > interval '75 seconds' then g.black_since := t; end if;
    g.black_seen := t;
  end if;
  if g.reason is null and g.white_seen is not null and g.black_seen is not null then
    g.turn_at := coalesce(g.turn_at, t);
    side := case when cardinality(g.moves) % 2 = 0 then 1 else -1 end;
    if t > g.turn_at + make_interval(secs => ((case side when 1 then g.white_ms else g.black_ms end) + public.pvp_slack(g.id)) / 1000.0) then
      g.winner := -side; g.reason := 'Timeout'; g.ended_at := t;
    end if;
  end if;
  update public.pvp_games p set white_seen = g.white_seen, black_seen = g.black_seen,
    white_since = g.white_since, black_since = g.black_since,
    turn_at = g.turn_at, winner = g.winner, reason = g.reason, ended_at = g.ended_at
    where p.id = g.id;
  return g;
end;
$$;

-- Called by each player as the game opens, with the same details. Null if
-- the two don't agree on them.
create or replace function public.pvp_join(match text, white_id uuid, black_id uuid, clock text, is_ranked boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  g public.pvp_games;
  base int;
begin
  if me is null then raise exception 'not signed in'; end if;
  -- A match is named after its two players (matchAt in src/utils/lobby.js).
  if me not in (white_id, black_id) or white_id = black_id
    or position(left(white_id::text, 8) in match) = 0 or position(left(black_id::text, 8) in match) = 0
    or clock not in ('5+0', '10+0', '3+2', 'none') then
    return null;
  end if;
  if not exists (select 1 from public.pvp_games p where p.id = match) then
    delete from public.pvp_games where created_at < now() - interval '30 days';
    select c.base_ms into base from public.pvp_clock(clock) c;
    insert into public.pvp_games (id, white, black, tc, ranked, white_ms, black_ms)
      values (match, white_id, black_id, clock, coalesce(is_ranked, false), base, base)
      on conflict (id) do nothing;
  end if;
  if not exists (select 1 from public.pvp_games p where p.id = match and p.white = white_id
    and p.black = black_id and p.tc = clock and p.ranked = coalesce(is_ranked, false)) then
    return null;
  end if;
  g := public.pvp_enter(match);
  return public.pvp_state(g);
end;
$$;

-- Records the caller's move. `ply` is its place in the game (from 0) and
-- `spent` the thinking time their own clock counted; the time since the
-- turn began, less the slack, is the least it can cost. `ending` is the
-- result if the move ends the game on the board. A move that isn't theirs
-- to play, or comes after the end, changes nothing: the answer is always
-- the game as it stands.
create or replace function public.pvp_move(match text, ply int, san text, spent int, ending text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g public.pvp_games;
  side int;
  cost bigint;
  inc int;
  t timestamptz;
begin
  if san is null or san !~ '^[A-Za-z0-9+#=-]{2,10}$' then raise exception 'not a move'; end if;
  if ending is not null and ending not in ('Checkmate', 'Stalemate', 'Fifty-move rule', 'Threefold repetition', 'Insufficient material') then
    raise exception 'not an ending';
  end if;
  g := public.pvp_enter(match);
  if g.id is null then return null; end if;
  side := case when auth.uid() = g.white then 1 else -1 end;
  if g.reason is not null or g.white_seen is null or g.black_seen is null
    or ply is distinct from cardinality(g.moves) or cardinality(g.moves) >= 2000
    or side <> (case when ply % 2 = 0 then 1 else -1 end) then
    return public.pvp_state(g);
  end if;
  t := clock_timestamp();
  select c.inc_ms into inc from public.pvp_clock(g.tc) c;
  cost := greatest(coalesce(spent, 0), floor(extract(epoch from t - g.turn_at) * 1000)::bigint - public.pvp_slack(g.id), 0);
  -- (Without a clock both stay null; greatest() alone would make them 0.)
  if g.white_ms is not null then
    if side = 1 then g.white_ms := greatest(g.white_ms - cost, 0) + inc;
    else g.black_ms := greatest(g.black_ms - cost, 0) + inc; end if;
  end if;
  g.moves := g.moves || san;
  g.turn_at := t;
  -- Playing on turns down the other side's draw offer.
  if g.draw_by = -side then g.draw_by := null; end if;
  if ending is not null then
    g.reason := ending; g.ended_at := t;
    g.winner := case when ending = 'Checkmate' then side else 0 end;
  end if;
  update public.pvp_games p set moves = g.moves, white_ms = g.white_ms, black_ms = g.black_ms,
    turn_at = g.turn_at, draw_by = g.draw_by, winner = g.winner, reason = g.reason, ended_at = g.ended_at
    where p.id = g.id;
  return public.pvp_state(g);
end;
$$;

-- Everything else a player can do. `act`:
--   look     nothing: just read the game (also says "I'm still here")
--   resign   I lose
--   mated    their last move, which may not have been recorded, mated me
--   flag     my clock has run out (theirs is checked on every call)
--   left     they've gone: I win, if that's true
--   abort    call it off, before both have moved
--   draw     offer a draw, or accept theirs
--   decline  turn their offer down
--   dispute  their last move, or the ending they gave it, isn't real
-- `ply` is how many moves the caller has seen. What isn't allowed changes
-- nothing: the answer is always the game as it stands.
create or replace function public.pvp_act(match text, act text, ply int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g public.pvp_games;
  side int;
  n int;
  turn int;
  t timestamptz := clock_timestamp();
begin
  g := public.pvp_enter(match);
  if g.id is null then return null; end if;
  side := case when auth.uid() = g.white then 1 else -1 end;
  n := cardinality(g.moves);
  turn := case when n % 2 = 0 then 1 else -1 end;

  if act = 'dispute' then
    if n > 0 and turn = side and g.winner is distinct from side and (g.reason is null or (g.ended_at > t - interval '1 minute'
      and g.reason in ('Checkmate', 'Stalemate', 'Fifty-move rule', 'Threefold repetition', 'Insufficient material'))) then
      g.winner := 0; g.reason := 'No result';
    end if;
  elsif g.reason is null then
    if act = 'resign' then g.winner := -side; g.reason := 'Resignation';
    elsif act = 'mated' then g.winner := -side; g.reason := 'Checkmate';
    elsif act = 'flag' and turn = side and ply = n and g.turn_at is not null and g.white_ms is not null then
      g.winner := -side; g.reason := 'Timeout';
    elsif act = 'abort' and n < 2 then g.winner := 0; g.reason := 'Aborted';
    elsif act = 'left' and n >= 2
      and (case side when 1 then g.black_seen else g.white_seen end) < t - interval '55 seconds'
      and (case side when 1 then g.white_since else g.black_since end) < t - interval '55 seconds' then
      g.winner := side; g.reason := 'Opponent left';
    elsif act = 'draw' then
      if g.draw_by = -side then g.winner := 0; g.reason := 'Agreement';
      else g.draw_by := side; end if;
    elsif act = 'decline' and g.draw_by = -side then g.draw_by := null;
    end if;
  end if;

  if g.reason is not null and g.ended_at is null then g.ended_at := t; end if;
  update public.pvp_games p set winner = g.winner, reason = g.reason, ended_at = g.ended_at, draw_by = g.draw_by
    where p.id = g.id;
  return public.pvp_state(g);
end;
$$;

revoke all on function public.pvp_clock(text) from public, anon, authenticated;
revoke all on function public.pvp_slack(text) from public, anon, authenticated;
revoke all on function public.pvp_state(public.pvp_games) from public, anon, authenticated;
revoke all on function public.pvp_enter(text) from public, anon, authenticated;
revoke all on function public.pvp_join(text, uuid, uuid, text, boolean) from public, anon;
revoke all on function public.pvp_move(text, int, text, int, text) from public, anon;
revoke all on function public.pvp_act(text, text, int) from public, anon;
grant execute on function public.pvp_join(text, uuid, uuid, text, boolean) to authenticated;
grant execute on function public.pvp_move(text, int, text, int, text) to authenticated;
grant execute on function public.pvp_act(text, text, int) to authenticated;

-- The site's API learns about new functions at once.
notify pgrst, 'reload schema';

commit;
