/* ZLEGEND2700's voice -- line banks for the "bot talks" welcome beat
   (HomePage) and post-game one-liners (Play), both rendered through
   BotBubble.jsx. Kept as plain data + two picker functions so the
   personality lives in one place and both call sites stay simple. Lines
   for the game screen have to fit his card: MAX_LINE characters.

   Voice: cocky arcade rival, not mean-spirited -- "can you beat it??"
   energy, not trash talk that'd make a first-time visitor bounce. */

import { afterLossLines, pickMemoryLine } from "./rankBotMemory";

const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const WELCOME_FIRST_TIME = [
  "New challenger. I'm Zlegend2700. Pick a mode, I'll be ready whenever you are.",
  "Never seen you before. Bot, puzzle, whatever you want first. I'm not picky about how I win.",
  "Fresh face! Fair warning: I don't go easy just because it's your first time.",
];

/** `rankElo` is the returning player's Rank Bot rating (or null if they've
 *  never played it), `games` their Rank Bot game count. */
const welcomeBack = (rankElo, games) => {
  if (rankElo == null || games < 1) {
    return pick([
      "Back again? Good. The board missed you. Well, I didn't, but the board did.",
      "You're back. Let's find something to lose at today.",
    ]);
  }
  if (rankElo >= 1800) {
    return pick([
      `You again. ${rankElo} rated and still coming back for more. Respect. Let's go.`,
      `Rank Bot has you at ${rankElo} now. That's actually a little annoying. Rematch.`,
    ]);
  }
  if (rankElo <= 800) {
    return pick([
      `Last I checked you were sitting around ${rankElo}. Should I set up the board or the training wheels?`,
      `${rankElo}, huh. We've got some work to do.`,
    ]);
  }
  return pick([
    `Welcome back. ${rankElo} and climbing. Let's see if that holds up today.`,
    `${games} games in and you're still showing up. I like that. Let's make it ${games + 1}.`,
  ]);
};

/* The longest line his card holds on a small phone. A test checks every line. */
export const MAX_LINE = 53;

/* What he says while a game is on. No ratings (the cards show them), and
   nothing that gives a move away. A line may only claim what's certain when
   it's said: "I have your queen" is, "that was free" isn't. */
