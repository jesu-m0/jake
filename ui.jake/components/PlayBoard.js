'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Chess } from 'chess.js';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CLASS_META, ERROR_CLASSES, LOUD_CLASSES, liveEval, moverWinPct } from '@/lib/format';
import { PIECE, explainTry, isCapture, joinFacts, lineOutcome, moveFacts, pickClass, playLine } from '@/lib/coach';
import { joinAnd, t, tmap, tp } from '@/lib/i18n';
import { boardAlerts, itFor, tally, toYou, whose } from '@/lib/playCoach';
import { sacrificeOf } from '@/lib/see';
import { weakMove } from '@/lib/weakBot';
import { botEvent, botLine, botMove, bookMove, eloText as botElo } from '@/lib/bots';
import { MascotAvatar } from './mascots';
import { Board, EvalBar } from './Board';
import { AidsPanel } from './AidsPanel';
import { useBoardAids } from '@/lib/aids';
import { CoachCard } from './CoachCard';
import { ClassIcon } from './ClassIcon';
import { Routine } from './Routine';
import { routine as routineFor } from '@/lib/routine';
import { Icon } from './Icon';
import { PlayerStrip, material } from './PlayerStrip';
import { Prose, San } from './San';
import { Confetti } from './PuzzleFx';

// Play a position out against the server's Stockfish (POST /play/move). Shared
// by /jugar (full games at a chosen level) and the endgame drills in /entrenar
// (fixed positions at full strength). The engine call happens after every user
// move; the board locks while the reply is in flight. A finished (or abandoned)
// game in /jugar goes straight to the full review: it's imported as a PGN.
//
// goal: 'win' (mate the engine) | 'draw' (hold it) | null (casual game).
// weak: { slip, temp } — a beginner bot (lib/weakBot.js) instead of `skill`.
// bot: one of lib/bots.js (Jugar) — instead of both: its own openings, tastes
//   and slips, its mascot on its strip (face by what happens: thinks, gloats,
//   sulks) and a speech bubble over the board when it has something to say.
//
// coach: chess.com's «Play Coach», done the Jake way (deterministic, no LLM):
//   - every move of yours is judged by the live engine and explained by the
//     review's coach (lib/coach.js explainTry), before the bot replies;
//   - a mistake or a blunder stops the game: take it back, or play on;
//   - on your turn it says what the bot's move does (moveFacts) and nudges
//     when something is at stake — a mate threat, a piece of yours that loses
//     the exchange, one of theirs you win (lib/playCoach.js, the # map's
//     counting) — and shows where only when asked;
//   - a two-step hint (the piece, then the move) and takebacks;
//   - «Antes de mover» (aids.routine, lib/routine.js): the questions to ask
//     every move, answered; with it on, the coach's alerts live there.
// Any game can be stepped back through (the arrows under the board, ← →): the
// board shows that position, aids included, without touching the game.
// The engine is asked about the position on your turn while you think, so the
// verdict on your move only waits for the position after it.
//
// Any game can be stepped back through (the arrows, ← →, tapping a move): the
// board shows that position without touching the game, and the moves you made
// carry the coach's badge, like in the review.
//
// split: the /jugar layout — player strips around the board, the moves as a
// ribbon under it on a phone (a numbered table beside it on a desktop), and on
// a phone the board sticks to the top with the arrows in a bar at the bottom,
// like the review. Without it (the endgame drills), one column as before.
//
// The opening trainer (/entrenar/aperturas) adds:
//   prefix       — SAN moves from startFen played on their own first (the
//                  lesson's opening); they can't be taken back;
//   stopAtPly    — the game ends there (reason 'opening'), the bot doesn't
//                  reply past it;
//   onProgress   — called with { moves, fen, end, marks, from } on every change;
//   aside        — a node on top of the side column (its goals);
//   under        — a node right under the board (phones: the board sticks to
//                  the top and would cover the side column);
//   extraSquares — square styles of its own, under the coach's.

const END_TEXT = tmap({
  opening: 'fin de la apertura',
  checkmate: 'jaque mate',
  stalemate: 'ahogado',
  repetition: 'repetición',
  insufficient: 'material insuficiente',
  draw: 'tablas',
});

// Verdicts that stop the game until you take the move back or play on.
const STOP = new Set(['mistake', 'blunder']);

const RED = 'rgba(235, 87, 87, 0.85)';
const GREEN = 'rgba(127, 184, 90, 0.85)';
const band = (rgb) => `inset 0 0 0 3.5px ${rgb}, inset 0 0 0 5px rgba(0, 0, 0, 0.35)`;
const arrow = (uci, color) => [uci.slice(0, 2), uci.slice(2, 4), color];

// «Ver las mejores»: the engine's top three on your turn, best first —
// { n, uci, san, cls, color, why }. `cls` is the review's class for each
// (lib/coach pickClass: Brillante, Gran jugada, Mejor, Excelente… by the win%
// drop against the best line) and its arrow takes the class's color.
// `why` follows the class, like the review's coach: a good move never "loses"
// anything (its line gets it back, or it's a gambit) and an error says what it
// gives up, not what it wins on the way.
const CLASS_ARROW = {
  brilliant: 'rgba(38, 194, 163, 0.9)',
  great: 'rgba(91, 155, 213, 0.9)',
  best: GREEN,
  excellent: 'rgba(152, 191, 94, 0.85)',
  good: 'rgba(143, 169, 139, 0.9)',
  forced: 'rgba(139, 143, 152, 0.9)',
  inaccuracy: 'rgba(242, 201, 76, 0.9)',
  mistake: 'rgba(242, 153, 74, 0.9)',
  blunder: 'rgba(235, 87, 87, 0.9)',
};
function topPicks(fen, lines, color, ply, prevCap) {
  const top = (lines || []).slice(0, 3);
  if (!top.length) return [];
  const best = moverWinPct(top[0], color);
  const gap = top[1] ? best - moverWinPct(top[1], color) : null;
  // Mate in the line: + you give it in n, − you get it, 0 none.
  const mateIn = (l) => (l.mate !== null && l.mate !== undefined && Math.abs(l.mate) >= 1
    ? ((color === 'w') === (l.mate > 0) ? 1 : -1) * Math.abs(l.mate) : 0);
  const outs = top.map((l) => lineOutcome(fen, l.pv, ply, prevCap));
  return top
    .map((l, i) => {
      const step = playLine(fen, [l.pv[0]])[0];
      const o = outs[i];
      const cls = pickClass({ fen, uci: l.pv[0], i, before: best, after: moverWinPct(l, color), gap, prevCap });
      if (!step || !o || !cls) return null;
      // Winning it already says it captures.
      const facts = o.material ? o.facts.filter((f) => !isCapture(f)) : o.facts;
      const m = mateIn(l);
      let why;
      if (m > 0) why = [step.mate ? t('es jaque mate') : t('lleva al mate en {n}', { n: m })];
      else if (m < 0) why = [t('deja que te den mate')];
      else if (i > 0 && mateIn(top[0]) > 0) why = [t('deja escapar el mate')];
      else if (cls === 'brilliant') {
        const sac = sacrificeOf(fen, l.pv[0]);
        why = [sac && sac.square !== step.to ? t('entrega {piece} de {sq} y funciona', { piece: PIECE[sac.type].el, sq: sac.square }) : t('entrega {piece} y funciona', { piece: PIECE[step.piece].el }), ...facts];
      }
      else if (!ERROR_CLASSES.has(cls)) why = [o.net > 0 && o.material, ...facts];
      else if (o.net < 0 && o.material) why = [o.material];
      else if (outs[0] && outs[0].net > o.net) why = [t('deja escapar lo que gana la 1')];
      else why = facts;
      return { n: i + 1, uci: l.pv[0], san: step.san, cls, color: CLASS_ARROW[cls] || GREEN, why: why.filter(Boolean).slice(0, 2).map(toYou) };
    })
    .filter(Boolean);
}

