# Chess Tactica: from "AI-built" to a game people love

Written 2026-11-29. Status: **Phases 1 and 2 built 2026-12-24, on the test link;
Phases 3 to 6 not started.** Phases go in order; nothing in
Phase 3+ starts before Phases 0-2 are done.

## Where the December 2026 upgrade stands

All of it is live. Changes go live in one release at a time, on the owner's word.

**Done:** faster captures, checks and threats; characters, the four worlds and
the four bosses remade in Blender; the guided start, one-tap moves with undo,
streaks, and why a move was wrong (Phases 1 and 2).

**Front screen:** the six characters
lined up in the world the run has reached (`src/tactica/menuStage.js`), in place
of the pawn swinging at the queen.

**Weapons and hit effects (2026-12-25):** everything the characters hold is
remodelled in Blender, with each side's trim and ring colours. Every capture
now ends the same way, in chips of the victim's own wood, and all of it (light,
dust, chips) is drawn by `pieces/hitFx.js` in two draws. The timing of captures
did not change.

**Skins (2026-12-25):** beating a world's boss earns that world's pieces and
board (`src/tactica/looks.js`), worn from Pieces on the front screen. Looks
only. They are drawn in code (`pieces/skins.js`): a picture in place of the
wood grain and a few numbers for the one character material, so a skin adds no
draw, shape or shader. The team rings are paint and never change; only the
player's own side wears a skin. After changing one, rerun
`scripts/tactica-portraits.mjs` with `skin-<id>` for its picture in the picker.

**The Chess Run's shape (2026-12-26, the owner's rules):** four worlds of
eight floors. A world steps up on its fifth floor; its eighth is the boss, who
is always longer and harder than the floors before him (four or five rounds,
each with a full clock, `rounds` in `worlds.js`). Within a world puzzles get a
little harder every floor and the clock a little shorter every two
(`tighter`); it is full again for the boss and the next world. The first world
stays easy. A run is saved as it goes (`savedRun.js`). A finished run still
goes on the leaderboard as floor 40, which is what the database accepts.

**Places (2026-12-26):** each bot in Regular Chess is a boss with a face and a
place of his own (`bots.js`), and each Memory is played where it happened
(`memories.js`). Both are lit in Blender like the worlds and dressed by
`sets/places.js`. Between the bin and the icy lake a short Blender film shows
the pieces climbing out (`ClimbFilm.jsx`).

**Not done:** the abilities in Phase 3 (the owner picks them); none of the
speed numbers come from a real iPhone.

**How the art is made** (each script says how to run it; Blender 5.2.6):

| What | Script | What the game loads |
| --- | --- | --- |
| Characters | `scripts/tactica-pieces.py` | `public/tactica/pieces.glb` |
| Weapons | `scripts/tactica-weapons.py` | `public/tactica/weapons.glb` |
| Worlds | `scripts/tactica-worlds.py` | `public/tactica/worlds/` |
| Bots' and memories' places, the ending's room | `scripts/tactica-places.py`, run by `tactica-worlds.py`; then `tactica-places-finish.py` | `public/tactica/worlds/` |
| Climbing out of the bin | `scripts/tactica-film/climb.py` | `public/tactica/film/climb.mp4` |
| Bosses | `scripts/tactica-bosses/build.py` | `public/tactica/bosses/` |
| Opening film | `scripts/tactica-film/` | `public/tactica/film/` |
| Character, skin and bot portraits | `scripts/tactica-portraits.mjs` | `public/tactica/portraits/` |
| Chess Run button | `scripts/tactica-run-art.py` | `public/tactica/portraits/run.webp` |

Change a shape in its script, not in the game's code. Two more scripts keep new
art light: `scripts/lighten-models.mjs` (scenery models) and
`scripts/shrink-skies.py` (the sky photos that light each world). Run them on
anything new.

**Rules the owner has set:** rich wood with team-colour rings (blue White, red
Black), no capes; the selected piece and where it can go are always easy to
pick out; how to play is written for beginners, with no notation; no AI music.

**Rules for phones:** no glass or see-through (transmission) materials; never
cover the whole canvas with a page element; build a world's shaders behind a
cover, and never throw materials away mid-game; FXAA, not multisampling, on
phones. A mid-game board with 22 characters now takes 110 to 160 draws and
300,000 to 425,000 triangles, depending on the world (it was 315 to 460, and
590,000 to 890,000); keep new work near that.

**How sharp it is:** `sharpness.js` picks the sharpest picture the phone can
draw in time, from the real cost of drawing one (`findSharpness` in
`scene.js`), never from the time between pictures: an iPhone in Low Power Mode
shows web pages at 30 a second however fast it is, and that used to be taken
for a slow phone and blurred the game for good.

