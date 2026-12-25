-- Run this once in the Supabase dashboard's SQL Editor. Safe to re-run.
-- One transaction: if any part fails, nothing changes.
--
-- Tested locally against a copy of the schema (supabase/rules.test.js).
--
-- Signed-in players' chess progress, so it follows the account to other
-- devices: their chess report, their training (with the daily streak) and
-- the puzzles they missed. Signed-out players keep it on their device only,
-- and so does everyone until this has been run.
--
-- One row per account. Only that account can read or change it. Deleting
-- the account deletes the row (the foreign key cascades). Sizes are capped,
-- and the flood guard from 012 covers it.

begin;

create table if not exists public.chess_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  report jsonb check (pg_column_size(report) <= 200000),
  training jsonb check (pg_column_size(training) <= 40000),
  misses jsonb check (pg_column_size(misses) <= 100000),
  updated_at timestamptz not null default now()
);

alter table public.chess_progress enable row level security;

drop policy if exists "read own chess progress" on public.chess_progress;
create policy "read own chess progress" on public.chess_progress
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "add own chess progress" on public.chess_progress;
create policy "add own chess progress" on public.chess_progress
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "change own chess progress" on public.chess_progress;
create policy "change own chess progress" on public.chess_progress
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.chess_progress from anon, authenticated;
grant select, insert, update on public.chess_progress to authenticated;

-- The database's own clock says when a row last changed: devices compare it
-- with what they last saw to know whether there's anything new.
create or replace function public.chess_progress_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.chess_progress_stamp() from public, anon, authenticated;
drop trigger if exists chess_progress_stamp on public.chess_progress;
create trigger chess_progress_stamp before insert or update on public.chess_progress
  for each row execute function public.chess_progress_stamp();

create index if not exists chess_progress_updated_idx on public.chess_progress (updated_at desc);
drop trigger if exists chess_progress_flood on public.chess_progress;
create trigger chess_progress_flood before insert on public.chess_progress
  for each row execute function public.flood_guard('600', 'updated_at');

commit;
