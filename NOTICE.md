# Copyright and licenses

Copyright (C) 2026 Zlegend27

Apart from Kinnda Chess (see below), the source code in this repository is
free software: you can redistribute it
and/or modify it under the terms of the GNU Affero General Public License,
version 3, as published by the Free Software Foundation. See [LICENSE](LICENSE).

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the license for details.

The running site is https://www.zlegend2700.com, and its source code is
https://github.com/Zlegend27/zlegends-chess-bot.

## What this license does not cover

The license covers the code of the Zlegend2700 site. It gives no rights to the
following:

- Kinnda Chess, a separate app: everything in `src-kindle/` and `kindle-web/`.
  It's published here for reference only, and it reuses some code from `src/`,
  which stays under the license above.
- The names Zlegend27, Zlegend2700, Zlegend's Chess Bot, Z27Tube and Kinnda
  Chess, and their logos.
- The original artwork in this repository, including the images in `public/`
  and the Sweetheart piece set in `public/pieces/sweetheart/`.
- Music streamed by the site, which is not part of this repository (except
  the track listed under Third-party components, which keeps its own license).

All of those stay with their owners, and all rights in them are reserved.

## Third-party components

- **"A Short Walk With You"** (`public/music/a-short-walk-with-you.mp3`), from
  the album *Up All Night* (2018) by Purrple Cat (https://purrplecat.com),
  Creative Commons Attribution-ShareAlike 4.0
  (https://creativecommons.org/licenses/by-sa/4.0/). Source:
  https://purrplecat.itch.io/up-all-night

- **Maia3** (`public/maia3/maia3-5m.fp16.onnx`) by Daniel Monroe, George
  Eilender, Philip Chalmers, Zhenwei Tang and Ashton Anderson, CSSLab, University
  of Toronto, GNU AGPL version 3. See `public/maia3/LICENSE`. Source:
  https://github.com/CSSLab/maia3 This is the fp16 ONNX conversion published at
  https://huggingface.co/bqrio/maia3-onnx with the same weights.
- **ONNX Runtime Web** by Microsoft, MIT license. Source:
  https://github.com/microsoft/onnxruntime
- **Mediabunny** by Vanilagy and contributors, MPL 2.0, unmodified (makes the
  replay videos). Source: https://github.com/Vanilagy/mediabunny
- **Stockfish 18** (`public/stockfish/`), GNU GPL version 3. See
  `public/stockfish/Copying.txt`. Source: https://github.com/nmrugg/stockfish.js
- **Standard piece set** (`src/utils/cburnettPieceSvg.js`) by Colin M.L.
  Burnett, CC BY-SA 3.0, from
  https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces
- **Puzzles and opening names** (`src/utils/puzzles-lichess.json`,
  `src/utils/ecoOpenings.json`), from Lichess open data, CC0.