**How it stays fast:** each character is one shape with one material
(`pieces/onePiece.js`), so a character costs one draw plus its shadow, and a
lighter shape is used far away and for shadows. Glow, colour and tone are one
full-screen step, not four (`finish.js`). Scenery made of many small things is
drawn in one go (`sets/billboards.js`). Scenery in the demon's realm casts no
shadow. The first world's pictures are sent for while the code is still
arriving (`headStart.js`). When changing a character's lighter shape, compare it
close up with the full one: too light and the rook's battlements look dented.
Every character's bones are sent to the graphics chip before a picture starts,
never during it (`bones.js`): sending them midway made an iPhone's chip stop
about 26 times a picture.
One renderer serves every screen in turn (`stageRenderer.js`): a new one builds
every shader again, which was nearly all of the wait between the menu and a
game. The menu gets the rest ready while it is up (`scene.js` `open`), so
nothing is drawn, or the loading screen lifted, before its shaders exist.

Anything that flies or glows in a fight goes through `pieces/hitFx.js`, never a
mesh of its own: its two meshes are always in the scene, so a capture builds no
shapes and no shaders.

Players download the `.webp` beside each world picture, the few textures still
used and each sky, never the `.jpg` or `.hdr`, which stay as the sources: after
changing one, run `python3 scripts/tactica-webp.py`. The Puzzles page downloads
what Puzzle Rush Tactica opens with while it is up (`fetchAhead`, `headStart.js`).
How long the loading screen really stays up on players' phones is query 10b in
`supabase/stats.sql`.

