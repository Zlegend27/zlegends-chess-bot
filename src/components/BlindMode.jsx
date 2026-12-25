/* ================================================================
   Blind Chess — play a full game entirely by voice, no board shown.

   Runs its OWN engine instance (createEngine()) so it can't disturb
   the main App board/modes in any way; the opponent is the same
   vendored Stockfish worker the difficulty tiers use. Conversation
   follows the confirm-over-accidents design: a unique parse commits,
   an ambiguous one asks which piece, a low-confidence voice result
   asks yes/no — a misheard move can never silently reach the board.

   What the browser heard is worked out in utils/moveHearing.js, from all
   of its guesses and the legal moves. Any question the coach asks also
   shows its answers as buttons, so a mishearing costs one tap.

   Voice is Web Speech API only (free, on-device). Browsers without
   speech recognition (Firefox) fall back to the always-present text
   input, which is also what makes this testable without a mic.
   ================================================================ */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Modal from "./Modal";
import { createEngine } from "../engine/chessEngine";
import { gameResult } from "../utils/gameResult";
import { stockfishBestMove, warmUpStockfish } from "../engine/stockfishEngine";
import { replayIntoEngine } from "../utils/share";
import { fullMoves } from "../utils/moveNumber";
import { loadSetting, saveSetting } from "../utils/storage";
import { saveGame } from "../utils/gameHistory";
import { ENGINE_VERSION } from "../utils/version";
import {
  parseClarification, filterByClarification, normalize,
  sanToSpeech, sqName, PIECE_SPOKEN,
} from "../utils/blindChess";
import { hearUtterance, isWholeMove } from "../utils/moveHearing";
import {
  describeTurn, describeBoard, describeCaptured, describeSummary, describeThreats,
  describeStanding, answerQuestion,
} from "../utils/blindDescriber";
import { logBlindMiss } from "../utils/blindMisses";
import { createSpeaker, createRecognizer, loadVoices, rankEnglishVoices } from "../utils/speech";

const BLIND_LEVELS = [
  { label: "1320 Elo", elo: 1320 },
  { label: "1500 Elo", elo: 1500 },
  { label: "2000 Elo", elo: 2000 },
];
/* The site added to an iPhone's home screen: Safari's speech recognition
   isn't available there. */
const INSTALLED_IPHONE = typeof window !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent)
  && (window.navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches);
const HINT_ELO = 2800;
/* A mouse and keyboard: the space bar talks, and the mic reopens by itself
   each turn unless that's switched off. Phones start with one tap a turn,
   because they often refuse a mic that wasn't opened by a tap. */
const HAS_MOUSE = typeof window !== "undefined" && !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
/* Listening again and again with nobody talking: stop after this many. */
const MAX_SILENT = 20;

