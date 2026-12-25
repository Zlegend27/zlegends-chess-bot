-- Run this once in the Supabase dashboard's SQL Editor. Safe to re-run.
-- One transaction: if any part fails, nothing changes.
--
-- Tested locally against a copy of the schema (supabase/rules.test.js).
--
-- The Wall of Fame on the Leaderboards page: players who beat Rank Bot by
-- checkmate without Undo or Best Move, with the winning game. It reads the
-- games already being saved, so there's nothing new to send.
--   * games.fair: the site sets it on a Rank Bot game played without help.
--     Games from before this file don't have it, so they aren't listed.
--   * rank_bot_wall: one row per player (their newest win, and how many).
--     Like the other leaderboards it leaves out the private client_id and
--     shows only the name the player typed. A win also needs Rank Bot's own
--     move log for at least half his moves, so a made-up row in `games`
--     alone doesn't get on. The site replays each game before showing it.
-- Deleting an account deletes its games, and so its place on the wall.

begin;

alter table public.games add column if not exists fair boolean;

create index if not exists games_wall_idx on public.games (created_at desc)
  where fair and difficulty_label = 'Rank Bot' and winner = player_color;

create or replace view public.rank_bot_wall as
  select w.display_name, w.player_color, w.moves, w.created_at, w.wins
  from (
    select p.display_name, g.player_color, g.moves, g.created_at,
      count(*) over (partition by coalesce(g.user_id::text, g.client_id)) as wins,
      row_number() over (partition by coalesce(g.user_id::text, g.client_id) order by g.created_at desc) as newest
    from public.games g
    left join public.players p on p.client_id = g.client_id
    where g.fair and g.difficulty_label = 'Rank Bot' and g.winner = g.player_color
      and g.result_reason = 'Checkmate' and g.game_uid is not null
      -- (case: a row whose moves aren't a list must not break the wall)
      and case when jsonb_typeof(g.moves) = 'array' then jsonb_array_length(g.moves) between 4 and 600
        and (select count(distinct m.ply) from public.rank_bot_moves m where m.game_uid = g.game_uid and m.client_id = g.client_id)
          >= jsonb_array_length(g.moves) / 4
        else false end
  ) w
  where w.newest = 1;

revoke all on public.rank_bot_wall from anon, authenticated;
grant select on public.rank_bot_wall to anon, authenticated;

commit;
