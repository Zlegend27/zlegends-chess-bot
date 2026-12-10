-- Run this once in the Supabase dashboard's SQL Editor. Safe to re-run.
-- One transaction: if any part fails, nothing changes.
--
-- Puzzle Rank for signed-in players: the puzzle rating and record
-- (src/utils/puzzleRank.js), so they follow the account to other devices.
-- Signed-out players keep them on their device only, and until this is run
-- everyone does: the site works the same either way.
--
-- One row per account. Only that account can read or change it; nobody can
-- read anyone else's (a leaderboard would come later, through its own
-- view). Deleting the account deletes the row (the foreign key cascades).
-- Sizes are capped, the rating is kept in a sane range, and the flood guard
-- from 012 covers new rows.

begin;

create table if not exists public.puzzle_rank (
  user_id uuid primary key references auth.users(id) on delete cascade,
  rating int not null check (rating between 100 and 4000),
  played int not null check (played >= 0),
  data jsonb not null check (pg_column_size(data) <= 16384),
  updated_at timestamptz not null default now()
);

alter table public.puzzle_rank enable row level security;

drop policy if exists "read own puzzle rank" on public.puzzle_rank;
create policy "read own puzzle rank" on public.puzzle_rank
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "add own puzzle rank" on public.puzzle_rank;
create policy "add own puzzle rank" on public.puzzle_rank
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "change own puzzle rank" on public.puzzle_rank;
create policy "change own puzzle rank" on public.puzzle_rank
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.puzzle_rank from anon, authenticated;
grant select, insert, update on public.puzzle_rank to authenticated;

create index if not exists puzzle_rank_updated_idx on public.puzzle_rank (updated_at desc);
drop trigger if exists puzzle_rank_flood on public.puzzle_rank;
create trigger puzzle_rank_flood before insert on public.puzzle_rank
  for each row execute function public.flood_guard('300', 'updated_at');

commit;
