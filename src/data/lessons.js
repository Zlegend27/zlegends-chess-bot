/* ================================================================
   Lesson content -- structured coach lessons for LessonPlayer.jsx.

   Each chapter is a `mainLine` (a plain SAN move array, same
   convention as everything else in this app -- puzzle banks, opening
   book, move lists) plus a `beats` array of interactive checkpoints,
   each anchored to a ply in that line via `afterPly` (0 = starting
   position, 1 = after White's first move, etc.).

   Beat types (see LessonPlayer.jsx for how each renders/behaves):
   - playthrough: step/autoplay through the chapter's line first, like
                  the Openings Library replay -- see the game before
                  dissecting it. `toPly` bounds it (default: whole line).
   - narration:  coach's text at a position. "Next" to continue.
   - think:      a strategic question -- student can try a move on the
                 live board first, gets matched against `ideaMove` (if
                 given) before the explanation reveals either way.
   - branch:     one or more named sidelines from the same position,
                 each played out on request; returns to the branch
                 point and resumes the main line when done.
   - puzzle:     find-the-move, checked against `solution` (an
                 alternating [student, reply, student, reply, ...] SAN
                 array -- identical convention to the puzzle bank's own
                 `.moves`, so it reuses that exact interaction).

   Chapter 1's game/lines come from the coach's own PGN
   (chess.com analysis collection, linked in `resources`) -- the
   auto-transcribed video alone had garbled notation, so every move
   here is from the PGN, with the transcript supplying the coaching
   commentary around them.
   ================================================================ */

/* The coached game, flattened from the PGN's 8.Rb1 variation (the
   video's actual game). Plies: 1=e4 ... 13=O-O, 14=e6, 15=Rb1, 16=d5,
   17=exd5, 18=exd5, 19=Bb5, 20=Bg4, 21=Re1, 22=Nd4, 23=Ba4, 24=Rb8,
   25=Bb3, 26=b5, 27=a3, 28=Qd7, 29=Be3, 30=Nxb3, 31=cxb3, 32=d4,
   33=Ne5, 34=Bxd1, 35=Nxd7, 36=Nxd7, 37=Nxd1, 38=dxe3, 39=Rxe3,
   40=Rfe8. */
const CH1_GAME = [
  "e4", "c5", "Nf3", "g6", "Bc4", "Bg7", "d3", "Nc6", "Nc3", "Nf6",
  "Bd2", "O-O", "O-O", "e6", "Rb1", "d5", "exd5", "exd5", "Bb5", "Bg4",
  "Re1", "Nd4", "Ba4", "Rb8", "Bb3", "b5", "a3", "Qd7", "Be3", "Nxb3",
  "cxb3", "d4", "Ne5", "Bxd1", "Nxd7", "Nxd7", "Nxd1", "dxe3", "Rxe3", "Rfe8",
];

/* How to play chess: for someone who has never played. One idea per
   chapter, and every idea is something to DO, not only read: each piece
   gets a "stars" drill (move it around an empty board to collect the
   stars, which is how its move sinks in), then a capture or a checkmate on
   a small real position (`startFen`, always with both kings). Checked move
   by move, and every drill for reachability, in lessons.test.js.

   `video`: a YouTube video id for the chapter's video in the Zlegend2700
   how-to-play series; when set, the chapter shows a "Watch the video"
   button. Fill in as the videos come out. */
