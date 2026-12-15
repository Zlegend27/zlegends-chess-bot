# Your to-do list

Everything waiting on you, quickest first. Written 2026-12-15. Tick items
off here, or just tell Claude "done: <item>". The full launch plan is in
LAUNCH_FINAL.md.

## 1. Quick fixes (5–10 minutes each)

- [ ] **Delete the duplicate email record.** Namecheap > Advanced DNS:
      delete the `_dmarc` record whose value is just `v=DMARC1; p=none;`
      and keep the one that ends with `rua=mailto:support@zlegend2700.com`.
      Both were still there on 2026-12-14. With two, sign-in emails are
      likelier to land in spam.
- [ ] **Set up an uptime monitor.** Sign up free at UptimeRobot or Better
      Stack, add `https://www.zlegend2700.com/` with a 5-minute check, and
      have alerts go to your phone or email. The GitHub check only runs
      every few hours.
- [ ] **Send a test email** to support@zlegend2700.com from another address
      and check it arrives (the Privacy Policy promises it works).

## 2. Supabase (supabase.com, your project)

- [ ] **Run `supabase/004_delete_account.sql`** in SQL Editor, unless you
      already have. Account deletion needs it, and app stores require it.
- [ ] **Check `009_tactica_leaderboard.sql` has been run.** Easy test: does
      the Chess Tactica Rush leaderboard show scores? If not, run it.
- [ ] **Authentication > URL Configuration:**
  - Site URL is `https://www.zlegend2700.com`.
  - Redirect URLs list only your own addresses: zlegend2700.com, www, and
    localhost. No `*.vercel.app` wildcards.
- [ ] **Authentication > Email templates:** "Confirm signup" contains
      `{{ .Token }}` (a code), like "Magic Link" does.
- [ ] **Realtime settings:** "Allow public access" stays **off**.
- [ ] **Storage > music:** delete the old `music/juice` and `music/omori`
      folders, if they're still there.
- [ ] **Take a backup:** on the PC with the service key in `.env`, run
      `node scripts/backup.mjs`. Do it again before launch, and now and
      then after. The free plan has no backups you can restore.
- [ ] **Reports > Usage:** write down the database size, egress and
      Realtime peak, so we can tell when to upgrade (Pro is $25/month and
      adds daily backups).

## 2b. Kinnda: Play a grown-up (two steps, then try it)

- [ ] **Run `supabase/015_kinnda_play.sql`** in the Supabase SQL Editor. It
      lets the tablet use its play room without signing in (only rooms
      named kinnda-…; nothing is stored).
- [ ] **Vercel > the Kinnda project > Settings > Environment Variables:** add
      `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the same values the
      main site's project has. Then redeploy Kinnda (Deployments > ⋯ > Redeploy).
- [ ] **Try it:** on the tablet, Play > Play a grown-up shows a room code and
      a link. Open that link on your phone (bookmark it; the code never
      changes) and play a few moves both ways, then Take back and New game.

## 3. Test on your phone (iPhone)

- [ ] **Tap a text box** (Home's Chess.com username box) and check the page
      doesn't zoom in.
- [ ] **Play Rank Bot** and check nothing zooms when you pinch or double-tap
      near the board.
- [ ] **Swipe up and down on the board** 3 times: the "To scroll, swipe
      outside the board" note should appear.
- [ ] **Get the app:** in Safari, open the account menu > Get the app.
      Check the three steps are right, then add it to your home screen.
- [ ] **Drag pieces** in How to play, Puzzle Rank and a bot game.
- [ ] **The cross-device games test** (you asked me to remind you):
  1. Sign in on your phone and on your computer.
  2. Finish a game on your phone.
  3. On the computer, open Game Review > Zlegend2700 and check that the
     game is listed.

## 4. Decisions for Claude

- [x] **Puzzle Rank** (done 2026-12-15: leaving counts as a miss). Should leaving a rated puzzle after it appears (Back,
      refresh, a menu tap) count as a miss? Right now you can skip hard
      puzzles with no rating loss.
- [x] **Another fresh-eyes review** (started 2026-12-15), of the parts the first reviewer didn't
      reach: Chess Tactica, 1v1 matches, Play with yourself, the Opening
      Trainer, the Blind trainer drills, Leaderboard and Profile, sign-in,
      and Kinnda.
- [ ] **Ranked 1v1 at launch:** keep it as it is (recommended), or hide it
      until a server checks games.
- [ ] **The Ko-fi link:** keep it, or remove it until you move to Vercel Pro
      (the free plan is meant for non-commercial sites).
- [ ] **A launch date**, and whether you're free that day and the two after.

## 5. In a week or two

- [ ] **Run `supabase/report.sql`** in SQL Editor and paste the result to
      Claude. It shows:
  - how the new Rank Bot "comeback" design is doing on real games (the
    `rank_bot` section)
  - real visitors' page speed
  - which taps are slow
  - crashes
- [ ] **Search Console:** screenshots of Pages (what's indexed) and
      Performance (what people search for).
- [ ] **Game Review check:** screenshots of a Chess.com review of one of
      your games, with its move labels, so we can compare ours move by
      move.

## 6. Optional helpers (each one is free)

- [ ] **Sentry:** emails you the moment players hit an error. Sign up and
      Claude wires it in.
- [ ] **Dependabot:** GitHub > repo Settings > Code security > turn on
      Dependabot alerts. It warns you about unsafe packages.
- [ ] **5–10 Discord players** who each test one thing a week and log bugs
      in your bug tracker.
- [ ] **Chess Tactica checklist:** go through
      `tactica-design/test-checklist.md` once on your phone.
- [ ] **Tell Claude** if you'd like checks to run automatically on every
      push (GitHub Actions), so a broken page never reaches players.

## Later (planned, not now)

- Google Play app: $25 developer account, about 12 testers for 14 days.
  Steps are in LAUNCH_FINAL.md, section 5.
- Apple App Store: on hold until there are notifications or a widget.
- Vercel Pro (about $20/month) before any ads, paid tier or Stripe.
