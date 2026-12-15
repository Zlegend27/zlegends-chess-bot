-- Run this once in the Supabase dashboard's SQL Editor. Safe to re-run.
--
-- Kinnda's "Play a grown-up": the kid's tablet and one grown-up's phone or
-- laptop play over a private Realtime channel named kinnda-<room code>
-- (src-kindle/kidPlay.js). The tablet never signs in, so this lets the
-- anonymous role use those rooms, and only those rooms. Nothing is stored:
-- broadcast messages pass between the two devices and are gone.
--
-- Owner's call (2026-12-15): no lock beyond the room code, which the
-- tablet makes once (6 random characters) and isn't shared around.
--
-- The site's own lobby and matches keep their rules from 008 (signed-in
-- players only); these policies add the kinnda- rooms beside them.

drop policy if exists "kinnda play rooms: listen" on realtime.messages;
create policy "kinnda play rooms: listen" on realtime.messages
  for select
  to anon, authenticated
  using ((select realtime.topic()) like 'kinnda-%');

drop policy if exists "kinnda play rooms: send" on realtime.messages;
create policy "kinnda play rooms: send" on realtime.messages
  for insert
  to anon, authenticated
  with check ((select realtime.topic()) like 'kinnda-%');