Nothing builds shaders during play. Something new that comes into the scene
later is built ahead: a mesh through `scene.ahead`, a change of light (the snow
on the bin's last floors) through `scene.buildAhead`, under a card. One more
light makes every shader in the scene new. To check, count `compileShader`
calls while playing a floor: there should be none.

**Puzzle Rush** is against the clock, so its scene is made with `race`
(`scene.js`): the start screen comes up before everything is built and Start
waits for the rest (`whenReady`), a picture or model that arrives late stays
hidden until its shaders exist (`bringIn`), and its sharpness is measured with
a puzzle's worth of characters out. Its lights are the same kinds as the bin's
(`sets/lights.js`); a menu showing another world builds those shaders too
while it is up (`warmNext`).

**The view:** a quick pinch (or the mouse wheel) goes in to a character or out
to the whole board; two fingers that stay down (or the right mouse button)
turn it (`fingers.js`). A turn lasts from character to character until the
player goes back out to the whole board.

## Why

Research on what makes games read as "vibe-coded slop" versus a real game
(sources at the bottom) comes down to four things:

1. **Lots of features, none deep.** Easy to add with AI, hard to finish.
2. **Things that half-work.** Bugs, missed taps, black screens. Players
   forgive ugly; they don't forgive broken.
3. **Choices that don't matter.** In a roguelite, a run that plays the same
   every time makes players quit. Unlocks should add options, not raw power.
4. **No point of view.** Generic text, mixed art styles, nothing that feels
   made on purpose by one person.

And the positive side: every action needs clear feedback ("juice": hit
pauses, particles, camera, sound), applied evenly, with the polish going
first to the opening and the moments every player touches.

## Where Tactica stands (2026-11-29)

**Strong, keep:** original premise (pieces as characters, the bin, bosses
that slam the board); real puzzles with "your wrong move gets punished",
which teaches chess by feel; music per world; a boss per world; the
Zlegend2700 persona. Run is the most-used part (56 starts from 17 visits
in 30 days).

**Reads as slop:**

1. **Trust breakers.** Black screen a few floors into a Run (graphics
   memory leak, fixed 2026-11-29 but unconfirmed on a phone), needing 3-4
   taps to select (fixed the same day), slow first load.
2. **Floor 1 loses people.** 11 of 20 runs that reached floor 1 ended
   there; it averages 82 s and costs ~29% health. Average Run score 0.5,
   best 3. (These "ended" counts included quits; "left" runs weren't
   counted before 2026-11-29. Re-check with supabase/report.sql.)
3. **Feature sprawl.** Run, Puzzle Rush, Regular, Bot, Versus, Tutorial,
   Memories, story cards, bonds, escape floors, opening film, credits.
   In 30 days: Puzzle Rush 7 runs, Versus 2, Memories 3.
4. **Choices don't change play.** Between-floor picks are stat tweaks
   (+10 s, heal, shield, harder puzzles, heavy rush, short fuse, no map).
5. **No "why".** You rarely learn what the puzzle was (fork, pin,
   deflection); a wrong move hurts but isn't explained.
6. **Uneven feel.** Bosses have big animations and the sharp style; normal
   moves and captures feel small. Text-heavy screens. The confirm tap
   ("Tap e4 again to move") adds friction to every move.

Items 2 and 6 are partly judgment: watching real players will confirm or
overturn them.

## The plan

### Phase 0: Trust (first)
- Confirm on a real phone that the black screen and tap fixes hold past
  floor 4.
- Run `tactica-design/test-checklist.md`.
- Targets: zero Tactica crashes in the report; under 5 s from tapping Run
  to playing floor 1.
- Rule: no new modes or features until Phases 1 and 2 are done.

### Phase 1: The first five minutes
- Floor 1 is a sure win: easier puzzles (~400-500; done 2026-12-23, the
  bin now starts at 400 instead of 550), generous or hidden
  timer, one guided move, the first capture shown off.
- The "wow" within 60 s of tapping Run, not after story cards.
- Rethink the two-tap confirm: one tap plus a short undo window, or
  confirm only for moves that cost health. Owner picks; test both.
- Target: over 80% of runs clear floor 1 (about 45% now).

### Phase 2: Every move feels good
- Correct move: short hit pause, camera nudge, a sound that climbs with a
  streak, a streak counter.
- Capture: one satisfying shatter or knock-out for every piece, not just
  bosses.
- Wrong move: slow-motion replay of the punishment with one line of why
  ("Your queen was undefended").
- After each floor: a tactic card naming the ideas used ("Fork x2,
  Pin x1"). This is the "genuinely useful" part.
- One art style everywhere (sharp or not).

### Phase 3: Choices that matter
- Replace stat picks with abilities that change how you play, e.g.
  Knight's Eye (knights glow where they'd fork), Second Chance (undo one
  wrong move per floor), Lantern (one hint per world), Pawn Storm (pawn
  moves cost no time), Bounty (captures heal).
- A branching floor map: safe path vs harder path with better rewards.
- A score worth chasing: speed, streaks, first-try solves.
- Daily Run: the same seeded run for everyone, on the Run leaderboard.

### Phase 4: Reasons to come back
- Unlocks add options, not power: new abilities in the pool, starting from
  a world you've reached, character looks from bonds.
- Small achievements tied to chess ideas ("Win a floor with only a fork").

### Phase 5: Cut and focus
- Run is the front door. Puzzle Rush folds in as a Run mode, or stays as
  the quick option.
- Versus, Memories and Regular move under "More".
- Story cards: one line each, full text optional.

### Phase 6: Your voice
- The Zlegend2700 persona through the game: boss taunts, short floor-end
  lines, the owner's own humour.
- Hand-made touches that couldn't come from a generator.

## Who does what

### Claude can do without the owner
- Phase 0: measure load time from tapping Run to floor 1 and cut it; keep
  the graphics-memory check running across all four worlds.
- Phase 1: easier floor-1 puzzles, gentler floor-1 timer, the guided first
  move, moving the first "wow" ahead of the story cards (built behind a
  dev switch until the owner has seen it).
- Phase 2: hit pause, camera nudge, streak counter and climbing sound,
  the same capture effect for every piece, wrong-move replay with a
  one-line reason, the post-floor tactic card (puzzle themes come with
  the puzzle data).
- Phase 3: the engine side of abilities, the branching map, the new
  score and the seeded Daily Run.
- All along: before/after numbers from report.sql, tests, and keeping
  tactica-design/test-checklist.md current.

### Needs the owner's input
- The confirm tap: one tap plus undo, or confirm only for moves that cost
  health? (Claude builds both behind a switch; owner picks.)
- Art direction: the sharp style on everything, or bosses only?
- Which abilities make the list, and how strong they are.
- The new score formula and whether old leaderboard scores are reset.
- Phase 5 cuts: what moves under "More", what gets folded or dropped
  (Puzzle Rush, Versus, Memories, Regular).
- Story: which cards to shorten to one line and what that line says.
- Phase 6 lines in the owner's voice: boss taunts, floor-end comments
  (Claude can draft; the owner rewrites or approves).
- Sign-off on each phase before it goes live (as with UI_PLAN.md).

### The owner does without Claude
- Play a Run past floor 4 on a real phone (Phase 0) and run
  tactica-design/test-checklist.md.
- Watch 3-5 real people play without helping them; note where they get
  stuck, quit, or smile.
- Run supabase/report.sql before starting and after each phase, and paste
  the result.
- Write or record the personal touches: taunts, jokes, any voice lines or
  hand-made art.
- Find any new music or sound effects (no AI music).
- Promote it (TikTok, Discord) once Phases 1-2 are live.

## How we'll know

From `supabase/report.sql` (tactica_floors, tactica_run_endings):
floor-1 survival, runs reaching world 2, runs ended by quitting or leaving
vs losing, Tactica sessions per visit. And watch 3-5 real people play
without helping them.

## Sources

- [Steam Next Fest under fire for AI slop](https://www.timeextension.com/news/2026/10/thin-end-of-the-wedge-steam-next-fest-under-fire-as-demo-festival-drowns-in-a-flood-of-ai-slop)
- [itch.io swamped by AI games (Aftermath)](https://aftermath.site/itch-ai-games-pc-slop/)
- [Is the era of mobile AI slop games here? (Naavik)](https://naavik.co/digest/is-the-era-of-mobile-ai-slop-games-here/)
- [itch.io comment on AI and slop](https://itch.io/post/15578989)
- [Game feel: why juice matters (bugnet)](https://bugnet.io/blog/game-feel-why-juice-matters-and-how-to-add-it)
- [Squeezing more juice out of your design (Game Developer)](https://gamedeveloper.com/design/squeezing-more-juice-out-of-your-game-design-)
- [How to design a roguelike's run structure (bugnet)](https://bugnet.io/blog/how-to-design-a-roguelikes-run-structure)
- [Key design elements of roguelikes (Tuts+)](https://code.tutsplus.com/the-key-design-elements-of-roguelikes--cms-23510a)