const HOW_TO_PLAY = {
  id: "how-to-play",
  title: "How to play chess",
  desc: "Never played? Start here: the board, how each piece moves, check and checkmate, special moves, and a first plan for your games.",
  orientation: "white",
  beginner: true,
  guide: "/guides/how-to-play-chess",
  chapters: [
    {
      number: 1,
      title: "The board and the goal",
      video: null,
      mainLine: ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"],
      beats: [
        {
          type: "narration",
          afterPly: 0,
          text: "This is a chessboard: 64 squares, 8 across and 8 down. Each player starts with 16 pieces: a king, a queen, two rooks, two bishops, two knights and eight pawns. White always moves first, then you take turns, one move each.",
        },
        {
          type: "narration",
          afterPly: 0,
          text: "The goal is to checkmate the other king: attack it so that it has no way to escape. Pieces can be captured along the way, but the king itself is never taken. Checkmate ends the game.",
        },
        {
          type: "playthrough",
          afterPly: 0,
          toPly: 6,
          text: "Here's a trap beginners fall into all the time. Press Play and watch the white queen and bishop both aim at f7, the weak square beside Black's king.",
        },
        {
          type: "puzzle",
          afterPly: 6,
          prompt: "Your turn, as White. Find the checkmate: look at the square the queen and the bishop are both aiming at.",
          solution: ["Qxf7#"],
          explanation: "Checkmate! The queen attacks the king, the bishop guards the queen so the king can't take it, and the king's own pieces block every escape. Next: how each piece moves, one at a time.",
        },
      ],
    },
    {
      number: 2,
      title: "The rook",
      video: null,
      startFen: "6k1/8/8/8/p6p/8/8/R5K1 w - - 0 1",
      mainLine: ["Rxa4", "Kh8", "Rxh4+"],
      beats: [
        {
          type: "stars",
          afterPly: 0,
          piece: "R",
          from: "a1",
          stars: ["a6", "f6", "f2"],
          prompt: "The rook moves in straight lines: up, down, left or right, as far as it likes. Collect all the stars. Tap the rook's glowing squares to move it.",
          done: "That's the rook: straight lines, any distance.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          prompt: "Pieces capture by landing on an enemy piece. Capture the black pawn on a4 with your rook.",
          solution: ["Rxa4"],
          explanation: "The rook slid up the file and took the pawn.",
        },
        {
          type: "puzzle",
          afterPly: 2,
          prompt: "Now capture the other pawn, on h4. Rooks move sideways too.",
          solution: ["Rxh4+"],
          explanation: "All the way across the board in one move. And it's check: the rook now attacks Black's king on h8. More on check soon.",
        },
      ],
    },
    {
      number: 3,
      title: "The bishop",
      video: null,
      startFen: "6k1/8/8/6n1/8/8/8/2B3K1 w - - 0 1",
      mainLine: ["Bxg5"],
      beats: [
        {
          type: "stars",
          afterPly: 0,
          piece: "B",
          from: "c1",
          stars: ["f4", "h6", "d2"],
          prompt: "The bishop moves diagonally, as far as it likes. Collect the stars. Notice it always stays on squares of the same color.",
          done: "That's the bishop: diagonals only, and always on one color. Each player has one bishop for the light squares and one for the dark.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          prompt: "Capture the black knight on g5 with your bishop.",
          solution: ["Bxg5"],
          explanation: "Four squares along the diagonal, and the knight is gone.",
        },
      ],
    },
    {
      number: 4,
      title: "The queen",
      video: null,
      startFen: "k7/8/1K6/8/3p4/8/8/3Q4 w - - 0 1",
      mainLine: ["Qxd4", "Kb8", "Qd8#"],
      beats: [
        {
          type: "stars",
          afterPly: 0,
          piece: "Q",
          from: "d1",
          stars: ["d7", "h3", "c8"],
          prompt: "The queen is the strongest piece: she moves like a rook and a bishop together, straight or diagonally, as far as she likes. Collect the stars.",
          done: "Straight and diagonal, any distance. That's why she's worth so much: don't give her away.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          prompt: "Capture the pawn on d4 with your queen.",
          solution: ["Qxd4"],
          explanation: "Straight up the file. Black's king had to step to b8.",
        },
        {
          type: "puzzle",
          afterPly: 2,
          acceptMate: true,
          prompt: "Now checkmate! Your king on b6 already covers the squares in front of Black's king. Attack it with the queen so it has nowhere to go.",
          solution: ["Qd8#"],
          explanation: "Checkmate! The queen attacks along the back row, and your king guards every square the black king could run to.",
        },
      ],
    },
    {
      number: 5,
      title: "The knight",
      video: null,
      startFen: "6k1/8/8/8/8/2p5/8/1N4K1 w - - 0 1",
      mainLine: ["Nxc3"],
      beats: [
        {
          type: "stars",
          afterPly: 0,
          piece: "N",
          from: "b1",
          stars: ["c3", "e4", "f6"],
          prompt: "The knight moves in an L: two squares one way, then one square to the side. It's the only piece that can jump over others. Collect the stars.",
          done: "Two and one, like a capital L. It always lands on a square of the other color.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          prompt: "Capture the pawn on c3 with your knight.",
          solution: ["Nxc3"],
          explanation: "Two up and one across. The knight lands only on the end square of its L.",
        },
      ],
    },
    {
      number: 6,
      title: "The pawn",
      video: null,
      startFen: "6k1/1P6/8/3p4/4P3/8/8/6K1 w - - 0 1",
      mainLine: ["exd5", "Kh8", "b8=Q+"],
      beats: [
        {
          type: "stars",
          afterPly: 0,
          piece: "P",
          from: "e2",
          stars: ["e4", "e6"],
          prompt: "Pawns only move forward, one square at a time. On its very first move a pawn may go two squares. Collect the stars.",
          done: "Forward only, never back. Two squares only on its first move.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          prompt: "Pawns move straight but capture diagonally, one square forward. Capture the pawn on d5 with your pawn on e4.",
          solution: ["exd5"],
          explanation: "A pawn can't capture straight ahead, only on the diagonal in front of it.",
        },
        {
          type: "puzzle",
          afterPly: 2,
          prompt: "A pawn that reaches the far end of the board becomes any piece you like: almost always a queen. Push your pawn on b7 to the last row.",
          solution: ["b8=Q+"],
          explanation: "A brand new queen, and it gives check straight away. This is called promotion.",
        },
      ],
    },
    {
      number: 7,
      title: "The king and check",
      video: null,
      startFen: "4r1k1/8/8/8/8/8/3P1P2/3QK3 w - - 0 1",
      mainLine: ["Kf1"],
      beats: [
        {
          type: "stars",
          afterPly: 0,
          piece: "K",
          from: "e1",
          stars: ["e3", "g4", "f6"],
          prompt: "The king moves one square in any direction. Slow, but it's the piece you can never lose. Collect the stars.",
          done: "One step at a time, any direction.",
        },
        {
          type: "narration",
          afterPly: 0,
          text: "When a piece attacks the king, the king is in check. Here Black's rook on e8 is attacking your king down the e-file. You must get out of check straight away: move the king, block the attack, or capture the attacker.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          anyLegal: true,
          prompt: "Get your king out of check. Any move that does it is right: the board only lets you play moves that escape.",
          solution: ["Kf1"],
          explanation: "Safe! Stepping the king aside and putting a piece in the way both work. A king can never move onto a square that's attacked, and you can never make a move that leaves your own king in check.",
        },
      ],
    },
    {
      number: 8,
      title: "Checkmate",
      video: null,
      startFen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
      mainLine: ["Ra8#"],
      beats: [
        {
          type: "narration",
          afterPly: 0,
          text: "Checkmate is check with no way out: the king can't move to safety, nothing can block, and the attacker can't be captured. Whoever gives checkmate wins.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          acceptMate: true,
          prompt: "Black's king is stuck behind its own pawns. Give checkmate with your rook.",
          solution: ["Ra8#"],
          explanation: "Checkmate on the back row! The king's own pawns block every escape. This is called a back-rank mate, and it happens in real games all the time.",
        },
      ],
    },
    {
      number: 9,
      title: "Special moves",
      video: null,
      startFen: "k7/3p4/8/4P3/8/8/5PPP/4K2R w K - 0 1",
      mainLine: ["O-O", "d5", "exd6"],
      beats: [
        {
          type: "puzzle",
          afterPly: 0,
          prompt: "Castling tucks your king away and brings the rook into play, in one move. Move the king two squares toward the rook. (You can only castle if neither piece has moved, nothing is in between, and the king isn't in check and doesn't cross or land on an attacked square.)",
          solution: ["O-O"],
          explanation: "The king went two squares to g1 and the rook jumped over it to f1. Now the king hides behind its pawns.",
        },
        {
          type: "puzzle",
          afterPly: 2,
          prompt: "Black just moved a pawn two squares, right past yours on e5. On the very next move only, your pawn may capture it as if it had moved one square: move your pawn diagonally to d6.",
          solution: ["exd6"],
          explanation: "That's called en passant (French for \"in passing\"). It's one of the rarest moves in chess, and it's only allowed straight after the two-square pawn move.",
        },
        {
          type: "narration",
          afterPly: 3,
          text: "One last rule: if a player has no legal move and their king is NOT in check, it's stalemate, and the game is a draw. So when you're winning, make sure your opponent always has a move until you checkmate.",
        },
      ],
    },
    {
      number: 10,
      title: "Your first game plan",
      video: null,
      mainLine: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"],
      beats: [
        {
          type: "narration",
          afterPly: 0,
          text: "Three simple ideas win lots of games at the start: put a pawn in the center, bring your knights and bishops out, and castle your king to safety. Let's play them.",
        },
        {
          type: "playthrough",
          afterPly: 0,
          toPly: 2,
          text: "1.e4: a pawn to the center, which also opens paths for the queen and a bishop. Black does the same.",
        },
        {
          type: "think",
          afterPly: 2,
          prompt: "Bring a piece out. A good move attacks Black's pawn on e5 at the same time. Try one.",
          ideaMove: "Nf3",
          answer: "Nf3: the knight comes out toward the center and attacks e5 straight away. Knights usually come out before bishops.",
        },
        {
          type: "think",
          afterPly: 4,
          prompt: "Next, a bishop. Which bishop move points at Black's weak f7 square?",
          ideaMove: "Bc4",
          answer: "Bc4: the bishop aims at f7, right beside Black's king.",
        },
        {
          type: "puzzle",
          afterPly: 6,
          prompt: "Your pieces are out, and nothing is between the king and the rook. Castle!",
          solution: ["O-O"],
          explanation: "Center, pieces out, king safe, all in four moves. You know how to play chess! Now try it for real: play Rank Bot, who starts gentle and finds your level.",
        },
      ],
    },
  ],
};