const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const orList = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`);
/** "e4 e5 Nf3" as "1. e4 e5  2. Nf3". */
const numbered = (sans) => sans.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(" ");

export default function BlindMode({ onClose, closeLabel = "Back to the trainer" }) {
  const engRef = useRef(null);
  if (!engRef.current) engRef.current = createEngine();
  const eng = engRef.current;

  const [phase, setPhase] = useState("setup");        // setup | playing | over
  const [levelIdx, setLevelIdx] = useState(1);
  const [playerColor, setPlayerColor] = useState(1);
  /* What's on screen: the player's last words and the coach's answer. */
  const [talk, setTalk] = useState({ you: "", coach: [] });
  const [botThinking, setBotThinking] = useState(false);
  const [mic, setMic] = useState("off");              // off | starting | on
  const [hearing, setHearing] = useState("");         // the words as they come in
  const [pending, setPendingState] = useState(null);  // the coach's open question
  const [speaking, setSpeaking] = useState(false);
  /* The mic reopening by itself on the player's turn. See HAS_MOUSE. */
  const [handsFree, setHandsFree] = useState(() => loadSetting("blindHandsFree", HAS_MOUSE));
  const [voiceOn, setVoiceOn] = useState(true);
  const [input, setInput] = useState("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [resultText, setResultText] = useState(null);
  const [voices, setVoices] = useState([]);
  const [voiceName, setVoiceName] = useState(() => loadSetting("blindVoice", ""));
  /* Autosaved game (localStorage) — lets a refresh, tab discard, or an
     accidental close resume instead of losing the game. */
  const [savedGame, setSavedGame] = useState(() => {
    const s = loadSetting("blindSavedGame", null);
    return s && Array.isArray(s.moveList) && s.moveList.length > 0 ? s : null;
  });

  /* Mirrors for values read inside speech callbacks (which outlive any
     single render) — same ref-mirror pattern App.jsx uses throughout. */
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const handsFreeRef = useRef(handsFree); handsFreeRef.current = handsFree;
  const botThinkingRef = useRef(botThinking); botThinkingRef.current = botThinking;
  /* The mic stays shut until the next tap: after an error, or once the
     page has been in the background. */
  const restingRef = useRef(false);
  const silentRef = useRef(0);
  const optionsRef = useRef(false);
  const speechRoundRef = useRef(0);
  const rootRef = useRef(null);
  const moveListRef = useRef([]);
  /* { question, matches, choices: [{ label, match }] }   which move?
     { question, action }                                 yes or no
     { question, piece, capture }                         which square? */
  const pendingRef = useRef(null);
  const setPending = (p) => { pendingRef.current = p; setPendingState(p); };
  const lastMoveSpeechRef = useRef(null);   // for "repeat"
  const playerColorRef = useRef(playerColor); playerColorRef.current = playerColor;
  const levelIdxRef = useRef(levelIdx); levelIdxRef.current = levelIdx;
  const levelRef = useRef(BLIND_LEVELS[levelIdx]); levelRef.current = BLIND_LEVELS[levelIdx];
  const pendingSpeechRef = useRef(0);

  const speakerRef = useRef(null);
  if (!speakerRef.current) speakerRef.current = createSpeaker();
  const recRef = useRef(null);

  /* A new exchange starts when the player says or taps something. */
  const youSaid = (text) => setTalk({ you: text, coach: [] });
  const show = (text) => setTalk((t) => ({ ...t, coach: [...t.coach, text] }));

  const vibrate = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* unsupported */ } };

  /* Only used in Hands Free mode: the mic stays off while the bot talks
     (so it can't hear itself) and while it's thinking, and comes back
     the moment the speech queue drains. Push-to-talk (the default)
     never calls this — every listen there starts from a real tap. */
  const maybeListen = () => {
    if (!recRef.current?.supported || INSTALLED_IPHONE || !handsFreeRef.current || restingRef.current || optionsRef.current || document.hidden) return;
    if (phaseRef.current === "playing" && !botThinkingRef.current && pendingSpeechRef.current === 0) {
      startMic();
    }
  };
  const startMic = () => {
    if (recRef.current.active || recRef.current.blocked) return;
    setMic("starting");
    recRef.current.start();
  };

  /* Stops the coach mid-sentence. */
  const hush = () => {
    speechRoundRef.current++;
    pendingSpeechRef.current = 0;
    setSpeaking(false);
    speakerRef.current.cancel();
  };

  const announce = (text) => {
    show(text);
    recRef.current?.stop();
    pendingSpeechRef.current++;
    setSpeaking(true);
    const round = speechRoundRef.current;
    speakerRef.current.speak(text).then(() => {
      /* Cut off by a tap: its ending mustn't count against what the coach
         said next, or the mic would open while the coach is talking. */
      if (round !== speechRoundRef.current) return;
      pendingSpeechRef.current = Math.max(0, pendingSpeechRef.current - 1);
      if (pendingSpeechRef.current === 0) setSpeaking(false);
      maybeListen();
    });
  };

  useEffect(() => {
    recRef.current = createRecognizer({
      onResult: (_text, _confidence, guesses) => { silentRef.current = 0; hearRef.current(guesses); },
      onInterim: (text) => setHearing(text),
      isDone: (text) => {
        const p = pendingRef.current;
        if (!p) return isWholeMove(eng, text);
        return /^(yes|no)$/.test(normalize(text)) || (!!p.matches && narrow(p, [{ text }]).length === 1);
      },
      onStart: () => { setMic("on"); vibrate(15); },
      /* Slight delay before restarting: phones need a moment to let go of
         the microphone. */
      onEnd: () => { setMic("off"); setHearing(""); if (handsFreeRef.current) setTimeout(maybeListen, 400); },
      onError: (err) => {
        if (err === "no-speech") {
          if (handsFreeRef.current && ++silentRef.current < MAX_SILENT) return;
          restingRef.current = handsFreeRef.current;
          silentRef.current = 0;
          vibrate([15, 60, 15]);
          setTalk({ you: "", coach: ["I didn't hear anything. Tap the mic and try again."] });
          return;
        }
        restingRef.current = true;
        vibrate([15, 60, 15]);
        if (err === "service-not-allowed" && INSTALLED_IPHONE) {
          /* iPhone's home-screen app has no speech recognition at all. */
          announce("Voice input doesn't work in the installed app on iPhone. Open zlegend2700.com in Safari to use your voice, or type your moves below.");
        } else if (err === "not-allowed" || err === "service-not-allowed") {
          announce("I can't use the microphone: it's blocked for this site. Allow it in your browser settings, then tap the mic again.");
        } else if (err === "audio-capture") {
          announce("I can't find a microphone. Plug one in, or type your moves.");
        } else if (err === "network") {
          announce("Your browser couldn't reach its speech service. Check your connection, or type your moves.");
        } else {
          setTalk({ you: "", coach: ["The microphone didn't start. Tap it to try again."] });
        }
      },
    });
    /* Boot the Stockfish worker + WASM while the player is still on the
       setup screen, so the first bot reply is just the search time. */
    warmUpStockfish();
    /* Offer the ranked English voices; apply a previously chosen one. */
    loadVoices().then((vs) => {
      const ranked = rankEnglishVoices(vs);
      setVoices(ranked);
      const saved = loadSetting("blindVoice", "");
      const chosen = ranked.find(v => v.name === saved);
      if (chosen) speakerRef.current.setVoice(chosen);
    });
    return () => {
      /* Closed: a bot move still on its way must not speak, or turn the
         microphone back on, after the player has left. */
      phaseRef.current = "closed";
      recRef.current?.stop();
      speakerRef.current.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Backgrounding the tab/app (switching apps, screen lock, the phone's
     shortcut going to the background) is the other way the coach can be
     left "talking after you left" — not just closing the panel. Cut the
     mic and any in-flight speech the moment the page is hidden; nothing
     auto-restarts on return, since a stale recognition session resuming
     on its own is exactly the kind of surprise that makes voice features
     feel unreliable. */
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) { restingRef.current = true; hush(); recRef.current?.stop(); }
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onHidden);
    };
  }, []);

  const pickVoice = (name) => {
    setVoiceName(name);
    saveSetting("blindVoice", name);
    /* "" = auto: fall back to the top-ranked voice, not the browser default */
    const v = (name ? voices.find(x => x.name === name) : voices[0]) || null;
    speakerRef.current.setVoice(v);
    if (v) speakerRef.current.speak("This is how I'll sound.");
  };

  const persistGame = () => {
    saveSetting("blindSavedGame", {
      moveList: moveListRef.current,
      playerColor: playerColorRef.current,
      levelIdx: levelIdxRef.current,
      at: Date.now(),
    });
  };
  const clearSavedGame = () => {
    saveSetting("blindSavedGame", null);
    setSavedGame(null);
  };

  const checkGameOver = () => gameResult(eng);

  const finishGame = (over, spoken) => {
    setPhase("over"); phaseRef.current = "over";
    setPending(null);
    setResultText(`${over.text}: ${over.reason}`);
    clearSavedGame();
    recRef.current?.stop();
    announce(spoken);
    saveGame({
      difficultyLabel: `Blind ${levelRef.current.label}`,
      playerColor: playerColorRef.current,
      moveList: moveListRef.current,
      result: over,
      finalEval: eng.evalWhite(),
      style: null,
      engineVersion: ENGINE_VERSION,
    });
  };

  const describeGameOver = (over) => {
    if (over.reason === "Checkmate") {
      return over.winner === playerColorRef.current
        ? "Checkmate, you win! Well played."
        : "Checkmate: the bot wins. Good game.";
    }
    return `Draw by ${over.reason.toLowerCase()}. Good game.`;
  };

  const botTurn = () => {
    setBotThinking(true); botThinkingRef.current = true;
    recRef.current?.stop();
    stockfishBestMove(eng.fen(), levelRef.current.elo, 700).then(({ uci }) => {
      setBotThinking(false); botThinkingRef.current = false;
      if (phaseRef.current !== "playing") return;
      const m = uci && eng.moveFromUci(uci);
      if (!m) { announce("The bot has no move. Something went wrong. Say new game to restart."); return; }
      const san = eng.sanOf(m);
      eng.make(m);
      moveListRef.current = [...moveListRef.current, san];
      persistGame();
      const speech = `Opponent plays ${sanToSpeech(san)}.`;
      lastMoveSpeechRef.current = speech;
      const over = checkGameOver();
      if (over) { finishGame(over, `${speech} ${describeGameOver(over)}`); return; }
      announce(`${speech} Your move.`);
    }).catch(() => {
      setBotThinking(false); botThinkingRef.current = false;
      announce("I couldn't reach the engine. Try your move again.");
    });
  };

  const commitMove = (match) => {
    setPending(null);
    eng.make(match.move);
    moveListRef.current = [...moveListRef.current, match.san];
    persistGame();
    vibrate(15);
    const speech = `You played ${sanToSpeech(match.san)}.`;
    lastMoveSpeechRef.current = speech;
    const over = checkGameOver();
    if (over) { finishGame(over, `${speech} ${describeGameOver(over)}`); return; }
    announce(speech);
    botTurn();
  };

  const ask = (p) => { setPending(p); announce(p.question); };

  const askWhich = (matches) => {
    /* Two of the same piece: where each one stands is the shortest way to
       tell them apart. Anything else is named in full. */
    const samePiece = matches.length > 1 && matches.every((m) => m.piece === matches[0].piece && m.to64 === matches[0].to64);
    if (samePiece) {
      const name = PIECE_SPOKEN[matches[0].piece];
      ask({
        question: `Which ${name}: ${orList(matches.map((m) => sqName(m.from64)))}?`,
        matches, choices: matches.map((m) => ({ label: `${capital(name)} on ${sqName(m.from64)}`, match: m })),
      });
      return;
    }
    const names = matches.map((m) => sanToSpeech(m.san));
    ask({
      question: `Did you mean ${orList(names)}?`,
      matches, choices: matches.map((m, i) => ({ label: capital(names[i]), match: m })),
    });
  };

  const askPromotion = (matches) => ask({
    question: "Promote to queen, rook, bishop, or knight?",
    matches, choices: matches.map((m) => ({ label: capital(PIECE_SPOKEN[m.promo]), match: m })),
  });

  /* A step that ends the game waits for a yes: "resign" is an easy word to
     mishear, and an easy button to hit. */
  const askFirst = (question, action) => ask({ question, action });

  /** The moves left after an answer like "g1", "the second one" or
   *  "kingside". */
  const narrow = (p, guesses) => {
    for (const { text } of guesses) {
      const t = normalize(text);
      const nth = /\bfirst\b/.test(t) ? 0 : /\bsecond\b/.test(t) ? 1 : /\bthird\b/.test(t) ? 2 : -1;
      if (p.matches[nth]) return [p.matches[nth]];
      if (p.matches.every((m) => m.san.startsWith("O-O"))) {
        const long = /queen|long/.test(t), short = /king|short/.test(t);
        if (long !== short) return p.matches.filter((m) => m.san.startsWith("O-O-O") === long);
        continue;
      }
      const clar = parseClarification(text);
      const left = clar ? filterByClarification(p.matches, clar) : [];
      if (left.length && left.length < p.matches.length) return left;
      if (left.length === 1) return left;
    }
    return [];
  };

  const runCommand = (command) => {
    switch (command) {
      case "repeat":
        if (pendingRef.current) { announce(pendingRef.current.question); break; }
        announce(lastMoveSpeechRef.current || "Nothing to repeat yet."); break;
      case "board": announce(describeBoard(eng)); break;
      case "position": announce(describeSummary(eng)); break;
      case "turn": announce(describeTurn(eng)); break;
      case "captured": announce(describeCaptured(eng)); break;
      case "threats": announce(describeThreats(eng)); break;
      case "undo": {
        /* The buttons come here directly, past the spoken commands' check. */
        if (botThinkingRef.current) { announce("One moment, the bot is thinking."); break; }
        if (moveListRef.current.length < 2) { announce("There's nothing to take back yet."); break; }
        moveListRef.current = moveListRef.current.slice(0, -2);
        eng.reset();
        replayIntoEngine(eng, moveListRef.current);
        persistGame();
        setPending(null);
        announce("Took back your last move and the bot's reply. Your move.");
        break;
      }
      case "hint": {
        if (botThinkingRef.current) { announce("One moment, the bot is thinking."); break; }
        announce("Let me think.");
        stockfishBestMove(eng.fen(), HINT_ELO, 600).then(({ uci }) => {
          const m = uci && eng.moveFromUci(uci);
          announce(m ? `Consider ${sanToSpeech(eng.sanOf(m))}.` : "I don't have a suggestion right now.");
        }).catch(() => announce("I couldn't get a hint right now."));
        break;
      }
      case "help":
        announce(
          "Say a move, like knight to f3, takes e5, or castle kingside. " +
          "Ask what's on e5, where can my knight move, or how am I doing. " +
          "Say repeat, read the board, hint, or undo. " +
          "If I mix up letters, say bravo for b, delta for d, or echo for e."
        );
        break;
      case "standing": announce(describeStanding(eng, playerColorRef.current)); break;
      case "draw": {
        /* The bot accepts when it has nothing (or worse) and the game
           has actually been played out a bit — same spirit as a human
           opponent taking a draw in a level position. */
        const cpBot = eng.evalWhite() * -playerColorRef.current;
        if (eng.plyCount() >= 24 && cpBot <= 30) {
          finishGame({ text: "½–½", reason: "Draw agreed" }, "Draw accepted. Good game.");
        } else {
          announce(cpBot > 30
            ? "The bot declines. It likes its position."
            : "The bot declines. It wants to play on a little longer.");
        }
        break;
      }
      case "resign":
        askFirst("Resign this game?", () => {
          const winner = -playerColorRef.current;
          finishGame(
            { text: winner === 1 ? "1–0" : "0–1", reason: "Resignation", winner },
            "You resigned. Good game."
          );
        });
        break;
      case "new":
        if (moveListRef.current.length) askFirst("Drop this game and start a new one?", () => startGame(playerColorRef.current));
        else startGame(playerColorRef.current);
        break;
      case "yes": case "no": announce("There's nothing to confirm right now."); break;
      default: announce("I didn't catch that.");
    }
  };

  /* A button under the coach's question. */
  const choose = (choice) => {
    const p = pendingRef.current;
    if (!p) return;
    speakerRef.current.prime();
    hush();
    youSaid(choice.label);
    if (choice.no) { setPending(null); announce("Okay. Your move."); return; }
    if (p.action) { setPending(null); p.action(); return; }
    if (choice.match) commitMove(choice.match);
  };

  const handlePending = (guesses, typed) => {
    const p = pendingRef.current;
    const heard = hearUtterance(eng, guesses, { typed });
    /* Questions are welcome mid-clarification ("which knight?" — "wait,
       where can each knight move?") — answer, then re-ask, keeping the
       pending move alive. */
    if (heard.kind === "question") { announce(`${answerQuestion(eng, heard)} ${p.question}`); return; }
    if (heard.kind === "command") {
      if (heard.command === "no") { setPending(null); announce("Okay. Say your move again."); return; }
      if (heard.command === "yes") {
        if (p.action) { setPending(null); p.action(); return; }
        if (p.matches?.length === 1) { commitMove(p.matches[0]); return; }
        announce(p.question);
        return;
      }
      if (heard.command !== "repeat") setPending(null);
      runCommand(heard.command);
      return;
    }
    if (p.matches) {
      const left = narrow(p, guesses);
      if (left.length === 1) { commitMove(left[0]); return; }
      if (left.length > 1) { askWhich(left); return; }
    }
    /* "Knight to which square?" "f3" */
    if (p.piece && !(heard.kind === "move" && heard.spec?.piece && heard.matches.length)) {
      const name = PIECE_SPOKEN[p.piece];
      const joined = guesses.map((g) => ({ ...g, text: `${name} ${p.capture ? "takes " : ""}${g.text}` }));
      setPending(null);
      handleHeard(hearUtterance(eng, joined), typed);
      return;
    }
    /* A different move altogether. */
    if (heard.kind === "move" || heard.kind === "promotion" || p.action) { setPending(null); handleHeard(heard, typed); return; }
    announce(p.question);
  };

  const handleHeard = (heard, typed) => {
    if (heard.kind === "command") { runCommand(heard.command); return; }
    if (heard.kind === "question") { announce(answerQuestion(eng, heard)); return; }
    if (heard.kind === "unknown") {
      logBlindMiss(heard.text);
      const text = "I didn't get that. Say a move, like knight to f3, or say help.";
      /* An open mic also hears the room: don't talk back to that. */
      if (handsFreeRef.current && !typed) show(text);
      else announce(text);
      return;
    }
    if (eng.getSide() !== playerColorRef.current) { announce("Hold on, it's not your move yet."); return; }
    if (heard.kind === "stuck") { announce(`Your ${PIECE_SPOKEN[heard.piece]} can't move right now.`); return; }
    if (heard.kind === "where") {
      logBlindMiss(heard.text);
      const name = PIECE_SPOKEN[heard.piece];
      ask({ question: `${capital(name)} ${heard.capture ? "takes on" : "to"} which square?`, piece: heard.piece, capture: heard.capture });
      return;
    }
    if (heard.kind === "choose") { askWhich(heard.matches); return; }
    if (heard.kind === "promotion") { askPromotion(heard.matches); return; }
    const { matches, spec } = heard;
    if (matches.length === 0) {
      if (spec.castle) { announce("You can't castle right now."); return; }
      if (!spec.to) { announce("Say the square too, like knight to f3."); return; }
      announce(`You can't play ${spec.piece ? `${PIECE_SPOKEN[spec.piece]} ` : ""}${spec.capture ? "takes" : "to"} ${spec.to} right now.`);
      return;
    }
    if (matches.length === 1) commitMove(matches[0]);
    else askWhich(matches);
  };

  const hear = (guesses, typed = false) => {
    const text = guesses[0]?.text.trim();
    if (!text || phaseRef.current !== "playing") return;
    youSaid(text);
    if (botThinkingRef.current) { announce("One moment, the bot is thinking."); return; }
    if (pendingRef.current) handlePending(guesses, typed);
    else handleHeard(hearUtterance(eng, guesses, { typed }), typed);
  };
  const hearRef = useRef(hear);
  hearRef.current = hear;

  const startGame = (color) => {
    hush();
    speakerRef.current.prime();
    eng.reset();
    moveListRef.current = [];
    setPending(null);
    lastMoveSpeechRef.current = null;
    clearSavedGame();
    setTalk({ you: "", coach: [] });
    restingRef.current = false;
    setResultText(null);
    setPlayerColor(color); playerColorRef.current = color;
    setPhase("playing"); phaseRef.current = "playing";
    const intro = `New game against the ${levelRef.current.label} bot. You play ${color === 1 ? "White" : "Black"}.`;
    if (color === 1) announce(`${intro} Your move.`);
    else { announce(intro); botTurn(); }
  };

  const resumeGame = () => {
    hush();
    speakerRef.current.prime();
    const saved = loadSetting("blindSavedGame", null);
    if (!saved?.moveList?.length) { setSavedGame(null); return; }
    eng.reset();
    const { applied } = replayIntoEngine(eng, saved.moveList);
    if (applied.length !== saved.moveList.length) {
      /* saved moves don't replay (corrupt/older engine) — discard */
      eng.reset();
      clearSavedGame();
      return;
    }
    const idx = BLIND_LEVELS[saved.levelIdx] ? saved.levelIdx : 1;
    setLevelIdx(idx); levelIdxRef.current = idx; levelRef.current = BLIND_LEVELS[idx];
    setPlayerColor(saved.playerColor); playerColorRef.current = saved.playerColor;
    moveListRef.current = saved.moveList;
    setPending(null);
    setTalk({ you: "", coach: [] });
    restingRef.current = false;
    setResultText(null);
    setPhase("playing"); phaseRef.current = "playing";
    const lastSan = saved.moveList[saved.moveList.length - 1];
    const yourMove = eng.getSide() === saved.playerColor;
    const speech = `Last move was ${sanToSpeech(lastSan)}.`;
    lastMoveSpeechRef.current = speech;
    announce(`Resumed your game after ${fullMoves(saved.moveList.length)} ${fullMoves(saved.moveList.length) === 1 ? "move" : "moves"}. ${speech}${yourMove ? " Your move." : ""}`);
    if (!yourMove) botTurn();
  };

  /* Listening has to start in the tap itself: phones (iPhone Safari above
     all) refuse speech recognition started after a wait. start() asks for
     the microphone itself. The coach stops talking first so it can't hear
     itself. A tap while listening means "I'm done talking". */
  const onMicTap = () => {
    if (mic === "on") { recRef.current?.finish(); return; }
    if (phaseRef.current !== "playing" || botThinkingRef.current) return;
    hush();
    speakerRef.current.prime();
    restingRef.current = false;
    silentRef.current = 0;
    recRef.current?.resetBlock();
    startMic();
  };

  /* The space bar is the mic on a computer, unless it's typing a space or
     pressing the button that has focus. */
  const micTapRef = useRef(onMicTap);
  micTapRef.current = onMicTap;
  useEffect(() => {
    const onKey = (e) => {
      if (e.code !== "Space" || e.repeat || phaseRef.current !== "playing") return;
      if (e.target.closest?.("input, textarea, select, button, a, .promoOv") || document.querySelector(".promoOv")) return;
      if (!recRef.current?.supported) return;
      e.preventDefault();
      micTapRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleHandsFree = () => {
    const next = !handsFree;
    setHandsFree(next); handsFreeRef.current = next;
    saveSetting("blindHandsFree", next);
    if (next) { restingRef.current = false; silentRef.current = 0; maybeListen(); }
    else recRef.current?.stop();
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    if (!next) hush();
    speakerRef.current.setEnabled(next);
  };

  /* The mic is shut while Options is open: it would hear the voice samples. */
  const showOptions = (open) => {
    setOptionsOpen(open); optionsRef.current = open;
    if (open) recRef.current?.stop();
    else maybeListen();
  };

  const submitText = (e) => {
    e.preventDefault();
    const text = input;
    setInput("");
    speakerRef.current.prime();
    hear([{ text }], true);
  };

  /* A tap on Repeat, Hint and so on: a fresh answer on screen, and it cuts
     off whatever the coach was still saying. */
  const press = (command) => {
    speakerRef.current.prime();
    hush();
    youSaid("");
    runCommand(command);
  };

  const micSupported = !INSTALLED_IPHONE && typeof window !== "undefined" &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  /* Stops mic + speech immediately rather than waiting on the unmount
     cleanup effect's timing — the goal is that the coach can never be
     heard still talking after the panel is gone. */
  const handleClose = () => {
    recRef.current?.stop();
    hush();
    onClose();
  };

  const micLabel = botThinking ? "The bot is thinking…"
    : mic === "starting" ? "Opening the mic…"
    : mic === "on" ? (hearing ? `“${hearing}”` : "Listening…")
    : speaking ? "Tap to interrupt"
    : pending ? "Tap to answer"
    : "Tap to speak";
  const choices = !pending ? null
    : pending.action ? [{ label: "Yes" }, { label: "No", no: true }]
    : pending.choices ? [...pending.choices, { label: pending.choices.length === 1 ? "No" : "None of these", no: true }]
    : null;
  const optionsButton = <button type="button" className="blindOptionsBtn" onClick={() => showOptions(true)}>Options</button>;

  return (
    /* Part of the Blind Chess Trainer page (BlindTrainerPage.jsx), not a
       popup. While playing there are only three things: what was just said,
       the mic (with the text box under it), and the four commands used all
       the time. Everything set once lives in Options. */
    <div className="blindGame" ref={rootRef}>
      {phase === "setup" && (
        <div className="blindSetup">
          <p className="blindHint">
            Play a full game with no board. {micSupported ? "Say" : "Type"} your moves, like “knight to f3”.
          </p>
          {!micSupported && (
            <p className="blindHint">
              {INSTALLED_IPHONE
                ? "Voice doesn't work in the installed app on iPhone. Open zlegend2700.com in Safari to speak your moves."
                : "This browser can't listen. Chrome, Edge and Safari can."}
            </p>
          )}
          <label className="blindLabel">
            Opponent
            <select value={levelIdx} onChange={e => setLevelIdx(Number(e.target.value))}>
              {BLIND_LEVELS.map((l, i) => <option key={l.elo} value={i}>{l.label}</option>)}
            </select>
          </label>
          {savedGame && (
            <button className="btn gold" onClick={resumeGame}>
              Resume game ({fullMoves(savedGame.moveList.length)} {fullMoves(savedGame.moveList.length) === 1 ? "move" : "moves"} in)
            </button>
          )}
          <div className="ctrls">
            <button className={"btn " + (savedGame ? "ghost" : "gold")} onClick={() => startGame(1)}>Play as White</button>
            <button className="btn ghost" onClick={() => startGame(-1)}>Play as Black</button>
          </div>
          {optionsButton}
        </div>
      )}

      {phase !== "setup" && (
        <>
          <div className="blindTop">
            <span>{phase === "over" ? resultText : `Move ${(moveListRef.current.length >> 1) + 1} · You're ${playerColor === 1 ? "White" : "Black"}`}</span>
            {optionsButton}
          </div>
          <div className="blindTalk" aria-live="polite">
            {talk.you && <p className="blindYou">“{talk.you}”</p>}
            {talk.coach.map((line, i) => <p key={i}>{line}</p>)}
          </div>

          {phase === "playing" && (
            <>
              {choices && (
                <div className="blindChoices">
                  {choices.map((c) => <button key={c.label} type="button" className="btn ghost" onClick={() => choose(c)}>{c.label}</button>)}
                </div>
              )}
              {micSupported && (
                <button type="button" className={"btn gold blindMic" + (mic === "on" ? " on" : "")} onClick={onMicTap} disabled={botThinking || mic === "starting"}>
                  {micLabel}
                </button>
              )}
              <form className="blindInputRow" onSubmit={submitText}>
                <input
                  type="text" value={input} onChange={e => setInput(e.target.value)}
                  placeholder={micSupported ? "Or type a move" : "Type a move, like Nf3"} aria-label="Move or command"
                  autoCapitalize="off" autoCorrect="off" spellCheck={false}
                />
                <button className={"btn " + (micSupported ? "ghost" : "gold")} type="submit" disabled={!input.trim()}>Send</button>
              </form>
              {/* An open question has its own buttons. */}
              {!choices && (
                <div className="blindQuick">
                  <button type="button" className="btn ghost" onClick={() => press("repeat")}>Repeat</button>
                  <button type="button" className="btn ghost" onClick={() => press("board")}>Read board</button>
                  <button type="button" className="btn ghost" onClick={() => press("hint")}>Hint</button>
                  <button type="button" className="btn ghost" onClick={() => press("undo")}>Undo</button>
                </div>
              )}
            </>
          )}

          {phase === "over" && (
            <div className="ctrls">
              <button className="btn gold" onClick={() => startGame(playerColor)}>New game</button>
              <button className="btn ghost" onClick={() => setPhase("setup")}>Change settings</button>
              <button className="btn ghost" onClick={handleClose}>{closeLabel}</button>
            </div>
          )}
        </>
      )}

      {/* Drawn at the page's top level: inside this card, its blur would
          keep the popup from covering the whole screen. */}
      {optionsOpen && createPortal(
        <Modal open onClose={() => showOptions(false)} closeLabel="Close options" maxWidth={400} className="blindOptions">
          <h2>Options</h2>
          <div className="blindOption">
            <span>Coach speaks</span>
            <button type="button" role="switch" aria-checked={voiceOn} aria-label="Coach speaks" onClick={toggleVoice} className={"toggleSwitch" + (voiceOn ? " on" : "")}>
              <span className="toggleThumb" />
            </button>
          </div>
          {micSupported && (
            <div className="blindOption">
              <span>Open the mic on my turn</span>
              <button type="button" role="switch" aria-checked={handsFree} aria-label="Open the mic on my turn" onClick={toggleHandsFree} className={"toggleSwitch" + (handsFree ? " on" : "")}>
                <span className="toggleThumb" />
              </button>
            </div>
          )}
          {voices.length > 0 && (
            <label className="blindOption">
              <span>Voice</span>
              <select value={voiceName} onChange={e => pickVoice(e.target.value)}>
                <option value="">Best available</option>
                {voices.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}
              </select>
            </label>
          )}
          <div className="blindSay">
            <h3>What you can say</h3>
            <p>“Knight f3” · “takes e5” · “castle kingside”</p>
            <p>“What’s on e5?” · “Where can my knight move?” · “How am I doing?”</p>
            <p>Letters mixed up? Say “bravo” for b, “delta” for d, “echo” for e.</p>
            {micSupported && HAS_MOUSE && <p>The space bar works as the mic button.</p>}
          </div>
          {phase !== "setup" && moveListRef.current.length > 0 && (
            <div className="blindSay">
              <h3>Moves so far</h3>
              <p>{numbered(moveListRef.current)}</p>
            </div>
          )}
          {phase === "playing" && (
            <button type="button" className="btn ghost" onClick={() => { showOptions(false); press("resign"); }}>Resign</button>
          )}
        </Modal>,
        rootRef.current?.closest(".root") || document.body
      )}
    </div>
  );
}
