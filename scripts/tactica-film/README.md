# The opening film

Made in Blender 5.3 (the `bpy` Python module) with the game's own characters,
board and bin. 15.9 seconds to the question, 2.5 more for the title. 24 frames
a second, 720 x 1280.

Work happens in `$FILM_DIR` (`/tmp/film` if not set), sound in `$FILM_AUDIO`
(`/tmp/aud`). In order:

1. `export-characters.cjs`, run from `$FILM_DIR` with the dev server on port
   5199: the twelve characters as `.glb` files.
2. `bin.py`, then `bake.py`: the bin's inside, then its light painted on.
3. Cinzel as `$FILM_DIR/cinzel.ttf`, for the title.
4. `shots.py <shot> <size %> <samples> <frames> [main|fx|both]`: draws a shot.
   The film used `80 8` (the first 20 or so frames `80 10`). `pour` and `fall` only need `main`. Frames already
   drawn are skipped, so delete a shot's folder in `fr/` to draw it again.
   `comp.py sheet.jpg eyes:5,20 group:40` makes a quick contact sheet.
5. `encode.py ../../public/tactica/film`: grades the frames and writes the clips.
6. `mix.py`: the sound, on the picture's frames. Its `-music` and `-sounds`
   files go in `public/tactica/film` as 160 kbps mp3s.

Shots, in frames: pour 40, fall 54 (the lid slams at frame 85 of the film),
light 78, eyes 48, rise1 29, rise2 22, rise3 22, rise4 21, group 68. Then hold
(a 48-frame loop behind the question), yes 60, refused 48. The pieces land on
the beats of the music, so moving a cut means moving the music.

## Adding a voice

The quiet part is from 4.5 to 9 seconds. Save the voice as
`public/tactica/film/film-voice.mp3`, starting at the film's first frame, and
add it to `parts` in `filmSound` (`src/tactica/sound.js`), on `master`.

The narrator's lines so far:

- One man's trash is another man's treasure.
- Chess is a game with many minds and souls pursuing further knowledge.
- Each piece is a fragmented reflection of what's within.
- What bonds will you create, I wonder?

# The climb out of the bin

`climb.py` draws the film between the pizza monster and the icy lake, the same
way (steps 1 and 3 to 5 above; it needs no `bin.py`): `rim` 62 frames, `down`
66, `away` 76, all at `80 8`. Then `encode.py ../../public/tactica/film climb`.
Its sounds are the game's own, timed in `src/tactica/ClimbFilm.jsx`: moving a
cut means moving those.
