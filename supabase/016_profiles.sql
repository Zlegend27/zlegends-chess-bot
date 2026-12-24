-- Run this once in the Supabase dashboard's SQL Editor. Safe to re-run.
-- One transaction: if any part fails, nothing changes.
--
-- Tested locally against a copy of the schema (supabase/rules.test.js),
-- with a stand-in for the web request to Chess.com.
--
-- Two things for the profile page:
--   1. saved_reviews: a signed-in player's reviewed games, with the grades,
--      so they open on any device without grading again. Only that account
--      can read or change them. The newest 300 are kept.
--   2. chesscom_links: which Chess.com account a player has PROVED is
--      theirs. They paste a code into the Location box of their Chess.com
--      profile and verify_chesscom() reads Chess.com's public data to check
--      it. Until then nobody else is shown that name or picture, so nobody
--      can pose as a famous player. Players can't write this table
--      themselves.
-- Deleting the account deletes both (the foreign keys cascade).

begin;

-- ------------------------------------------------------- saved reviews
create table if not exists public.saved_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  game_key text not null check (char_length(game_key) between 1 and 80),
  site text not null check (site in ('chesscom', 'lichess', 'zlegend', 'pasted')),
  side smallint not null check (side in (1, -1)),
  opponent text not null check (char_length(opponent) <= 80),
  outcome text check (outcome in ('win', 'loss', 'draw')),
  accuracy smallint check (accuracy between 0 and 100),
  mistakes smallint not null default 0 check (mistakes between 0 and 500),
  practiced boolean not null default false,
  played_at timestamptz,
  pgn text not null check (char_length(pgn) <= 20000),
  detail jsonb not null check (pg_column_size(detail) <= 120000),
  created_at timestamptz not null default now(),
  unique (user_id, game_key)
);
alter table public.saved_reviews enable row level security;

drop policy if exists "own saved reviews" on public.saved_reviews;
create policy "own saved reviews" on public.saved_reviews
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.saved_reviews from anon, authenticated;
grant select, insert, update, delete on public.saved_reviews to authenticated;

create index if not exists saved_reviews_user_idx on public.saved_reviews (user_id, created_at desc);
create index if not exists saved_reviews_created_idx on public.saved_reviews (created_at desc);
drop trigger if exists saved_reviews_flood on public.saved_reviews;
create trigger saved_reviews_flood before insert on public.saved_reviews
  for each row execute function public.flood_guard('120');

create or replace function public.saved_reviews_keep_newest()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.saved_reviews where id in (
    select id from public.saved_reviews where user_id = new.user_id
    order by created_at desc, id offset 300
  );
  return null;
end;
$$;
revoke all on function public.saved_reviews_keep_newest() from public, anon, authenticated;
drop trigger if exists saved_reviews_keep on public.saved_reviews;
create trigger saved_reviews_keep after insert on public.saved_reviews
  for each row execute function public.saved_reviews_keep_newest();

-- --------------------------------------------- proven Chess.com accounts
create extension if not exists http with schema extensions;

create table if not exists public.chesscom_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_-]{2,30}$'),
  avatar text check (avatar is null or char_length(avatar) <= 300),
  verified_at timestamptz not null default now()
);
create unique index if not exists chesscom_links_username_idx on public.chesscom_links (lower(username));
alter table public.chesscom_links enable row level security;
revoke all on public.chesscom_links from anon, authenticated;
grant select, delete on public.chesscom_links to authenticated;
drop policy if exists "read own chesscom link" on public.chesscom_links;
create policy "read own chesscom link" on public.chesscom_links
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "remove own chesscom link" on public.chesscom_links;
create policy "remove own chesscom link" on public.chesscom_links
  for delete to authenticated using (user_id = auth.uid());

-- When each player last asked for a check, so it can't be used to flood
-- Chess.com. Nobody can read it.
create table if not exists public.chesscom_checks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  checked_at timestamptz not null default now()
);
alter table public.chesscom_checks enable row level security;
revoke all on public.chesscom_checks from anon, authenticated;

-- The code a player pastes. It's tied to their account, not secret: it
-- only proves something when it shows up on the Chess.com profile.
create or replace function public.my_chesscom_code()
returns text language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null
    else 'ZL-' || upper(substr(md5(auth.uid()::text || ':chesscom'), 1, 8)) end;
$$;
revoke all on function public.my_chesscom_code() from public, anon;
grant execute on function public.my_chesscom_code() to authenticated;

-- Answers: 'ok', 'no_code', 'no_player', 'wait' or 'unreachable'.
create or replace function public.verify_chesscom(name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  allowed uuid;
  res record;
  player jsonb;
  pic text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if name is null or name !~ '^[A-Za-z0-9_-]{2,30}$' then return 'no_player'; end if;

  insert into public.chesscom_checks as c (user_id) values (me)
    on conflict (user_id) do update set checked_at = now()
    where c.checked_at < now() - interval '10 seconds'
    returning user_id into allowed;
  if allowed is null then return 'wait'; end if;

  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '6000');
    select r.status, r.content into res from extensions.http((
      'GET', 'https://api.chess.com/pub/player/' || lower(name),
      array[extensions.http_header('User-Agent', 'Zlegend2700 (www.zlegend2700.com)')],
      null, null
    )::extensions.http_request) r;
    if res.status = 404 then return 'no_player'; end if;
    if res.status is distinct from 200 then return 'unreachable'; end if;
    player := res.content::jsonb;
  exception when others then
    return 'unreachable';
  end;

  if lower(coalesce(player ->> 'username', '')) <> lower(name) then return 'no_player'; end if;
  if position(public.my_chesscom_code() in upper(coalesce(player ->> 'location', ''))) = 0 then return 'no_code'; end if;

  pic := player ->> 'avatar';
  if pic !~ '^https://([a-z0-9-]+\.)*(chesscomfiles|chess)\.com/' or char_length(pic) > 300 then pic := null; end if;
  -- Whoever proves it last has it (an account that changed hands).
  delete from public.chesscom_links where lower(username) = lower(name) and user_id <> me;
  insert into public.chesscom_links (user_id, username, avatar) values (me, name, pic)
    on conflict (user_id) do update set username = excluded.username, avatar = excluded.avatar, verified_at = now();
  return 'ok';
end;
$$;
revoke all on function public.verify_chesscom(text) from public, anon;
grant execute on function public.verify_chesscom(text) to authenticated;

-- The proven pictures of up to 50 players, for drawing people in 1v1. The
-- viewer asks the database, so a player can't just claim one.
create or replace function public.chesscom_pictures(ids uuid[])
returns table (user_id uuid, username text, avatar text)
language sql stable security definer set search_path = '' as $$
  select l.user_id, l.username, l.avatar from public.chesscom_links l
  where l.user_id = any (ids[1:50]);
$$;
revoke all on function public.chesscom_pictures(uuid[]) from public, anon;
grant execute on function public.chesscom_pictures(uuid[]) to authenticated;

commit;