export const LESSONS = [
  HOW_TO_PLAY,
  {
    id: "hyper-accelerated-dragon",
    title: "Hyper-Accelerated Dragon",
    desc: "A Black repertoire against 1.e4 built around winning the fight for d5.",
    orientation: "black",
    cover: "/blueeyes.webp",
    resources: [
      { label: "Lesson source: full analysis (chess.com)", url: "https://www.chess.com/analysis/collection/accelereated-dragon-opening-xqCV2qLz/3GSiyz3iAa/analysis" },
      { label: "Accelerated Dragon overview (Wikipedia)", url: "https://en.wikipedia.org/wiki/Sicilian_Defence,_Accelerated_Dragon_Variation" },
      { label: "Explore the position yourself (Lichess analysis)", url: "https://lichess.org/analysis/pgn/1.%20e4%20c5%202.%20Nf3%20g6" },
    ],
    /* Named repertoire lines for the Theory Trainer -- the trainer plays
       White's side of whichever lines still match the game so far, and
       flags the student when their Black move leaves all of them.
       Lines end where the coach's known theory ends; the engine takes
       over from there. */
    repertoire: [
      { name: "The main plan (…e6 & …d5)", line: CH1_GAME.slice(0, 27) },
      { name: "Bishop-trade plan (…d6 & …Bg4)", line: [...CH1_GAME.slice(0, 13), "d6", "Rb1", "Bg4", "h3", "Bxf3", "Qxf3", "Nd4"] },
      { name: "vs the space-grab 8.e5", line: [...CH1_GAME.slice(0, 14), "e5"] },
    ],
    chapters: [
      {
        number: 1,
        title: "Move Order & the Fight for d5",
        mainLine: CH1_GAME,
        beats: [
          {
            type: "playthrough",
            afterPly: 0,
            text: "First, watch the whole game — a 1700-rated White player develops all their pieces \"normally\" and still gets run over by move 20. Step through or hit play, then we'll break down why.",
          },
          {
            type: "narration",
            afterPly: 4,
            text: "This is the Accelerated Dragon: ...g6 immediately, skipping ...d6 entirely. The difference from the regular Dragon matters — the whole system is built around playing ...d5 in ONE move. In the regular Dragon (...d6 first), reaching d5 costs two tempi. Here it costs one, and that tempo is worth a lot.",
          },
          {
            type: "narration",
            afterPly: 8,
            text: "Count the pressure on d4: the c5-pawn, the Bg7, and now Nc6 — three attackers before White has finished developing. White would love to play d4, but it's simply not available. Notice White's moves all look reasonable individually; nothing ties them into a plan.",
          },
          {
            type: "think",
            afterPly: 13,
            prompt: "Both sides have castled, and Black's only undeveloped piece is the light-squared bishop. What's the plan? Try a move.",
            ideaMove: "e6",
            answer: "...e6! It looks quiet, but it's the point of the whole system: it prepares ...d5 in one push. White's e4 pawn, knight and bishop all eye d5, but with the e6 pawn behind it the break still comes, and White can't really stop it. (The bishop develops naturally afterward — often to b7 or g4 depending on how White reacts.)",
          },
          {
            type: "branch",
            afterPly: 13,
            prompt: "There's more than one good plan here — let me show you two:",
            options: [
              {
                label: "Bishop-trade plan: …d6 and …Bg4",
                line: ["d6", "Rb1", "Bg4", "h3", "Bxf3", "Qxf3", "Nd4"],
                note: "Trading the light-squared bishop is usually a concession — but here it's a trick. After ...Bg4, h3 Bxf3 Qxf3, the d4 square has lost its last defender: ...Nd4 hits the queen with tempo and the knight is a monster. Black is comfortable.",
              },
              {
                label: "My recommendation: …e6 then …d5",
                line: ["e6"],
                note: "Here's the simple idea I'd play: ...e6 prepares ...d5, and White can't really stop it. Control of the center first — then Black decides whether to attack on the queenside or kingside depending on what White does.",
              },
            ],
          },
          {
            type: "branch",
            afterPly: 14,
            prompt: "Before White's reply — a question I get all the time: can't White just grab space with e5 here?",
            options: [
              {
                label: "See 8.e5 on the board",
                line: ["e5"],
                note: "Don't fear this move — welcome it. The pawn on e5 chases your knight to a better future (it reroutes toward d5/c7 or g4), and the pawn itself becomes a long-term weakness that Black's pieces gang up on. You'll see this pattern across many Accelerated Dragon lines: White's \"space-gaining\" e5 usually just drops the pawn later.",
              },
            ],
          },
          {
            type: "narration",
            afterPly: 16,
            text: "White played the planless 8.Rb1, and there it is: ...d5, the thematic break, achieved in one move. This is the position the whole move order was engineered to reach. White's pieces are developed but pointing at nothing.",
          },
          {
            type: "narration",
            afterPly: 19,
            text: "After the exchange on d5, Black recaptured with the pawn — opening the c8-bishop's diagonal. Now White plays Bb5, offering to trade on c6. Let them! Yes, it doubles Black's pawns, but you get the bishop pair, and more importantly White just traded off their best attacking piece. White was supposed to be playing for a kingside attack; that idea leaves the board with the bishop.",
          },
          {
            type: "think",
            afterPly: 21,
            prompt: "White just played Re1. Black's knight on c6 has a dream square available. Find it.",
            ideaMove: "Nd4",
            answer: "...Nd4! The knight lands on the square this whole opening fights for. It attacks the b5-bishop, eyes f3 and c2, and can't easily be evicted — c3 is occupied by White's own knight. Watch how much work this knight does for the rest of the game.",
          },
          {
            type: "think",
            afterPly: 23,
            prompt: "The bishop ran to a4. How does Black keep harassing it? (Hint: think pawns, not pieces.)",
            ideaMove: "Rb8",
            answer: "...Rb8, preparing ...b5. And here's the trap being set: once ...b5 is in and the bishop sits on b3, ...c4! hits it and it has no squares. a4 is covered by the b5 pawn, c2 by the knight, and a2 is blocked by White's own pawn. In the game White saw it and spent a move on a3, just to give the bishop a2.",
          },
          {
            type: "branch",
            afterPly: 28,
            prompt: "Quick honesty check: Black's last move (…Qd7) was a mistake. Taking on f3 first (…Bxf3) kept a big edge. White had one good try here:",
            options: [
              {
                label: "White's best try: 15.Ne5",
                line: ["Ne5"],
                note: "15.Ne5! hits both the queen on d7 and the g4-bishop. After the queens come off, Black is still a little better, but most of the advantage is gone. In the game, White missed it and played 15.Be3 instead... which loses on the spot. Let's see why.",
              },
            ],
          },
          {
            type: "puzzle",
            afterPly: 29,
            prompt: "White just played 15.Be3?? — pause here and find the win. Look for forcing moves and overloaded defenders. (Two Black moves to find.)",
            solution: ["Nxb3", "cxb3", "d4"],
            explanation: "Simple chess: trades first, then the fork. 15...Nxb3 16.cxb3 clears the d4 square — and now ...d4! hits the e3-bishop and c3-knight at once, while the g4-bishop still pins the f3-knight against the queen. Too many problems: whatever White tries, a piece falls.",
          },
          {
            type: "narration",
            afterPly: 40,
            text: "The cleanup, in case you're wondering how it resolves: 17.Ne5 tries to counterattack, but ...Bxd1 just takes the queen; after 18.Nxd7 Nxd7 19.Nxd1 dxe3 20.Rxe3 Rfe8, Black is up a piece for a pawn, with the better structure — against an opponent who never made an \"obvious\" mistake. That's the Accelerated Dragon promise: if White plays natural moves without a plan, the ...d5 break and the d4-knight do the rest.",
          },
        ],
      },
    ],
  },
];
