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

/* How to play chess: for someone who has never played and doesn't know a
   single rule, so nothing here names a square ("knight to f3" means
   nothing to them). Squares are shown instead: `marks` glow on the board
   and `arrows` point (both square names, read by LessonPlayer), and
   `afterArrows` appear once the step is done, to show what the move did.

   Every step leads with `goal`: a few words in big colored type saying
   what to do or what just happened. The coach's line below it (`prompt`,
   `text`, `done`, `explanation`) is the why, one or two short sentences.

   A step can have its own position (`fen`, plus `line` if moves should be
   played into it first, so the last one shows as just played); otherwise
   it uses the chapter's `startFen` and `mainLine` as usual. Chapter 1 is
   watched, not played: Next moves the rook and the board shows the same
   checkmate as every real game. Checked move by move, and every drill for
   reachability, in lessons.test.js.

   `video`: a YouTube video id for the chapter's video in the Zlegend2700
   how-to-play series; when set, the chapter shows a "Watch the video"
   button. Fill in as the videos come out. */
const HOW_TO_PLAY = {
  id: "how-to-play",
  title: "How to play chess",
  short: "Never played? Start here.",
  desc: "Never played? Start here: the goal, how each piece moves, check and checkmate, special moves, and a first plan for your games.",
  orientation: "white",
  beginner: true,
  guide: "/guides/how-to-play-chess",
  chapters: [
    {
      number: 1,
      title: "The goal: checkmate",
      video: null,
      startFen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
      mainLine: ["Ra8#"],
      beats: [
        {
          type: "narration",
          afterPly: 0,
          fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          goal: "This is chess",
          text: "Two players, White and Black, each start with 16 pieces. White moves first, then you take turns, one move each. Each side has one king (they're glowing). Trap the other king and you win.",
          marks: ["e1", "e8"],
        },
        {
          type: "narration",
          afterPly: 0,
          goal: "Win by trapping the enemy king",
          text: "This is Black's king. Its own pawns are boxing it in. Press Next and watch the white rook.",
          marks: ["g8"],
          arrows: [["a1", "a8"]],
        },
        {
          type: "narration",
          afterPly: 1,
          goal: "Checkmate! White wins",
          text: "The rook attacks the king, and the king has no safe square to run to. That's checkmate, and it's the whole goal of chess.",
          marks: ["g8"],
        },
      ],
    },
    {
      number: 2,
      title: "How the pieces move",
      video: null,
      mainLine: [],
      beats: [
        {
          type: "stars",
          afterPly: 0,
          piece: "R",
          from: "a1",
          stars: ["a6", "f6", "f2"],
          goal: "Collect the stars with the rook",
          prompt: "The rook moves in straight lines: up, down, left or right, as far as it wants. Tap or drag it.",
          done: "That's the rook: straight lines, any distance.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/8/8/8/p7/8/8/R5K1 w - - 0 1",
          goal: "Capture the black pawn",
          prompt: "To capture, move onto an enemy piece. It comes off the board.",
          marks: ["a4"],
          solution: ["Rxa4"],
          explanation: "The rook slid up and took the pawn.",
        },
        {
          type: "stars",
          afterPly: 0,
          piece: "B",
          from: "c1",
          stars: ["f4", "h6", "d2"],
          goal: "Collect the stars with the bishop",
          prompt: "The bishop moves diagonally, as far as it wants.",
          done: "That's the bishop. See how it stays on one color of square all game?",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/8/8/6n1/8/8/8/2B3K1 w - - 0 1",
          goal: "Capture the black knight",
          prompt: "Slide your bishop along the diagonal onto it.",
          marks: ["g5"],
          solution: ["Bxg5"],
          explanation: "Taken! Diagonals can cross the whole board.",
        },
        {
          type: "stars",
          afterPly: 0,
          piece: "Q",
          from: "d1",
          stars: ["d7", "h3", "c8"],
          goal: "Collect the stars with the queen",
          prompt: "The queen moves like a rook and a bishop together: straight or diagonal, any distance.",
          done: "She's your strongest piece, so don't give her away.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/8/8/7r/8/8/8/3Q2K1 w - - 0 1",
          goal: "Capture the black rook",
          prompt: "Which way can the queen reach it? Straight or diagonal?",
          marks: ["h5"],
          solution: ["Qxh5"],
          explanation: "Diagonal! The queen can go both ways.",
        },
        {
          type: "stars",
          afterPly: 0,
          piece: "N",
          from: "b1",
          stars: ["c3", "e4", "f6"],
          goal: "Collect the stars with the knight",
          prompt: "The knight jumps in an L: two squares one way, then one to the side.",
          done: "Two and one, like the letter L.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/8/8/8/8/2p5/P1P5/1N4K1 w - - 0 1",
          goal: "Capture the pawn with the knight",
          prompt: "The knight is the only piece that can jump over others. Your own pawns can't stop it.",
          marks: ["c3"],
          solution: ["Nxc3"],
          explanation: "Jumped right over your pawn and took it.",
        },
        {
          type: "stars",
          afterPly: 0,
          piece: "P",
          from: "e2",
          stars: ["e4", "e6"],
          goal: "Collect the stars with the pawn",
          prompt: "A pawn moves straight forward one square. On its very first move it may go two.",
          done: "Forward only, never back.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/8/8/3p4/4P3/8/8/6K1 w - - 0 1",
          goal: "Capture the black pawn",
          prompt: "Pawns capture differently: one square diagonally forward.",
          marks: ["d5"],
          solution: ["exd5"],
          explanation: "Straight to move, diagonal to capture.",
        },
        {
          type: "stars",
          afterPly: 0,
          piece: "K",
          from: "e1",
          stars: ["e3", "g4", "f6"],
          goal: "Collect the stars with the king",
          prompt: "The king moves one square in any direction. Keep it safe: it's the piece you can't lose.",
          done: "One step at a time, any direction.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/8/8/8/8/8/4p3/4K3 w - - 0 1",
          goal: "Capture the pawn with your king",
          prompt: "The king can capture too, as long as nothing protects the piece.",
          marks: ["e2"],
          solution: ["Kxe2"],
          explanation: "You know how every piece moves!",
        },
      ],
    },
    {
      number: 3,
      title: "Check and checkmate",
      video: null,
      startFen: "4r1k1/8/8/8/8/8/3P1P2/3QK3 w - - 0 1",
      mainLine: ["Kf1"],
      beats: [
        {
          type: "narration",
          afterPly: 0,
          goal: "Your king is in check!",
          text: "The black rook is attacking your king. That's called check, and you must stop it on your very next move.",
          marks: ["e1"],
          arrows: [["e8", "e1"]],
        },
        {
          type: "puzzle",
          afterPly: 0,
          anyLegal: true,
          goal: "Get your king out of check",
          prompt: "Step the king to a safe square, or put a piece in the way. The board only lets you play moves that work.",
          solution: ["Kf1"],
          explanation: "Safe! You can never leave your own king in check.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
          acceptMate: true,
          goal: "Now you: checkmate with the rook",
          prompt: "Just like in chapter 1. The king is stuck behind its own pawns.",
          solution: ["Ra8#"],
          explanation: "Checkmate! Check with no way out wins the game.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "k7/8/1K6/8/8/8/8/3Q4 w - - 0 1",
          acceptMate: true,
          goal: "Checkmate with the queen",
          prompt: "Your king already guards the glowing squares, so the black king can only stay on the top row. Attack it there.",
          marks: ["a7", "b7"],
          solution: ["Qd8#"],
          explanation: "Checkmate! Your king and queen worked together.",
        },
      ],
    },
    {
      number: 4,
      title: "Special moves",
      video: null,
      mainLine: [],
      beats: [
        {
          type: "puzzle",
          afterPly: 0,
          fen: "k7/8/8/8/8/8/5PPP/4K2R w K - 0 1",
          goal: "Castle: king two squares toward the rook",
          prompt: "Castling tucks your king away and brings the rook out, in one move. Allowed only if neither has moved yet.",
          marks: ["g1"],
          solution: ["O-O"],
          explanation: "The rook hopped over to the king's other side. Your king is safe behind its pawns.",
        },
        {
          type: "puzzle",
          afterPly: 0,
          fen: "6k1/1P6/8/8/8/8/8/6K1 w - - 0 1",
          goal: "Push your pawn to the last row",
          prompt: "A pawn that reaches the other end turns into a stronger piece, almost always a queen.",
          marks: ["b8"],
          solution: ["b8=Q+"],
          explanation: "A brand new queen! This is called promotion.",
        },
        {
          type: "puzzle",
          afterPly: 1,
          fen: "k7/3p4/8/4P3/8/8/8/4K3 b - - 0 1",
          line: ["d5"],
          goal: "Capture the pawn that just ran past",
          prompt: "It moved two squares to sneak past yours. Right now only, your pawn may take it by moving to the glowing square.",
          marks: ["d6"],
          solution: ["exd6"],
          explanation: "That's en passant, French for \"in passing\". It's only allowed straight away.",
        },
        {
          type: "narration",
          afterPly: 0,
          fen: "k7/2Q5/1K6/8/8/8/8/8 b - - 0 1",
          goal: "Stalemate is a draw",
          text: "It's Black's turn. The king isn't in check, but every square it could go to is attacked, so it has no move. Nobody wins. When you're winning, always leave the king a square until you can checkmate.",
          marks: ["a8"],
        },
      ],
    },
    {
      number: 5,
      title: "Your first game plan",
      video: null,
      mainLine: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"],
      beats: [
        {
          type: "narration",
          afterPly: 0,
          goal: "Three ideas for every game",
          text: "1. Take the center: the four glowing squares. 2. Bring out your knights and bishops. 3. Castle your king to safety.",
          marks: ["d4", "e4", "d5", "e5"],
        },
        {
          type: "puzzle",
          afterPly: 0,
          goal: "Push a pawn into the center",
          prompt: "Move the pawn in front of your king two squares, to the glowing square.",
          marks: ["e4"],
          solution: ["e4", "e5"],
          explanation: "Your pawn holds the center, and it opened paths for your queen and bishop. Black did the same.",
          afterArrows: [["d1", "h5"], ["f1", "a6"]],
        },
        {
          type: "puzzle",
          afterPly: 2,
          goal: "Bring a knight out",
          prompt: "The glowing square is a great home for this knight. Can you see why?",
          marks: ["f3"],
          arrows: [["g1", "f3"]],
          solution: ["Nf3", "Nc6"],
          explanation: "From there it attacks Black's pawn and watches the center. Black protects the pawn with a knight.",
          afterArrows: [["f3", "e5"]],
        },
        {
          type: "puzzle",
          afterPly: 4,
          goal: "Bring a bishop out",
          prompt: "Put the bishop on the glowing square. It will aim at the pawn next to Black's king.",
          marks: ["c4"],
          solution: ["Bc4", "Bc5"],
          explanation: "That pawn is guarded only by the king, so it's a weak spot. Black copies you.",
          afterArrows: [["c4", "f7"]],
        },
        {
          type: "puzzle",
          afterPly: 6,
          goal: "Castle your king to safety",
          prompt: "Nothing stands between your king and rook now. Move the king two squares toward the rook.",
          marks: ["g1"],
          solution: ["O-O"],
          explanation: "Center, pieces out, king safe, all in four moves.",
        },
        {
          type: "narration",
          afterPly: 7,
          goal: "Don't give pieces away",
          text: "Pieces are worth points: pawn 1, knight 3, bishop 3, rook 5, queen 9. Only trade if you get as much back. Now go play Rank Bot, who starts gentle and finds your level!",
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
    short: "A full plan for Black against 1.e4.",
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
            text: "First, watch the whole game: a 1700-rated White player develops all their pieces \"normally\" and still gets run over by move 20. Step through or hit play, then we'll break down why.",
          },
          {
            type: "narration",
            afterPly: 4,
            text: "This is the Hyper-Accelerated Dragon: ...g6 on move two, skipping ...d6 entirely. The difference from the regular Dragon matters: the whole system is built around playing ...d5 in ONE move. In the regular Dragon (...d6 first), reaching d5 costs two tempi. Here it costs one, and that tempo is worth a lot.",
          },
          {
            type: "narration",
            afterPly: 8,
            text: "Count the pressure on d4: the c5-pawn, the Bg7, and now Nc6. That's three attackers before White has finished developing. White would love to play d4, but it's simply not available. Notice White's moves all look reasonable individually; nothing ties them into a plan.",
          },
          {
            type: "think",
            afterPly: 13,
            prompt: "Both sides have castled, and Black's only undeveloped piece is the light-squared bishop. What's the plan? Try a move.",
            ideaMove: "e6",
            answer: "...e6! It looks quiet, but it's the point of the whole system: it prepares ...d5 in one push. White's e4 pawn, knight and bishop all eye d5, but with the e6 pawn behind it the break still comes, and White can't really stop it. (The bishop develops naturally afterward, often to b7 or g4 depending on how White reacts.)",
          },
          {
            type: "branch",
            afterPly: 13,
            prompt: "There's more than one good plan here. Let me show you two:",
            options: [
              {
                label: "Bishop-trade plan: …d6 and …Bg4",
                line: ["d6", "Rb1", "Bg4", "h3", "Bxf3", "Qxf3", "Nd4"],
                note: "Trading the light-squared bishop is usually a concession, but here it's a trick. After ...Bg4, h3 Bxf3 Qxf3, the d4 square has lost its last defender: ...Nd4 hits the queen with tempo and the knight is a monster. Black is comfortable.",
              },
              {
                label: "My recommendation: …e6 then …d5",
                line: ["e6"],
                note: "Here's the simple idea I'd play: ...e6 prepares ...d5, and White can't really stop it. Control of the center first, then Black decides whether to attack on the queenside or kingside depending on what White does.",
              },
            ],
          },
          {
            type: "branch",
            afterPly: 14,
            prompt: "Before White's reply, a question I get all the time: can't White just grab space with e5 here?",
            options: [
              {
                label: "See 8.e5 on the board",
                line: ["e5"],
                note: "Don't fear this move, welcome it. The pawn on e5 chases your knight to a better future (it reroutes toward d5/c7 or g4), and the pawn itself becomes a long-term weakness that Black's pieces gang up on. You'll see this pattern across many Accelerated Dragon lines: White's \"space-gaining\" e5 usually just drops the pawn later.",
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
            text: "After the exchange on d5, Black recaptured with the pawn, opening the c8-bishop's diagonal. Now White plays Bb5, offering to trade on c6. Let them! Yes, it doubles Black's pawns, but you get the bishop pair, and more importantly White just traded off their best attacking piece. White was supposed to be playing for a kingside attack; that idea leaves the board with the bishop.",
          },
          {
            type: "think",
            afterPly: 21,
            prompt: "White just played Re1. Black's knight on c6 has a dream square available. Find it.",
            ideaMove: "Nd4",
            answer: "...Nd4! The knight lands on the square this whole opening fights for. It attacks the b5-bishop, eyes f3 and c2, and can't easily be evicted: c3 is occupied by White's own knight. Watch how much work this knight does for the rest of the game.",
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
            prompt: "White just played 15.Be3??. Pause here and find the win. Look for forcing moves and overloaded defenders. (Two Black moves to find.)",
            solution: ["Nxb3", "cxb3", "d4"],
            explanation: "Simple chess: trades first, then the fork. 15...Nxb3 16.cxb3 clears the d4 square, and now ...d4! hits the e3-bishop and c3-knight at once, while the g4-bishop still pins the f3-knight against the queen. Too many problems: whatever White tries, a piece falls.",
          },
          {
            type: "narration",
            afterPly: 40,
            text: "The cleanup, in case you're wondering how it resolves: 17.Ne5 tries to counterattack, but ...Bxd1 just takes the queen; after 18.Nxd7 Nxd7 19.Nxd1 dxe3 20.Rxe3 Rfe8, Black is up a piece for a pawn, with the better structure, against an opponent who never made an \"obvious\" mistake. That's the Accelerated Dragon promise: if White plays natural moves without a plan, the ...d5 break and the d4-knight do the rest.",
          },
        ],
      },
    ],
  },
];