export const GAME_LINES = {
  opening: [
    "Oh good, a volunteer.",
    "I already know how this ends. Go ahead though.",
    "Be honest. Did you warm up, or is this it?",
    "I cleared my schedule for this. Took four seconds.",
    "Play whatever you like. I'll act surprised.",
    "Good luck. I mean that in the least helpful way.",
    "I ironed my cape for this. Don't waste it.",
  ],
  openingRank: [
    "New challenger. Show me what you've got.",
    "First game? I'll be gentle. That was a lie.",
    "I'm going to watch every move you make. No pressure.",
  ],
  openingRankAgain: [
    "You came back. I love that for me.",
    "I remember how you play. I tell people about it.",
    "Rematch? Your last game is my favorite comedy.",
    "Back already? I hadn't even finished gloating.",
  ],
  openingDumb: [
    "Which way do the horses go again?",
    "I read half a chess book. The back half.",
    "I'm feeling extremely smart today. Watch this.",
  ],

  /* Rank Bot, when the game turns. */
  ahead: [
    "Hold on. That wasn't supposed to happen.",
    "You're winning? Screenshot it. You'll want proof.",
    "Enjoy this part. It's my favorite part to take away.",
    "Look at you, winning. Try not to think about it.",
    "You're ahead. Your hands are shaking, aren't they?",
  ],
  turned: [
    "You had it. You actually had it.",
    "And there it goes. Beautiful. Do it again sometime.",
    "I got worried. Then I remembered who I'm playing.",
    "Did you hear that? That was your lead leaving.",
    "I'm winning again. Funny how that works.",
  ],

  tookQueen: [
    "Your queen says hi. She likes it better over here.",
    "Queen acquired. She seemed relieved.",
    "I have your queen. I'm not giving her back.",
    "That was the good one, right? The tall one?",
  ],
  lostQueen: [
    "My queen? Fine. She was getting bossy anyway.",
    "You took my queen. I'm telling everyone.",
    "Okay. OKAY. I'm calm. I'm very calm.",
    "She'll be avenged. I just need a minute.",
  ],
  tookPiece: [
    "Ooh, for me? You shouldn't have.",
    "Adding that one to my collection.",
    "Mine now. Finders keepers.",
    "I'm starting a little museum of your pieces.",
    "Yoink.",
  ],
  lostPiece: [
    "I wasn't using that one.",
    "Take it. It never laughed at my jokes.",
    "Wow. We were having such a nice time.",
    "I'm writing your name down.",
    "Rude. Noted. Remembered forever.",
  ],
  tookPawn: [
    "Snack.",
    "One less thing for you to worry about.",
    "Tiny. Crunchy. Delicious.",
  ],
  gaveCheck: [
    "Check. Tell your king I said boo.",
    "Knock knock. It's about your king.",
    "Check. He looks nervous. Do you look nervous?",
    "Run along, little king.",
  ],
  gotCheck: [
    "Check? In my own house?",
    "Ooh, a check. Did that feel good?",
    "Cute check. Did it come with a plan?",
    "My king needed the exercise anyway.",
  ],
  castled: [
    "Hiding already? We just got started.",
    "Nice little fort. I'll bring snacks.",
    "Castled. Very responsible. Very boring.",
  ],
  earlyQueen: [
    "Queen out already? Somebody's excited.",
    "Bringing the queen out early. Bold. Let's see.",
  ],
  sidePawn: [
    "Ah yes, the edge pawn. Terrifying.",
    "That pawn move was so quiet I nearly fell asleep.",
  ],
  promoted: [
    "New queen, who dis?",
    "That pawn believed in itself. Unlike some people.",
  ],
  youPromoted: [
    "A new queen? That feels like an overreaction.",
    "Congratulations on the baby.",
  ],
  undo: [
    "I saw that.",
    "Undo? I'll pretend I didn't notice. I noticed.",
    "Sure, take it back. I'll remember both versions.",
  ],
  hint: [
    "Asking for help? I'll wait. Loudly.",
    "Getting a second opinion? On THAT position?",
    "Psst. The answer is to play better.",
  ],
  slow: [
    "Take your time. I'm immortal.",
    "Still there? Wave if you're stuck.",
    "I've started a podcast while you think.",
    "Any day now. My hair is growing back.",
    "Staring at it won't make it better. I checked.",
  ],
  endgame: [
    "Endgame. This is where I get annoying.",
    "Almost no pieces left. Nowhere to hide them.",
  ],

  /* Between events, by how the game is going for him. */
  winning: [
    "Blink twice if you're letting me win.",
    "I could do this eyes closed. They are closed.",
    "Don't resign yet. I'm having a lovely time.",
    "You're doing great. I'm legally required to say so.",
    "This is going in the highlight reel. Mine.",
    "Somewhere, a chess coach just felt a chill.",
  ],
  even: [
    "Interesting move. I hated it.",
    "I've seen that move before. In a horror film.",
    "Do you always play like this or is it my birthday?",
    "My cat plays that move. My cat is terrible.",
    "I'm three moves deep and one snack in.",
    "That's one of the moves of all time.",
    "You play like someone who skips tutorials.",
    "Hmm. No, go on. I want to see where this goes.",
  ],
  losing: [
    "I'm not losing. I'm building suspense.",
    "This is all part of the plan. The plan is new.",
    "The sun was in my eyes.",
    "Someone's been practicing. It's creepy.",
    "I let you have that. You're welcome.",
    "My controller isn't even plugged in.",
  ],
  dumb: [
    "I meant to do that. Probably.",
    "Is it bad that I don't know what that one does?",
    "Trust me, I'm a professional. At something.",
    "I moved it because it looked lonely.",
    "My strategy is vibes.",
    "Do the little castles go diagonal? Asking for me.",
  ],
};

/* A line from one of the banks that he hasn't said this game (`said`, a Set
   that this adds to). Once a bank runs dry it starts over. */
function sayFrom(bank, said) {
  const lines = GAME_LINES[bank];
  if (!lines) return null;
  let left = lines.filter((l) => !said.has(l));
  if (!left.length) { lines.forEach((l) => said.delete(l)); left = lines; }
  const line = pick(left);
  said.add(line);
  return line;
}

/** Any bank by name: the turning points, undo, hint and slow. */
export const pickGameLine = (bank, said = new Set()) => sayFrom(bank, said);

/* The first thing he says when a new game starts. */
export function pickOpeningLine({ botId, games, memory = null }, said = new Set()) {
  if (botId === "dumb") return sayFrom("openingDumb", said);
  if (botId !== "rank") return sayFrom("opening", said);
  /* Rank Bot brings up the last game, when he remembers one. */
  const remembered = pickMemoryLine(memory);
  if (remembered) return remembered;
  return sayFrom(!games ? "openingRank" : Math.random() < 0.5 ? "openingRankAgain" : "opening", said);
}

/* Turns between his remarks, in half-moves. Losing a queen can't wait; a
   smaller event waits a move or two, and small talk only fills a silence. */