// The picks' numbers on the board, on the square each one goes to (two going
// to the same square share it: «1·2»), in its class's color.
function pickSquares(picks) {
  const out = {};
  for (const x of picks) {
    const sq = x.uci.slice(2, 4);
    if (out[sq]) out[sq].label += `·${x.n}`;
    else out[sq] = { label: String(x.n), color: `var(--class-${x.cls})` };
  }
  return out;
}

function pgnDate() {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

// 1-based ply of the first move played from `fen`.
function firstPly(fen) {
  const [, turn, , , , full] = fen.split(' ');
  return (Math.max(1, +full || 1) - 1) * 2 + (turn === 'b' ? 2 : 1);
}

// One move on top of `fen`, with what the coach needs to know about it.
function applyUci(fen, uci) {
  const c = new Chess(fen);
  const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  return { chess: c, entry: { san: mv.san, uci: mv.lan, color: mv.color, to: mv.to, captured: mv.captured || null, fenBefore: fen } };
}

// How the game ended after the last move on `c`, or null. Same shape as the
// api's endState (repetition needs history, so a FEN-only board never sees it).
function endOf(c) {
  if (c.isCheckmate()) return { reason: 'checkmate', winner: c.turn() === 'w' ? 'b' : 'w' };
  if (c.isStalemate()) return { reason: 'stalemate', winner: null };
  if (c.isThreefoldRepetition()) return { reason: 'repetition', winner: null };
  if (c.isInsufficientMaterial()) return { reason: 'insufficient', winner: null };
  if (c.isDraw()) return { reason: 'draw', winner: null };
  return null;
}

// The live engine on one position, deduped: the request is made once per FEN
// and the answer kept ({ ev, pv, lines }), so the prefetch on your turn is what
// the verdict on your move reads. Your positions ask for the top three lines
// (the «Ver las mejores» hint), with a bit more time so the three still get
// depth; the ones after your move only need the best.
function useEvals(userColor) {
  const [done, setDone] = useState({});
  const pending = useRef(new Map());
  const evalOf = useCallback((fen) => {
    let p = pending.current.get(fen);
    if (!p) {
      const mine = fen.split(' ')[1] === userColor;
      const body = { fen, multipv: mine ? 3 : 1, movetimeMs: mine ? 1200 : 900 };
      p = api('/analysis/position', { method: 'POST', body }).then((r) => {
        const res = { ev: liveEval(r), pv: r.lines?.[0]?.pv || [], lines: (r.lines || []).filter((l) => l.pv?.length) };
        setDone((d) => ({ ...d, [fen]: res }));
        return res;
      });
      p.catch(() => pending.current.delete(fen));
      pending.current.set(fen, p);
    }
    return p;
  }, [userColor]);
  return [done, evalOf];
}

export function PlayBoard({ startFen, userColor = 'w', skill = 8, weak = null, bot = null, levelLabel = null, levelElo = null, goal = null, header = null, footer = null, reviewable = false, coach = false, split = false, active = true, onNew = null, prefix = null, stopAtPly = null, onProgress = null, aside = null, under = null, extraSquares = null }) {
  const router = useRouter();
  const { profile, user } = useAuth();
  const [fen, setFen] = useState(startFen);
  const [moves, setMoves] = useState([]); // [{ san, uci, color, to, captured, fenBefore }]
  // The same list, readable right away (the bot's book needs the moves so far
  // inside askEngine, before the state update has landed).
  const movesRef = useRef([]);
  const commitMoves = useCallback((next) => { movesRef.current = next; setMoves(next); }, []);
  const [end, setEnd] = useState(null); // { reason, winner } | null
  const [overSeen, setOverSeen] = useState(false); // «Ver el tablero» closed the end card
  useEffect(() => { if (!end) setOverSeen(false); }, [end]);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const seq = useRef(0); // discards engine replies from a stale game after restart / takeback

  // coach state
  const [evals, evalOf] = useEvals(userColor);
  const [judging, setJudging] = useState(false);
  const [verdict, setVerdict] = useState(null); // { card, at, paused, better, reply }
  const [reveal, setReveal] = useState(false); // «Ver dónde»: rings and arrows for the alerts
  const [hint, setHint] = useState(0); // 0 · 1 = the piece · 2 = the move
  const [control, setControl] = useState(false); // the # aids
  const savedAids = useBoardAids();
  // No «en peligro» rings here: the coach has its own alerts, hidden until «Ver dónde».
  const aids = useMemo(() => ({ ...savedAids, danger: false }), [savedAids]);
  const [view, setView] = useState(null); // looking back: how many moves in (null = the game now)
  const [marks, setMarks] = useState({}); // the coach's verdict per move index: { [i]: cls }
  const lastEv = useRef(null); // the bar keeps the last answer while the next one comes
  const [routineMarks, setRoutineMarks] = useState(null);

  // The bot's face and bubble (bot only).
  const [say, setSay] = useState(null); // { text, n }
  const [botMood, setBotMood] = useState('idle');
  const [endLine, setEndLine] = useState(null); // what it says when it's over
  const sayTimer = useRef(null);
  const moodTimer = useRef(null);
  const lastBook = useRef(false); // the bot's last move came from its book
  const speak = useCallback((event, mood = null) => {
    if (!bot) return;
    if (mood) {
      setBotMood(mood);
      clearTimeout(moodTimer.current);
      moodTimer.current = setTimeout(() => setBotMood('idle'), 2600);
    }
    const text = botLine(bot, event);
    if (!text) return;
    setSay({ text, n: Date.now() });
    clearTimeout(sayTimer.current);
    sayTimer.current = setTimeout(() => setSay(null), 3800);
  }, [bot]);
  useEffect(() => () => { clearTimeout(sayTimer.current); clearTimeout(moodTimer.current); }, []);

  const engineColor = userColor === 'w' ? 'b' : 'w';
  const ply0 = useMemo(() => firstPly(startFen), [startFen]);
  const prefixKey = prefix ? prefix.join(' ') : '';
  const opening = useMemo(() => {
    let f = startFen;
    const entries = [];
    for (const san of prefixKey ? prefixKey.split(' ') : []) {
      const c = new Chess(f);
      const mv = c.move(san);
      const { chess: next, entry } = applyUci(f, mv.lan);
      entries.push(entry);
      f = next.fen();
    }
    return { fen: f, entries };
  }, [startFen, prefixKey]);
  const from = opening.entries.length; // the first move that's yours to play (or take back)
  // Whether the bot answers a position with `count` moves played.
  const botMay = (count) => !stopAtPly || count < stopAtPly;
  const turn = fen.split(' ')[1];
  const yourTurn = !end && !thinking && !judging && turn === userColor;
  const paused = !!verdict?.paused;

  useEffect(() => {
    setReveal(false);
    setHint(0);
  }, [fen]);

  // Ask the engine about your position while you think.
  useEffect(() => {
    if (coach && !end && turn === userColor) evalOf(fen).catch(() => {});
  }, [coach, end, fen, turn, userColor, evalOf]);

  // The bot's book only knows lines from the usual starting position.
  const fromStart = useMemo(() => startFen.split(' ').slice(0, 4).join(' ') === new Chess().fen().split(' ').slice(0, 4).join(' '), [startFen]);

  const askEngine = useCallback(async (fromFen, mySeq) => {
    setThinking(true);
    setError(null);
    // Plays `uci` on top of `fromFen` (a move the client picked).
    const play = (uci) => {
      const { chess: c, entry } = applyUci(fromFen, uci);
      setFen(c.fen());
      commitMoves([...movesRef.current, entry]);
      const over = endOf(c);
      if (over) setEnd(over);
    };
    try {
      if (bot && bot.skill == null) {
        // A bot of lib/bots.js: its book first (with a human pause: an
        // instant reply feels like a machine — except Blitz's, which is the
        // point), then the engine's top lines picked from by its tastes.
        const book = fromStart ? bookMove(bot, movesRef.current.map((m) => m.san), fromFen.split(' ')[1]) : null;
        if (book) {
          await new Promise((ok) => setTimeout(ok, bot.fast ? 90 : 380 + Math.random() * 520));
          if (seq.current !== mySeq) return;
          lastBook.current = true;
          play(book);
          return;
        }
        const r = await api('/analysis/position', { method: 'POST', body: { fen: fromFen, multipv: 5, movetimeMs: bot.ms || 300 } });
        if (seq.current !== mySeq) return;
        if (r.end) {
          setEnd({ reason: r.end.reason, winner: r.end.winner });
          return;
        }
        const uci = botMove(bot, fromFen, r.lines, Math.random, { prev: movesRef.current[movesRef.current.length - 1]?.uci });
        lastBook.current = false;
        if (uci) play(uci);
        return;
      }
      if (weak) {
        // The beginner bots: the engine's top lines, picked from like a person
        // at that level would (lib/weakBot.js), played here.
        const r = await api('/analysis/position', { method: 'POST', body: { fen: fromFen, multipv: 5, movetimeMs: 300 } });
        if (seq.current !== mySeq) return;
        const uci = r.end ? null : weakMove(fromFen, r.lines, weak);
        if (uci) play(uci);
        else if (r.end) setEnd({ reason: r.end.reason, winner: r.end.winner });
        return;
      }
      const r = await api('/play/move', { method: 'POST', body: { fen: fromFen, skill: bot ? bot.skill : skill, ...(bot?.ms ? { movetimeMs: bot.ms } : {}) } });
      if (seq.current !== mySeq) return; // game was restarted meanwhile
      if (r.move) {
        const { entry } = applyUci(fromFen, r.move.uci);
        setFen(r.fenAfter);
        commitMoves([...movesRef.current, entry]);
      }
      if (r.end) setEnd(r.end);
    } catch (e) {
      if (seq.current === mySeq) setError(e.message);
    } finally {
      if (seq.current === mySeq) setThinking(false);
    }
  }, [skill, weak, bot, fromStart, commitMoves]);

  const reset = useCallback(() => {
    seq.current += 1;
    setView(null);
    setMarks({});
    setFen(opening.fen);
    commitMoves(opening.entries);
    setEnd(null);
    setSay(null);
    setEndLine(null);
    setBotMood('idle');
    setError(null);
    setThinking(false);
    setJudging(false);
    setVerdict(null);
    const c = new Chess(opening.fen);
    if (c.turn() === engineColor && !c.isGameOver()) askEngine(opening.fen, seq.current);
    if (bot) {
      const mySeq = seq.current;
      setTimeout(() => { if (seq.current === mySeq) speak('hello', 'happy'); }, 450);
    }
  }, [opening, engineColor, askEngine, bot, speak, commitMoves]);

  useEffect(() => { reset(); }, [reset]);

  // Coach switched off mid-game: drop its verdict, and don't leave the game
  // stopped on a mistake with no one to say «Seguir así».
  useEffect(() => {
    if (coach || !verdict) return;
    setVerdict(null);
    if (verdict.paused) askEngine(fen, seq.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coach]);

  // The coach's look at your move: engine before and after, explained. Stops
  // the game on a mistake; otherwise the bot replies straight away.
  async function judge(entry, fenAfter, prev, ply, mySeq, count) {
    setJudging(true);
    try {
      const [pre, post] = await Promise.all([evalOf(entry.fenBefore), evalOf(fenAfter)]);
      if (seq.current !== mySeq) return;
      // One of the engine's top three: judged by its own line and given the
      // class «Ver las mejores» shows, so the verdict never contradicts the hint.
      const line = pre.lines?.find((l, i) => i > 0 && l.pv[0] === entry.uci);
      const prevCap = prev && prev.captured ? { to: prev.to, captured: prev.captured } : null;
      const pick = topPicks(entry.fenBefore, pre.lines, userColor, ply, prevCap).find((x) => x.uci === entry.uci);
      const card = explainTry({
        fenBefore: entry.fenBefore,
        uci: entry.uci,
        evalBefore: pre.ev,
        bestPv: pre.pv,
        evalAfter: line ? { cp: line.cp, mate: line.mate } : post.ev,
        replyPv: line ? line.pv.slice(1) : post.pv,
        ply,
        prevMove: prev ? { san: prev.san, to: prev.to, captured: prev.captured } : null,
        you: true,
        cls: pick?.cls,
      });
      const stop = !!card && STOP.has(card.cls);
      if (card) setMarks((m) => ({ ...m, [ply - ply0]: card.cls }));
      setVerdict(card ? { card, at: ply, paused: stop, better: card.cls === 'inaccuracy', reply: stop ? (line ? line.pv[1] : post.pv?.[0]) || null : null } : null);
      if (!stop && botMay(count)) askEngine(fenAfter, mySeq);
    } catch {
      // no engine for the coach: the game goes on without a verdict
      if (seq.current === mySeq && botMay(count)) askEngine(fenAfter, mySeq);
    } finally {
      if (seq.current === mySeq) setJudging(false);
    }
  }

  function onMove(uci) {
    if (end || thinking || judging || paused) return false;
    if (turn !== userColor) return false;
    let res;
    try {
      res = applyUci(fen, uci);
    } catch {
      return false;
    }
    const { chess: c, entry } = res;
    const nextFen = c.fen();
    const prev = moves[moves.length - 1] || null;
    const ply = ply0 + moves.length;
    setFen(nextFen);
    commitMoves([...movesRef.current, entry]);
    const over = endOf(c);
    if (over) {
      setVerdict(null);
      setEnd(over);
      return true;
    }
    if (coach) {
      setVerdict(null);
      judge(entry, nextFen, prev, ply, seq.current, moves.length + 1);
    }
    else if (botMay(moves.length + 1)) askEngine(nextFen, seq.current);
    return true;
  }

  // Take back your last move (and the bot's reply to it, if it came).
  const lastYours = useMemo(() => {
    for (let i = moves.length - 1; i >= from; i--) if (moves[i].color === userColor) return i;
    return -1;
  }, [moves, userColor, from]);
  function takeBack() {
    if (lastYours < 0) return;
    seq.current += 1;
    setView(null);
    setMarks((m) => Object.fromEntries(Object.entries(m).filter(([i]) => +i < lastYours)));
    setFen(moves[lastYours].fenBefore);
    commitMoves(movesRef.current.slice(0, lastYours));
    setEnd(null);
    setError(null);
    setThinking(false);
    setJudging(false);
    setVerdict(null);
  }

  function playOn() {
    setVerdict((v) => (v ? { ...v, paused: false, better: true, reply: null } : v));
    if (botMay(moves.length)) askEngine(fen, seq.current);
  }

  // The opening trainer's stop: once the last move is in and judged.
  useEffect(() => {
    if (stopAtPly && !end && !thinking && !judging && !paused && moves.length >= stopAtPly) setEnd({ reason: 'opening', winner: null });
  }, [stopAtPly, end, thinking, judging, paused, moves.length]);

  // What the bot says about the last move: its own (a capture, a check, its
  // signature move) or yours (losing a piece makes it sulk). Only when the
  // game moves forward, not on takebacks or looking back.
  const seenLen = useRef(0);
  useEffect(() => {
    const n = moves.length;
    const grew = n > seenLen.current;
    seenLen.current = n;
    if (!bot || !grew || end || n <= from) return;
    const last = moves[n - 1];
    if (last.color === engineColor) {
      const m = new Chess(last.fenBefore).move({ from: last.uci.slice(0, 2), to: last.uci.slice(2, 4), promotion: last.uci[4] || 'q' });
      const ev = botEvent(bot, last.fenBefore, m, { book: lastBook.current, prev: moves[n - 2]?.uci });
      if (ev) speak(ev, 'happy');
    } else if (last.captured && last.captured !== 'p') {
      speak('lost', 'sad');
    }
  }, [moves.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // And at the end, its last word (shown on the end card, not in a bubble).
  useEffect(() => {
    if (!bot || !end || end.reason === 'opening') return;
    const ev = end.winner === engineColor ? 'win' : end.winner === null ? 'draw' : 'lose';
    clearTimeout(sayTimer.current);
    clearTimeout(moodTimer.current);
    setSay(null);
    setEndLine(botLine(bot, ev));
    setBotMood(ev === 'win' ? 'happy' : ev === 'lose' ? 'sad' : 'idle');
  }, [end]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onProgress?.({ moves, fen, end, marks, from });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, fen, end, marks, from]);

  // The game so far as a PGN -> POST /games/import -> the review.
  async function review() {
    setReviewing(true);
    try {
      const c = new Chess(startFen);
      for (const m of moves) c.move(m.san);
      const me = profile?.username || user?.username || t('Tú');
      const rival = bot ? bot.name : `Stockfish${levelLabel ? ` · ${levelLabel}` : ''}`;
      const result = end ? (end.winner === 'w' ? '1-0' : end.winner === 'b' ? '0-1' : '1/2-1/2') : '*';
      c.setHeader('Event', `Jake vs ${bot ? bot.name : 'Stockfish'}`);
      c.setHeader('Site', 'Jake');
      c.setHeader('Date', pgnDate());
      // The clock time too: without it the server can only guess when that
      // day it was played (core/importPgn.js endTimeOf).
      const utc = new Date().toISOString();
      c.setHeader('UTCDate', utc.slice(0, 10).replace(/-/g, '.'));
      c.setHeader('UTCTime', utc.slice(11, 19));
      c.setHeader('White', userColor === 'w' ? me : rival);
      c.setHeader('Black', userColor === 'w' ? rival : me);
      c.setHeader('Result', result);
      if (end) c.setHeader('Termination', end.reason === 'checkmate' ? `${end.winner === userColor ? me : rival} won by checkmate` : `Game drawn by ${end.reason}`);
      const r = await api('/games/import', {
        method: 'POST',
        body: { pgn: c.pgn(), color: userColor === 'w' ? 'white' : 'black', source: 'jaque' },
      });
      router.push(`/game/${r.id}`);
    } catch (e) {
      setError(e.message);
      setReviewing(false);
    }
  }

  // ── the coach's view of your turn ─────────────────────────────────────────
  const last = moves[moves.length - 1];
  const pre = coach ? evals[fen] : null; // the engine on the position you're to move in
  const bestUci = pre?.pv?.[0] || null;
  // «Ver las mejores»: the engine's top three on your turn, each with how it
  // compares with the best one and why (lineWhy on its line).
  const prevCap = last && last.color === engineColor && last.captured ? { to: last.to, captured: last.captured } : null;
  const picks = useMemo(
    () => (coach && pre ? topPicks(fen, pre.lines, userColor, ply0 + moves.length, prevCap) : []),
    [coach, pre, fen, userColor, ply0, moves.length, prevCap?.to, prevCap?.captured], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // What the bot's last move does.
  const botNote = useMemo(() => {
    if (!coach || !last || last.color !== engineColor) return null;
    const before = moves[moves.length - 2];
    const prevCap = before?.captured ? { to: before.to, captured: before.captured } : null;
    const facts = moveFacts(last.fenBefore, last.uci, ply0 + moves.length - 1, prevCap);
    return { san: last.san, facts };
  }, [coach, last, moves, engineColor, ply0]);

  const alerts = useMemo(() => {
    if (!coach || end || turn !== userColor || paused) return null;
    const a = boardAlerts(fen, userColor);
    // A chance only counts when the engine's best move starts that exchange.
    const chances = bestUci ? a.chances.filter((x) => x.square === bestUci.slice(2, 4)) : [];
    // The mate threat already says what's wrong with that square.
    const danger = a.mate ? a.danger.filter((x) => x.square !== a.mate.to) : a.danger;
    return { ...a, chances, danger };
  }, [coach, end, turn, userColor, paused, fen, bestUci]);
  const anyAlert = !!alerts && (alerts.mate || alerts.danger.length || alerts.chances.length);

  // Board decorations: the punishing reply after a stopped mistake, the
  // alerts once revealed, the hint.
  const arrows = [];
  const squareStyles = { ...(extraSquares || {}) };
  if (coach) {
    if (paused && verdict.reply) arrows.push(arrow(verdict.reply, RED));
    if (reveal && alerts) {
      if (alerts.mate) arrows.push([alerts.mate.from, alerts.mate.to, RED]);
      for (const x of alerts.danger) squareStyles[x.square] = { boxShadow: band('rgba(235, 87, 87, 1)') };
      for (const x of alerts.chances) squareStyles[x.square] = { boxShadow: band('rgba(127, 184, 90, 1)') };
    }
    if (hint === 1 && bestUci) squareStyles[bestUci.slice(0, 2)] = { boxShadow: band('rgba(242, 201, 76, 1)') };
    // The worst first, so the best one's arrow is drawn on top.
    if (hint >= 2) for (const x of [...picks].reverse()) arrows.push(arrow(x.uci, x.color));
  }
  const pickMarks = useMemo(() => (coach && hint >= 2 && picks.length > 1 ? pickSquares(picks) : null), [coach, hint, picks]);

  let verdictText = null;
  let tone = 'var(--text-primary)';
  if (end) {
    const userWon = end.winner === userColor;
    const isDraw = end.winner === null;
    const why = END_TEXT[end.reason];
    if (goal === 'win') verdictText = userWon ? t('¡Conseguido!') : isDraw ? t('Tablas ({why}): el objetivo era ganar.', { why }) : t('El motor te ha dado mate.');
    else if (goal === 'draw') verdictText = isDraw ? t('¡Tablas conseguidas! ({why})', { why }) : userWon ? t('¡Hasta lo has ganado!') : t('El motor ha convertido la ventaja.');
    else if (end.reason === 'opening') verdictText = t('Fin de la apertura');
    else verdictText = userWon ? t('Has ganado por jaque mate') : isDraw ? t('Tablas: {why}', { why }) : bot ? t('{name} gana por jaque mate', { name: bot.name }) : t('El motor gana por jaque mate');
    tone = (goal === 'draw' ? isDraw || userWon : userWon) ? 'var(--win)' : isDraw ? 'var(--text-secondary)' : 'var(--loss)';
    if (end.reason === 'opening') tone = 'var(--text-primary)';
  }
  const canReview = reviewable && moves.length >= 4;
  const status = end
    ? verdictText
    : judging
      ? t('El entrenador mira tu jugada…')
      : paused
        ? t('Partida en pausa')
        : thinking
          ? bot ? t('{name} piensa…', { name: bot.name }) : t('El motor piensa…')
          : userColor === 'w' ? t('Te toca (blancas)') : t('Te toca (negras)');

  // The eval bar, an aid of the # panel here: the coach already asks the engine
  // about every position (yours while you think, the one after your move to
  // judge it), so the bar costs no extra request. During the game only with the
  // # open (it gives a lot away); once it's over, always — going back through
  // it is the post-mortem, and that's what the bar is for.
  const showBar = coach && aids.eval && (control || (!!end && end.reason !== 'opening'));

  // ── looking back through the game ────────────────────────────────────────
  // `at` = how many moves the board shows; moves[k].fenBefore is the board
  // after k moves.
  const looking = view !== null && view < moves.length;
  const at = looking ? view : moves.length;
  const go = (k) => setView(k >= moves.length ? null : Math.max(0, k));
  const shownFen = looking ? moves[view].fenBefore : fen;
  const shownLast = at > 0 ? moves[at - 1] : null;
  const shownMark = shownLast && shownLast.color === userColor ? marks[at - 1] : null;
  if (evals[shownFen]) lastEv.current = evals[shownFen].ev;
  // At the end the bar says it outright (the last answer may be «M1» from the
  // move before): full for the winner, # on it; level for a draw.
  const barEv = !looking && end && end.reason === 'checkmate' ? { cp: null, mate: end.winner === 'w' ? 0.5 : -0.5 }
    : !looking && end && end.winner === null && end.reason !== 'opening' ? { cp: 0, mate: null }
      : lastEv.current;
  // The end card over the board, at the end and only there (going back hides it).
  const over = !!end && end.reason !== 'opening' && !looking;
  useEffect(() => {
    if (!active) return undefined;
    function onKey(e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); }
      if (e.key === 'Home') go(0);
      if (e.key === 'End') go(moves.length);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // every render: `at` and the move count change with each move

  // «Antes de mover»: on your turn, in the game now.
  const showRoutine = coach && savedAids.routine && yourTurn && !paused && !looking;
  const routineItems = useMemo(
    () => (showRoutine ? routineFor(fen, userColor, last && last.color !== userColor ? { uci: last.uci, san: last.san } : null, { whatif: control && aids.whatif }) : null),
    [showRoutine, fen, userColor, last, control, aids.whatif]
  );
  if (showRoutine && routineMarks) {
    for (const [sq, m] of Object.entries(routineMarks)) {
      squareStyles[sq] = { boxShadow: band(m === 'bad' ? 'rgba(235, 87, 87, 1)' : 'rgba(127, 184, 90, 1)') };
    }
  }
  const routinePanel = routineItems && (
    <Routine items={routineItems} ask={savedAids.routineUi !== 'tell'} onMarks={setRoutineMarks} posKey={fen} />
  );

  const orientation = userColor === 'w' ? 'white' : 'black';
  // The bar's slot is always there, so turning it on doesn't remount the board.
  const board = (
    <div style={{ display: 'flex', gap: 8 }}>
      {showBar && <EvalBar ev={barEv} orientation={orientation} enter />}
      <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
        <Board
          result={over ? end : undefined}
          fen={shownFen}
          orientation={orientation}
          movable={yourTurn && !paused && !looking ? userColor : null}
          onMove={onMove}
          lastMove={shownLast ? { from: shownLast.uci.slice(0, 2), to: shownLast.uci.slice(2, 4) } : null}
          badge={shownMark ? { square: shownLast.to, cls: shownMark, key: `p${at}` } : null}
          arrows={looking ? [] : arrows}
          squareStyles={looking ? {} : squareStyles}
          picks={looking ? null : pickMarks}
          aids={control ? aids : null}
        />
        {over && !overSeen && (
          <GameOver
            end={end}
            userColor={userColor}
            goal={goal}
            verdictText={verdictText}
            botName={bot ? null : levelLabel}
            bot={bot}
            botMood={botMood}
            endLine={endLine}
            onReview={canReview ? review : null}
            reviewing={reviewing}
            onNew={onNew}
            onAgain={reset}
            onClose={() => setOverSeen(true)}
          />
        )}
      </div>
    </div>
  );

  const nav = (
    <div className={`controls${split ? ' sticky' : ''}`}>
      <button className="btn btn-icon nav-btn" onClick={() => go(0)} disabled={at === 0} title={t('Inicio')}>
        <Icon name="first" size={18} />
      </button>
      <button className="btn btn-icon nav-btn" onClick={() => go(at - 1)} disabled={at === 0} title={t('Anterior (←)')}>
        <Icon name="chevron-left" size={20} />
      </button>
      <button className="btn btn-icon nav-btn" onClick={() => go(at + 1)} disabled={!looking} title={t('Siguiente (→)')}>
        <Icon name="chevron-right" size={20} />
      </button>
      <button className="btn btn-icon nav-btn" onClick={() => go(moves.length)} disabled={!looking} title={t('La partida ahora')}>
        <Icon name="last" size={18} />
      </button>
      {split && coach && (
        <>
          <span style={{ flex: 1 }} />
          <button className="btn btn-icon nav-btn" onClick={takeBack} disabled={lastYours < 0 || thinking || judging} title={t('Deshacer tu última jugada')}>
            <Icon name="undo" size={18} />
          </button>
          <button
            className="btn btn-icon nav-btn"
            onClick={() => setControl((v) => !v)}
            aria-pressed={control}
            title={t('Ayudas en el tablero: quién llega a cada casilla y colores')}
            style={control ? { background: 'var(--text-primary)', color: 'var(--bg)', borderColor: 'var(--text-primary)' } : undefined}
          >
            <Icon name="hash" size={17} />
          </button>
        </>
      )}
    </div>
  );

  // Once the game is over the status line says how; the coach only stays if it
  // has something to say about the last move.
  const coachPanel = coach && !(end && !verdict) && (
    <CoachPanel
      verdict={verdict}
      judging={judging}
      botNote={botNote}
      alerts={alerts}
      anyAlert={anyAlert}
      reveal={reveal}
      onReveal={() => setReveal(true)}
      hint={hint}
      bestUci={bestUci}
      picks={picks}
      fen={fen}
      ply={ply0 + moves.length}
      onHint={() => setHint((h) => Math.min(2, h + 1))}
      yourTurn={yourTurn && !paused}
      started={lastYours >= 0}
      end={end}
      onTakeBack={takeBack}
      onPlayOn={playOn}
      routine={!!routineItems}
      rival={bot?.name}
    />
  );

  const errorRow = error && (
    <div style={{ color: 'var(--class-mistake)', fontSize: 13 }}>
      {error}{' '}
      <button className="btn btn-ghost btn-sm" onClick={() => askEngine(fen, seq.current)}>{t('Reintentar')}</button>
    </div>
  );
  const reviewBtn = canReview && (
    <button className={`btn btn-sm ${end ? 'btn-primary' : ''}`} onClick={review} disabled={reviewing} title={t('Revisar esta partida con el entrenador')}>
      <Icon name="sparkle" /> {reviewing ? t('Abriendo…') : t('Revisar partida')}
    </button>
  );
  const aidsPanel = control && <AidsPanel aids={savedAids} orientation={orientation} userColor={userColor} danger={false} showEval routine={coach} />;

  if (split) {
    const mat = material(shownFen, startFen);
    const me = profile?.username || user?.username || t('Tú');
    const strip = (color) => ({
      color: color === 'w' ? 'white' : 'black',
      took: mat.took[color],
      adv: color === 'w' ? mat.diff : -mat.diff,
    });
    const botStrip = {
      ...strip(engineColor),
      name: bot ? bot.name : levelLabel || 'Bot',
      rating: bot ? botElo(bot) : levelElo,
      note: thinking && !end ? <><span className="spinner" style={{ width: 12, height: 12 }} /> {t('piensa…')}</> : null,
      avatar: bot ? <MascotAvatar id={bot.mascot} mood={thinking && !end ? 'think' : botMood} size={38} /> : null,
    };
    return (
      <div className="play">
        <div className="play-board">
          <div className="bot-row">
            <PlayerStrip {...botStrip} />
            {/* What the bot says, over the top of the board for a few seconds. */}
            {say && !looking && (
              <div className="bot-say" key={say.n} role="status">
                <Prose text={say.text} />
              </div>
            )}
          </div>
          {board}
          {looking ? (
            <div className="player-strip looking-back">
              <Icon name="history" size={14} />
              <span className="name">{at === 0 ? t('Viendo el inicio') : <>{t('Viendo la jugada {n}', { n: Math.ceil((ply0 + at - 1) / 2) })} · <San san={shownLast.san} /></>}</span>
              <button className="btn btn-sm" onClick={() => go(moves.length)}>{t('Volver a la partida')}</button>
            </div>
          ) : (
            <PlayerStrip {...strip(userColor)} name={me} />
          )}
          {under}
          <MoveStrip moves={moves} ply0={ply0} at={at} marks={marks} onGo={go} />
          {nav}
        </div>

        <div className="play-side">
          {aside}
          {routinePanel}
          {coachPanel}
          <div className={`card play-status${coach && !end && !error ? ' quiet' : ''}`}>
            <div className="play-status-row">
              {(thinking || judging) && !end && <span className="spinner" style={{ width: 14, height: 14 }} />}
              <span style={{ fontWeight: 600, color: tone }}>{status}</span>
              <span className="play-status-actions">
                {reviewBtn}
                {end && onNew && (
                  <button className="btn btn-sm" onClick={onNew}>
                    <Icon name="plus" /> {t('Otra partida')}
                  </button>
                )}
                {!end && (
                  <button className="btn btn-sm btn-ghost" onClick={reset} title={t('Empezar esta partida otra vez')}>
                    <Icon name="retry" /> {t('Reiniciar')}
                  </button>
                )}
              </span>
            </div>
            {errorRow}
          </div>
          {aidsPanel}
          {moves.length > 0 && (
            <div className="card play-table">
              <div className="caption" style={{ padding: '12px 14px 6px' }}>{t('Jugadas')}</div>
              <MoveTable moves={moves} ply0={ply0} at={at} marks={marks} onGo={go} />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {header}
      <div>
        {board}
        {moves.length > 0 && nav}
      </div>

      {routinePanel}
      {coachPanel}

      <div className="card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {(thinking || judging) && !end && <span className="spinner" style={{ width: 14, height: 14 }} />}
          <span style={{ fontWeight: 600, color: tone }}>{status}</span>
          <span style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 }}>
            {reviewBtn}
            {coach && (
              <button
                className="btn btn-sm btn-ghost"
                onClick={takeBack}
                disabled={lastYours < 0 || thinking || judging}
                title={t('Deshacer tu última jugada')}
              >
                <Icon name="undo" /> {t('Deshacer')}
              </button>
            )}
            {coach && (
              <button
                className="btn btn-sm btn-icon"
                onClick={() => setControl((v) => !v)}
                aria-pressed={control}
                title={t('Ayudas en el tablero: quién llega a cada casilla y colores')}
                style={control ? { background: 'var(--text-primary)', color: 'var(--bg)', borderColor: 'var(--text-primary)' } : undefined}
              >
                <Icon name="hash" size={15} />
              </button>
            )}
            <button className="btn btn-sm btn-ghost" onClick={reset}>
              <Icon name="retry" /> Reiniciar
            </button>
          </span>
        </div>
        {aidsPanel}
        {errorRow}
        {moves.length > 0 && <MoveStrip moves={moves} ply0={ply0} at={at} marks={marks} onGo={go} wrap />}
        {footer && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{footer}</div>}
      </div>
    </div>
  );
}

// The end of the game, over the board (chess.com's «¡Has ganado!» card): what
// happened in big — «Jaque mate», «Ahogado»… — who won, and what next. It comes
// in late on purpose, so the mating move lands and the king's square turns red
// first (Board marks the kings). «Ver el tablero» puts it away; the status card
// still says how it ended and keeps the same buttons.
const END_TITLE = tmap({
  checkmate: 'Jaque mate',
  stalemate: 'Ahogado',
  repetition: 'Tablas por repetición',
  insufficient: 'Tablas',
  draw: 'Tablas',
});
const DRAW_WHY = tmap({
  stalemate: 'Al rey le toca mover, no está en jaque y no tiene ninguna jugada: son tablas.',
  repetition: 'La misma posición se ha repetido tres veces.',
  insufficient: 'No queda material para dar mate.',
  draw: 'Nadie puede ganar ya.',
});
function GameOver({ end, userColor, goal, verdictText, botName, bot = null, botMood = 'idle', endLine = null, onReview, reviewing, onNew, onAgain, onClose }) {
  const won = end.winner === userColor;
  const draw = end.winner === null;
  const good = goal === 'draw' ? draw || won : won;
  const tone = good ? 'win' : draw ? 'draw' : 'loss';
  let sub;
  if (goal) sub = verdictText;
  else if (won) sub = userColor === 'w' ? t('¡Has ganado con las blancas!') : t('¡Has ganado con las negras!');
  else if (draw) sub = DRAW_WHY[end.reason] || t('Tablas.');
  else {
    sub = bot ? t('Gana {name}.', { name: bot.name }) : botName ? t('Gana el bot ({name}).', { name: botName }) : t('Gana el motor.');
    if (onReview) sub += ` ${t('Revísala para ver dónde se torció.')}`;
  }
  return (
    <div className="go-over" role="dialog" aria-label={t('Fin de la partida')}>
      {good && !draw && <Confetti color="var(--win)" power={2} />}
      <div className={`go-card ${tone}`}>
        <span className="go-icon" aria-hidden="true">
          {draw ? <b>½</b> : won ? <Icon name="crown" size={22} /> : <b>#</b>}
        </span>
        <div className="go-title">{END_TITLE[end.reason] || t('Fin de la partida')}</div>
        <div className="go-sub">{sub}</div>
        {/* The bot's last word, with its face. */}
        {bot && endLine && (
          <div className="go-bot">
            <MascotAvatar id={bot.mascot} mood={botMood} size={40} />
            <span className="go-bot-say">{endLine}</span>
          </div>
        )}
        <div className="go-actions">
          {onReview && (
            <button className="btn btn-primary" onClick={onReview} disabled={reviewing}>
              <Icon name="sparkle" /> {reviewing ? t('Abriendo…') : t('Revisar partida')}
            </button>
          )}
          {onNew ? (
            <button className="btn" onClick={onNew}><Icon name="plus" /> {t('Otra partida')}</button>
          ) : (
            <button className="btn" onClick={onAgain}><Icon name="retry" /> {t('Otra vez')}</button>
          )}
        </div>
        <button className="go-close" onClick={onClose}>{t('Ver el tablero')}</button>
      </div>
    </div>
  );
}

// The coach's badge next to a move of yours: only the ones worth noticing
// (best and better, every error), as in the review's move list.
function Mark({ cls }) {
  return cls && LOUD_CLASSES.has(cls) ? <ClassIcon cls={cls} size={14} /> : null;
}

// Scrolls `box` (never the page: scrollIntoView would yank the sticky board
// away on a phone) so its `.current` child is in view.
function useKeepCurrent(at, count) {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const el = box.querySelector('.current');
    if (!el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (box.scrollWidth > box.clientWidth) {
      if (r.left < b.left + 8) box.scrollLeft -= b.left - r.left + 8;
      else if (r.right > b.right - 8) box.scrollLeft += r.right - b.right + 8;
    }
    if (box.scrollHeight > box.clientHeight) {
      if (r.top < b.top + 4) box.scrollTop -= b.top - r.top + 4;
      else if (r.bottom > b.bottom - 4) box.scrollTop += r.bottom - b.bottom + 4;
    }
  }, [at, count]);
  return ref;
}

// The moves in a row, tap one to see the board after it. A ribbon that
// scrolls sideways under the board (phones), or wrapped in lines (`wrap`).
function MoveStrip({ moves, ply0, at, marks, onGo, wrap = false }) {
  const ref = useKeepCurrent(at, moves.length);
  return (
    <div ref={ref} className={`move-strip${wrap ? ' wrap' : ''}`}>
      {!moves.length && <span className="move-strip-empty">{t('Aquí irán las jugadas')}</span>}
      {moves.map((m, i) => {
        const ply = ply0 + i;
        const white = ply % 2 === 1;
        const num = white ? `${Math.ceil(ply / 2)}.` : i === 0 ? `${Math.ceil(ply / 2)}…` : null;
        return (
          <Fragment key={i}>
            {num && <span className="ms-num">{num}</span>}
            <button type="button" className={`ms-mv${at === i + 1 ? ' current' : ''}`} onClick={() => onGo(i + 1)}>
              <Mark cls={marks[i]} />
              <San san={m.san} />
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

// The moves as the review lists them: numbered rows, white | black. Handles a
// game started from a position with Black to move (that row opens with «…»).
function MoveTable({ moves, ply0, at, marks, onGo }) {
  const ref = useKeepCurrent(at, moves.length);
  const rows = [];
  moves.forEach((m, i) => {
    const ply = ply0 + i;
    const n = Math.ceil(ply / 2);
    let r = rows[rows.length - 1];
    if (!r || r.n !== n) rows.push((r = { n, w: null, b: null }));
    r[ply % 2 === 1 ? 'w' : 'b'] = { m, i };
  });
  const cell = (c, empty) =>
    c ? (
      <span className={`mv${at === c.i + 1 ? ' current' : ''}`} onClick={() => onGo(c.i + 1)} role="button" tabIndex={-1}>
        <Mark cls={marks[c.i]} />
        <San san={c.m.san} />
      </span>
    ) : (
      <span className="mv-empty">{empty}</span>
    );
  return (
    <div ref={ref} className="movelist" style={{ maxHeight: 260, padding: '0 8px 8px' }}>
      {rows.map((r) => (
        <Fragment key={r.n}>
          <span className="num">{r.n}</span>
          {cell(r.w, '…')}
          {cell(r.b, '')}
        </Fragment>
      ))}
    </div>
  );
}

// The coach bubble under the board: the verdict on your last move, what the
// bot answered, and — on your turn — what's at stake and the hint.
function CoachPanel({ verdict, judging, botNote, alerts, anyAlert, reveal, onReveal, hint, bestUci, picks = [], fen, ply, onHint, yourTurn, started, end, onTakeBack, onPlayOn, routine = false, rival = null }) {
  const card = verdict?.card;
  const body = [];
  let top = null;

  if (card) {
    // Good moves get one sentence; errors get what goes wrong.
    body.push(...(STOP.has(card.cls) || card.cls === 'inaccuracy' ? card.body : card.body.slice(0, 1)));
  }
  if (verdict?.paused) body.push(t('¿La deshaces y buscas otra? La flecha roja es lo que haría el rival.'));

  if (botNote && !verdict?.paused && !end) {
    const v = { name: rival || t('El rival'), san: `⟦${botNote.san}⟧`, what: joinFacts(botNote.facts.slice(0, 2)) };
    body.push(botNote.facts.length ? t('{name} responde {san}: {what}.', v) : t('{name} responde {san}.', v));
  }

  // With «Antes de mover» on, the alerts are its questions 1–3.
  if (alerts && yourTurn && !routine) {
    if (alerts.mate) {
      body.push(reveal
        ? t('**Cuidado: amenaza mate.** Si no haces nada, {san} es jaque mate.', { san: `⟦${alerts.mate.san}⟧` })
        : t('**Cuidado: el rival amenaza jaque mate.**'));
    }
    if (alerts.chances.length) {
      const x = alerts.chances[0];
      body.push(reveal
        ? t('**Puedes ganar material.** {piece}: {tally}. Si empiezas a comer ahí, {what}.', { piece: whose(false, x.type, x.square), tally: tally(x, false), what: toYou(x.phrase) || t('ganas material') })
        : t('**Ojo: hay material para ganar.**'));
    }
    if (alerts.danger.length) {
      if (reveal) {
        for (const x of alerts.danger.slice(0, 2)) {
          body.push(t('**{piece}:** {tally}. Si no {it} salvas, el rival {what}.', { piece: whose(true, x.type, x.square), tally: tally(x, true), it: itFor(x.type), what: x.phrase || t('gana material') }));
        }
      } else {
        body.push(tp(alerts.danger.length, '**Cuidado: tienes una pieza en peligro.**', '**Cuidado: tienes {n} piezas en peligro.**'));
      }
    }
  }

  if (yourTurn && hint >= 1 && bestUci) {
    const step = playLine(fen, [bestUci])[0];
    // Starting an exchange the coach already counted: say what it wins.
    const chance = step && alerts?.chances.find((x) => x.square === step.to);
    if (step && hint >= 2 && picks.length > 1) {
      top = picks.map((x, i) => (i === 0 && chance?.phrase ? { ...x, why: [toYou(chance.phrase)] } : x));
      // Only one good move here: worth saying, it's what makes the position hard.
      if (STOP.has(picks[1].cls)) body.push(picks.length > 2 ? t('**Aquí solo hay una buena:** las otras salen caras.') : t('**Aquí solo hay una buena:** la otra sale cara.'));
    } else if (step && hint >= 2) {
      const why = chance?.phrase ? [toYou(chance.phrase)] : moveFacts(fen, bestUci, ply);
      body.push(why.length ? t('**La jugada:** {san}, {why}.', { san: `⟦${step.san}⟧`, why: joinAnd(why) }) : t('**La jugada:** {san}.', { san: `⟦${step.san}⟧` }));
    } else if (step) {
      body.push(t('**Pista:** mira tu {piece}.', { piece: PIECE[step.piece].name }));
    }
  }

  let title;
  let icon = null;
  if (card) title = card.title;
  else if (judging) {
    title = t('Mirando tu jugada…');
    icon = 'sparkle';
  } else if (!started) {
    title = t('Te acompaño en la partida');
    icon = 'sparkle';
    if (!anyAlert || routine) body.unshift(t('Comento cada jugada tuya, te aviso si algo se queda en peligro y, si te equivocas, te dejo deshacerla.'));
  } else {
    title = t('Tu turno');
    icon = 'sparkle';
  }

  const actions = verdict?.paused
    ? [
      { key: 'undo', label: t('Deshacer'), icon: 'arrow-left', primary: true, onClick: onTakeBack },
      { key: 'on', label: t('Seguir así'), ghost: true, onClick: onPlayOn },
    ]
    : yourTurn
      ? [
        anyAlert && !reveal && !routine && { key: 'where', label: t('Ver dónde'), icon: 'eye', onClick: onReveal },
        bestUci && hint < 2 && { key: 'hint', label: hint ? (picks.length > 1 ? t('Ver las mejores') : t('Ver la jugada')) : t('Pista'), icon: 'bulb', ghost: true, onClick: onHint },
      ]
      : [];

  // Tic-Tac's face: thinking while it looks, alarmed when something is at
  // stake and nothing's been said yet; otherwise the verdict's (CoachCard).
  const mood = judging ? 'think' : !card && anyAlert && yourTurn && !routine ? 'wow' : null;

  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <CoachCard
        cls={card?.cls}
        icon={icon}
        mood={mood}
        title={title}
        body={body}
        better={verdict?.better && card?.better ? { text: card.better.text } : null}
        actions={actions}
      >
        {top && <TopMoves picks={top} />}
      </CoachCard>
    </div>
  );
}

// «Ver las mejores»: the engine's top moves under the coach's words, each with
// the number its arrow carries on the board, its class (the review's icon and
// name) and why.
function TopMoves({ picks }) {
  return (
    <ol className="top-moves">
      {picks.map((x) => (
        <li key={x.uci}>
          <span className="pick-n">{x.n}</span>
          <ClassIcon cls={x.cls} size={18} style={{ marginTop: 1 }} />
          <span className="coach-text">
            <Prose text={`⟦${x.san}⟧ **${CLASS_META[x.cls].label}**${x.why.length ? `: ${joinAnd(x.why)}` : ''}.`} />
          </span>
        </li>
      ))}
    </ol>
  );
}