const EVENT_GAP = 4;
const CHATTER_GAP = 8;
const ENDGAME_PIECES = 7;

const biggestNew = (now, before) => {
  const left = [...before];
  const added = now.filter((t) => { const i = left.indexOf(t); if (i < 0) return true; left.splice(i, 1); return false; });
  return Math.max(0, ...added);
};

/** Which bank fits the two moves just played (the player's, then his), or
 *  null to keep quiet. `taken` / `lost` are the pieces he and the player have
 *  captured, with the same lists from a turn ago; `pieces` leaves out the kings; `gap` is how many half-moves
 *  since he last spoke; `roll` picks small talk over a small event; `edge` is how far ahead he is, in pawns. */
export function gameLineBank({ botId, playerSan = "", botSan = "", ply, gap, edge = 0, taken = [], takenBefore = [], lost = [], lostBefore = [], pieces = 30, endgameSaid = false, roll = Math.random() }) {
  const got = botSan.includes("x") ? biggestNew(taken, takenBefore) : 0;
  const gave = playerSan.includes("x") ? biggestNew(lost, lostBefore) : 0;
  if (got === 5) return "tookQueen";
  if (gave === 5) return "lostQueen";
  if (botSan.includes("=")) return "promoted";
  if (playerSan.includes("=")) return "youPromoted";
  if (gap < EVENT_GAP) return null;
  const chatter = botId === "dumb" ? "dumb" : edge >= 1 ? "winning" : edge <= -1 ? "losing" : "even";
  /* A check or a pawn isn't always worth a remark of its own. */
  const minor = (bank) => (roll < 0.4 ? chatter : bank);
  if (got > 1) return "tookPiece";
  if (gave > 1) return "lostPiece";
  if (botSan.includes("+")) return minor("gaveCheck");
  if (playerSan.includes("+")) return minor("gotCheck");
  if (playerSan.startsWith("O-O")) return "castled";
  if (ply <= 10 && playerSan.startsWith("Q")) return "earlyQueen";
  if (ply <= 16 && /^[ah][3-6]$/.test(playerSan)) return "sidePawn";
  if (!endgameSaid && pieces <= ENDGAME_PIECES) return "endgame";
  if (got === 1) return minor("tookPawn");
  return gap < CHATTER_GAP ? null : chatter;
}

export function pickWelcomeLine({ firstVisit, rankElo, games }) {
  return firstVisit ? pick(WELCOME_FIRST_TIME) : welcomeBack(rankElo, games);
}

/* Post-game reaction -- deliberately cheap to compute (no move grading
   involved, that's a whole Stockfish pass now) -- just the final result,
   who won, the material count, and which "personality of the day" the
   bot was playing as (see gameStyle in App.jsx), all already sitting in
   state by the time the game ends. `lostLeadMove` is the move the player
   was winning on, if Rank Bot took the game back from them. `memory` and
   `before` are what he remembers of this game and the one before it, and
   `onWall` says this win put the player on his Wall of Fame. */
export function pickPostGameLine({ result, playerWon, isDraw, youDiff, styleLabel, lostLeadMove = null, memory = null, before = null, onWall = false }) {
  if (!result) return null;
  if (isDraw) {
    return pick([
      "A draw. Fine. I'll allow it, this time.",
      "Half a point each. We're both disappointed.",
    ]);
  }
  if (playerWon && onWall) {
    return pick([
      "Fine. You're on my Wall of Fame. Don't frame it.",
      "Your name's going on my wall. I'll be under it. Sad.",
    ]);
  }
  if (playerWon) {
    if (youDiff < 0) {
      return pick([
        "You won that DOWN material? Okay, that one stung.",
        "Beat me a piece down. I need a minute.",
      ]);
    }
    return pick([
      "Alright, that one's yours. I want a recount.",
      "Not bad. Don't get used to it.",
      "You got me. I'll be in my room. Rematch in five.",
    ]);
  }
  const compared = afterLossLines(memory, before);
  if (compared.length && (!lostLeadMove || Math.random() < 0.4)) return pick(compared);
  if (lostLeadMove) {
    return pick([
      `You were winning on move ${lostLeadMove}. What happened?`,
      `Go and look at move ${lostLeadMove}. That game was yours.`,
      "You had me beaten and still lost. Go again?",
    ]);
  }
  if (youDiff > 2) {
    return pick([
      "You were UP material and still lost. We need to talk.",
      "Material lead, lost anyway. That's a you problem.",
    ]);
  }
  return pick([
    `${styleLabel ? styleLabel + " mode paid off there." : "That one's mine."} Run it back?`,
    "GG. That's how it's done.",
    "Another one for the pile. Go again?",
  ]);
}
