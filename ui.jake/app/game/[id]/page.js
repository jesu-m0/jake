'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import useSWR from 'swr';
import { Chess } from 'chess.js';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { Board, EvalBar } from '@/components/Board';
import { AidsPanel } from '@/components/AidsPanel';
import { CoachCard, LineMoves } from '@/components/CoachCard';
import { NoteBar, useFitHeight, ViewSwitch } from '@/components/ReviewCoach';
import { AnnotatedGame, NOTE_CLASSES } from '@/components/AnnotatedGame';
import { EvalGraph } from '@/components/EvalGraph';
import { Icon } from '@/components/Icon';
import { MoveList } from '@/components/MoveList';
import { OpeningExplorer } from '@/components/OpeningExplorer';
import { ReviewSummary } from '@/components/ReviewSummary';
import { San } from '@/components/San';
import {
  ERROR_CLASSES, TIME_CLASS, classColor, liveEval, parseTimeControl, resultText, spentText, timeAgo,
} from '@/lib/format';
import { explainMove, explainTry, playLine } from '@/lib/coach';
import { inspectDecor, useBoardAids, worthLooking } from '@/lib/aids';
import { ExchangeCard } from '@/components/ExchangeCard';
import { PlayerStrip, material } from '@/components/PlayerStrip';
import { setReviewUi, useReviewUi } from '@/lib/reviewUi';
import { t, tmap } from '@/lib/i18n';

// Game review — chess.com's "Revisión de partida", computed at home.
//
// The board replays the PGN locally (chess.js), so the game is browsable the
// moment it's synced; the Stockfish layer (badges, eval bar, graph, coach,
// summary) lands when the analysis job finishes. On top of the game itself
// the board has three modes, all leaving `index` alone so the review resumes
// where it was:
//
//   line   — an engine line played out on the board (the best move's idea, or
//            what the opponent does after a mistake), stepped with ← →
//   trial  — the user moves pieces: every move is judged by the live engine
//            and explained by the coach (free exploration)
//   retry  — the same, framed as "find a better move than your mistake"
//
// The coach sits in a slot of FIXED height, whatever the move says, so the
// graph and the move list under it never jump (2026-12-01). The coach
// shows «Por jugada» or «Comentada» (lib/reviewUi.js; the switch at the right
// of the panel's tabs, key e) — see components/ReviewCoach.js.
//
// Every hook lives above the early returns (React rules of hooks — this
// screen already broke once when a useMemo landed below them).

const fetcher = (path) => api(path);

const STRONG = new Set(['best', 'excellent', 'great', 'brilliant']);
const KEY_ERRORS = new Set(['mistake', 'miss', 'blunder']);

function parseClocksFromPgn(pgn) {
  const out = [];
  const re = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g;
  let m;
  while ((m = re.exec(pgn)) !== null) out.push(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
  return out;
}

function sansToUci(fen, sans) {
  const c = new Chess(fen);
  const out = [];
  for (const s of sans || []) {
    try {
      const mv = c.move(s);
      out.push(mv.lan);
    } catch {
      break;
    }
  }
  return out;
}

// Live Stockfish answers per FEN (the trial/retry modes), deduped in flight.
function useLiveEngine() {
  const [cache, setCache] = useState({});
  const inflight = useRef(new Set());
  const request = useCallback((fen) => {
    if (!fen || inflight.current.has(fen)) return;
    inflight.current.add(fen);
    setCache((c) => (c[fen] ? c : { ...c, [fen]: { status: 'loading' } }));
    api('/analysis/position', { method: 'POST', body: { fen, multipv: 1, movetimeMs: 900 } })
      .then((r) => {
        const pv = r.lines?.[0]?.pv || sansToUci(fen, r.lines?.[0]?.pvSan);
        setCache((c) => ({ ...c, [fen]: { status: 'done', ev: liveEval(r), pv } }));
      })
      .catch((e) => {
        inflight.current.delete(fen);
        setCache((c) => ({ ...c, [fen]: { status: 'error', error: e.message } }));
      });
  }, []);
  return [cache, request];
}

function GameView() {
  const { id } = useParams();
  const router = useRouter();
  const { data, mutate, error } = useSWR(`/games/${id}`, fetcher);
  const [index, setIndex] = useState(0);
  const [tab, setTab] = useState(null); // 'review' | 'summary' | null = automatic
  const [flipped, setFlipped] = useState(false);
  const [control, setControl] = useState(false); // the # aids (lib/aids.js) on the board
  const aids = useBoardAids();
  const [inspected, setInspected] = useState(null);
  const [line, setLine] = useState(null); // { fen, steps, at, startPly, label }
  const [trial, setTrial] = useState(null); // see startTrial()
  const [exploring, setExploring] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [live, requestLive] = useLiveEngine();
  const autoQueued = useRef(false);
  const reviewUi = useReviewUi();
  const [slotEl, setSlotEl] = useState(null);
  const fitHeight = useFitHeight(slotEl);

  const game = data?.game;
  const analysis = data?.analysis;
  const result = analysis?.result || null;
  const v2 = (result?.version || 1) >= 2;
  const userColor = game?.user_color === 'white' ? 'w' : game?.user_color === 'black' ? 'b' : null;

  // Local replay: fens + moves straight from the PGN (works pre-analysis).
  const replay = useMemo(() => {
    if (!game?.pgn) return null;
    try {
      const chess = new Chess();
      chess.loadPgn(game.pgn);
      const history = chess.history({ verbose: true });
      const clocks = parseClocksFromPgn(game.pgn);
      return {
        fens: [history[0]?.before || new Chess().fen(), ...history.map((h) => h.after)],
        moves: history.map((h, i) => ({
          ply: i + 1,
          color: h.color,
          san: h.san,
          from: h.from,
          to: h.to,
          lan: h.lan,
          captured: h.captured || null,
          clock: clocks[i] ?? null,
          ...(result?.moves?.[i]
            ? { class: result.moves[i].class, best: result.moves[i].best, bestSan: result.moves[i].bestSan, accuracy: result.moves[i].accuracy }
            : {}),
        })),
      };
    } catch {
      return null;
    }
  }, [game?.pgn, result]);

  const maxIndex = replay ? replay.moves.length : 0;
  const seek = useCallback((i) => setIndex(Math.max(0, Math.min(maxIndex, i))), [maxIndex]);

  // Queue analysis the first time an unanalyzed game is opened — and pull an
  // old review that is waiting for its background redo to the front.
  useEffect(() => {
    if (!game || autoQueued.current || game.rules !== 'chess') return;
    const stale = analysis && analysis.version && analysis.current && analysis.version < analysis.current && analysis.status === 'pending';
    if (!analysis || stale) {
      autoQueued.current = true;
      api(`/games/${id}/analyze`, { method: 'POST' }).then(() => mutate()).catch(() => {});
    }
  }, [game, analysis, id, mutate]);

  const working = analysis && ['pending', 'running'].includes(analysis.status);
  const { data: poll } = useSWR(working ? `/games/${id}/analysis` : null, fetcher, { refreshInterval: 1500 });
  useEffect(() => {
    if (poll && ['done', 'error'].includes(poll.status)) mutate();
  }, [poll, mutate]);

  const { base: clockBase, inc: clockInc } = parseTimeControl(game?.time_control);

  // Seconds each move took, from the PGN clocks.
  const spentByPly = useMemo(() => {
    if (!replay || clockBase == null || !replay.moves.some((m) => m.clock != null)) return null;
    const out = {};
    replay.moves.forEach((m, i) => {
      if (m.clock == null) return;
      const prev = i - 2 >= 0 ? replay.moves[i - 2].clock : clockBase;
      if (prev != null) out[m.ply] = Math.max(0, prev - m.clock + clockInc);
    });
    return out;
  }, [replay, clockBase, clockInc]);

  const openingAt = useCallback((ply) => {
    let o = null;
    for (const e of result?.openings || []) if (e.ply <= ply) o = e;
    return o;
  }, [result]);

  // Coach input for main-line move `i` (1-based ply).
  const coachFor = useCallback((i) => {
    if (!result || !replay || i < 1) return null;
    const m = replay.moves[i - 1];
    const rm = result.moves[i - 1];
    if (!m || !rm) return null;
    const prev = i >= 2 ? replay.moves[i - 2] : null;
    return explainMove({
      fenBefore: replay.fens[i - 1],
      move: { ...rm, uci: rm.uci || m.lan, fen: replay.fens[i] },
      evalBefore: result.evals[i - 1],
      evalAfter: result.evals[i],
      bestPv: result.pvs?.[i - 1],
      replyPv: result.pvs?.[i],
      opponentBest: result.moves[i]?.best ?? null,
      opening: openingAt(i),
      prevMove: prev ? { san: prev.san, to: prev.to, captured: prev.captured } : null,
      ply: i,
      you: userColor ? m.color === userColor : null,
    });
  }, [result, replay, openingAt, userColor]);

  const coach = useMemo(() => coachFor(index), [coachFor, index]);

  // The handful of moments worth a look: the user's worst errors and their
  // best finds, in game order.
  const moments = useMemo(() => {
    if (!result || !replay) return [];
    const mine = result.moves.filter((m) => !userColor || m.color === userColor);
    const errors = mine.filter((m) => KEY_ERRORS.has(m.class)).sort((a, b) => (a.accuracy ?? 100) - (b.accuracy ?? 100)).slice(0, 4);
    const finds = mine.filter((m) => m.class === 'brilliant' || m.class === 'great').slice(0, 2);
    return [...errors, ...finds].sort((a, b) => a.ply - b.ply).map((m) => ({ m, why: coachFor(m.ply) }));
  }, [result, replay, userColor, coachFor]);

  const nextError = useMemo(() => {
    if (!result) return null;
    return result.moves.find((m) => m.ply > index && KEY_ERRORS.has(m.class) && (!userColor || m.color === userColor)) || null;
  }, [result, index, userColor]);

  // «Comentada» prints every comment at once: the coach of each move worth one.
  const comments = useMemo(() => {
    if (reviewUi !== 'annotated' || !result || !replay) return {};
    const out = {};
    for (const m of result.moves) {
      if (!NOTE_CLASSES.has(m.class)) continue;
      const c = coachFor(m.ply);
      if (c) out[m.ply] = c;
    }
    return out;
  }, [reviewUi, result, replay, coachFor]);

  // ── trial / retry ─────────────────────────────────────────────────────────
  const trialBaseFen = trial && replay ? replay.fens[trial.baseIndex] : null;
  const trialFen = trial ? (trial.moves.length ? trial.moves[trial.moves.length - 1].fen : trialBaseFen) : null;
  useEffect(() => {
    if (!trial) return;
    requestLive(trialBaseFen);
    for (const m of trial.moves) requestLive(m.fen);
  }, [trial, trialBaseFen, requestLive]);

  const trialVerdict = useMemo(() => {
    if (!trial || !trial.moves.length || !replay) return null;
    const k = trial.moves.length;
    const last = trial.moves[k - 1];
    const fenBefore = k >= 2 ? trial.moves[k - 2].fen : trialBaseFen;
    const before = live[fenBefore];
    const after = live[last.fen];
    if (before?.status !== 'done' || after?.status !== 'done') {
      return { loading: true, error: before?.error || after?.error || null };
    }
    const prevStep = k >= 2 ? trial.moves[k - 2] : trial.baseIndex >= 1 ? replay.moves[trial.baseIndex - 1] : null;
    const color = fenBefore.split(' ')[1];
    return {
      loading: false,
      ev: after.ev,
      coach: explainTry({
        fenBefore,
        uci: last.uci,
        evalBefore: before.ev,
        bestPv: before.pv,
        evalAfter: after.ev,
        replyPv: after.pv,
        ply: trial.baseIndex + k,
        prevMove: prevStep ? { san: prevStep.san, to: prevStep.to, captured: prevStep.captured } : null,
        you: userColor ? color === userColor : null,
      }),
      bestPv: before.pv,
      replyPv: after.pv,
    };
  }, [trial, live, trialBaseFen, replay, userColor]);

  // ── keyboard ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (exploring) return undefined;
    function onKey(e) {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'Escape') {
        if (line) setLine(null);
        else if (trial) setTrial(null);
        return;
      }
      if (line) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); setLine((l) => ({ ...l, at: Math.max(0, l.at - 1) })); }
        if (e.key === 'ArrowRight') { e.preventDefault(); setLine((l) => ({ ...l, at: Math.min(l.steps.length, l.at + 1) })); }
        return;
      }
      if (trial) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setPlaying(false); seek(index - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); seek(index + 1); }
      else if (e.key === 'Home') { e.preventDefault(); seek(0); }
      else if (e.key === 'End') { e.preventDefault(); seek(maxIndex); }
      else if (e.key === 'f') setFlipped((f) => !f);
      else if (e.key === 'm') setControl((v) => !v);
      else if (e.key === 'e') setReviewUi(reviewUi === 'annotated' ? 'classic' : 'annotated');
      else if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, maxIndex, seek, exploring, line, trial, reviewUi]);

  // Autoplay: the game (or the line on screen) advances by itself.
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => {
      if (line) {
        setLine((l) => {
          if (!l || l.at >= l.steps.length) { setPlaying(false); return l; }
          return { ...l, at: l.at + 1 };
        });
      } else {
        setIndex((i) => {
          if (i >= maxIndex) { setPlaying(false); return i; }
          return i + 1;
        });
      }
    }, 1100);
    return () => clearInterval(timer);
  }, [playing, line, maxIndex]);

  // Leaving a mode or a move resets the transient bits.
  useEffect(() => { setInspected(null); }, [index, line, trial]);
  useEffect(() => { if (index > 0 && tab === null && result) setTab('review'); }, [index, tab, result]);

  // ── early returns (no hooks below) ────────────────────────────────────────
  if (error) {
    return (
      <div className="card empty">
        <div className="empty-icon"><Icon name="alert" size={20} /></div>
        <h3>{t('No se pudo abrir la partida')}</h3>
        <p>{error.message}</p>
        <Link className="btn btn-sm" href="/">{t('Volver a mis partidas')}</Link>
      </div>
    );
  }
  if (!game || !replay) return <div className="center-pad"><div className="spinner" /></div>;

  const baseLabel = index === 0 ? t('Inicio') : `${Math.ceil(index / 2)}${index % 2 ? '.' : '…'} ${replay.moves[index - 1].san}`;
  const orientation = flipped ? (game.user_color === 'white' ? 'black' : 'white') : game.user_color || 'white';

  if (exploring) {
    return (
      <div className="review-wrap">
        <div className="review">
          <OpeningExplorer
            startFen={replay.fens[index]}
            startLabel={baseLabel}
            playedUci={replay.moves[index]?.lan || null}
            userColor={game.user_color || 'white'}
            orientation={orientation}
            onClose={() => setExploring(false)}
          />
        </div>
      </div>
    );
  }

  const effectiveTab = tab ?? (result && index === 0 ? 'summary' : 'review');
  const currentMove = index > 0 ? replay.moves[index - 1] : null;
  const progress = poll?.progress ?? analysis?.progress ?? 0;
  const upgrading = working && result;

  // ── what the board shows ──────────────────────────────────────────────────
  let boardFen = replay.fens[index];
  let lastMove = currentMove ? { from: currentMove.from, to: currentMove.to } : null;
  let tint = currentMove?.class ? classColor(currentMove.class) : null;
  let badge = currentMove?.class ? { square: currentMove.to, cls: currentMove.class, key: `m${index}` } : null;
  let arrows = [];
  let movable = null;
  let onMove = null;
  let shownEval = result ? result.evals[index] : null;
  // The game's end, on the kings at its last position: chess.com knows how it
  // ended (a resignation or a flag the FEN can't tell). Elsewhere the board reads
  // the FEN itself (a mate inside a line, or one found trying moves).
  let boardResult;
  if (index === maxIndex && game?.user_result) {
    const mine = game.user_color === 'black' ? 'b' : 'w';
    boardResult = {
      winner: game.user_result === 'draw' ? null : game.user_result === 'win' ? mine : mine === 'w' ? 'b' : 'w',
      reason: game.end_reason || null,
    };
  }

  if (currentMove?.class && result && !['best', 'book', 'forced', 'brilliant', 'great'].includes(currentMove.class) && currentMove.best && currentMove.best !== currentMove.lan) {
    arrows = [[currentMove.best.slice(0, 2), currentMove.best.slice(2, 4), 'rgba(127, 184, 90, 0.85)']];
  }

  if (line) {
    boardResult = undefined;
    const step = line.steps[line.at - 1];
    boardFen = step ? step.fen : line.fen;
    lastMove = step ? { from: step.uci.slice(0, 2), to: step.uci.slice(2, 4) } : null;
    tint = null;
    badge = null;
    const nxt = line.steps[line.at];
    arrows = nxt ? [[nxt.uci.slice(0, 2), nxt.uci.slice(2, 4), 'rgba(255, 255, 255, 0.45)']] : [];
    shownEval = null;
  } else if (trial) {
    boardResult = undefined;
    boardFen = trialFen;
    const last = trial.moves[trial.moves.length - 1];
    const cls = trialVerdict && !trialVerdict.loading ? trialVerdict.coach?.cls : null;
    lastMove = last ? { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) } : null;
    tint = cls ? classColor(cls) : null;
    badge = last && cls ? { square: last.uci.slice(2, 4), cls, key: `t${trial.moves.length}${last.uci}` } : null;
    arrows = [];
    if (trial.revealed && trial.bestUci) arrows = [[trial.bestUci.slice(0, 2), trial.bestUci.slice(2, 4), 'rgba(127, 184, 90, 0.85)']];
    shownEval = trialVerdict && !trialVerdict.loading ? trialVerdict.ev : live[trialBaseFen]?.ev || null;
    const locked = trial.goal === 'retry' && (trial.moves.length > 0 || trial.revealed);
    movable = locked ? null : trial.goal === 'retry' ? trialBaseFen.split(' ')[1] : 'both';
    onMove = (uci) => {
      const step = playLine(boardFen, [uci])[0];
      if (!step) return false;
      setTrial((tr) => ({ ...t, moves: [...tr.moves, { uci, san: step.san, fen: step.fen, to: step.to, captured: step.captured }], tries: tr.goal === 'retry' ? tr.tries + 1 : tr.tries }));
      return true;
    };
  } else {
    // Normal review: moving a piece starts a free exploration from here.
    movable = 'both';
    onMove = (uci) => {
      const step = playLine(replay.fens[index], [uci])[0];
      if (!step) return false;
      if (step.uci === replay.moves[index]?.lan) { seek(index + 1); return true; } // just the game move
      setPlaying(false);
      setTrial({ goal: 'explore', baseIndex: index, moves: [{ uci, san: step.san, fen: step.fen, to: step.to, captured: step.captured }], tries: 0 });
      return true;
    };
  }

  const squareStyles = {};
  let moveLines = null;
  // Retry hint: ring the piece that has the move.
  if (trial?.goal === 'retry' && trial.hint && !trial.moves.length && trial.bestUci) {
    squareStyles[trial.bestUci.slice(0, 2)] = { boxShadow: 'inset 0 0 0 4px rgba(242, 201, 76, 0.95)' };
  }
  // The # aids take over taps: a tapped square shows who bears on it (rings,
  // lines) and the exchange on it (ExchangeCard, top of the panel).
  const inspecting = control;
  if (inspecting && inspected) {
    const decor = inspectDecor(boardFen, inspected, aids);
    Object.assign(squareStyles, decor.styles);
    moveLines = decor.lines;
  }
  const onThreatClick = inspecting
    ? (sq) => setInspected((cur) => (cur === sq ? null : worthLooking(boardFen, sq) ? sq : null))
    : null;

  // Players + clocks + material.
  const clockOf = (color) => {
    if (line || trial) return null;
    for (let i = index - 1; i >= 0; i--) if (replay.moves[i].color === color) return replay.moves[i].clock;
    return replay.moves.some((m) => m.clock !== null) ? clockBase : null;
  };
  const mat = material(boardFen);
  const turn = boardFen.split(' ')[1];
  const strip = (color) => ({
    name: color === 'w' ? game.white_username : game.black_username,
    rating: color === 'w' ? game.white_rating : game.black_rating,
    clock: clockOf(color),
    active: turn === color,
    color: color === 'w' ? 'white' : 'black',
    took: mat.took[color],
    adv: color === 'w' ? mat.diff : -mat.diff,
  });
  const top = orientation === 'white' ? strip('b') : strip('w');
  const bottom = orientation === 'white' ? strip('w') : strip('b');

  // ── actions ───────────────────────────────────────────────────────────────
  function showLine(l, startPly) {
    if (!l?.pv?.length) return;
    const steps = playLine(l.fen, l.pv, 12).map((s) => ({ ...s }));
    if (!steps.length) return;
    setPlaying(false);
    setTrial(null);
    setLine({ fen: l.fen, steps, at: 1, startPly, label: l.label || t('Línea del motor') });
  }

  function startRetry() {
    if (!currentMove?.best) return;
    setPlaying(false);
    setLine(null);
    setTrial({ goal: 'retry', baseIndex: index - 1, moves: [], tries: 0, hint: 0, revealed: false, bestUci: currentMove.best, played: currentMove });
  }

  async function removeGame() {
    if (!confirm(t('¿Borrar esta partida importada y su análisis?'))) return;
    try {
      await api(`/games/${id}`, { method: 'DELETE' });
      router.push('/');
    } catch (e) {
      alert(e.message);
    }
  }

  const rushed = (() => {
    if (!currentMove || !spentByPly || !ERROR_CLASSES.has(currentMove.class) || game.time_class === 'bullet') return null;
    if (userColor && currentMove.color !== userColor) return null;
    const secs = spentByPly[currentMove.ply];
    return secs != null && secs <= 2 ? secs : null;
  })();

  // ── the coach's card per mode ─────────────────────────────────────────────
  // One description — { cls, icon, title, body, ev, better, children, note,
  // actions } — that each way of showing the review lays out its own way
  // (CoachCard, or NoteBar over the annotated game). `pending` is the analysis
  // still running: a plain block, the same in both.
  let card = null;
  let pending = null;
  if (line) {
    card = {
      icon: 'play',
      title: line.label,
      body: [line.at === 0 ? t('Posición antes de la línea. Avanza con → o tocando las jugadas.') : null],
      ev: null,
      actions: [
        { label: t('Anterior'), icon: 'chevron-left', dup: true, onClick: () => setLine((l) => ({ ...l, at: Math.max(0, l.at - 1) })), disabled: line.at === 0 },
        { label: t('Siguiente'), icon: 'chevron-right', dup: true, onClick: () => setLine((l) => ({ ...l, at: Math.min(l.steps.length, l.at + 1) })), disabled: line.at >= line.steps.length },
        { label: t('Volver a la partida'), icon: 'x', ghost: true, exit: true, onClick: () => { setLine(null); setPlaying(false); } },
      ],
      children: <LineMoves sans={line.steps.map((s) => s.san)} startPly={line.startPly} at={line.at} onPick={(i) => setLine((l) => ({ ...l, at: i }))} />,
    };
  } else if (trial) {
    const verdict = trialVerdict;
    const exit = { label: trial.goal === 'retry' ? t('Volver a la revisión') : t('Volver a la partida'), icon: 'x', ghost: true, exit: true, onClick: () => setTrial(null) };
    if (trial.goal === 'retry' && !trial.moves.length) {
      const played = trial.played;
      const pieceSq = trial.bestUci.slice(0, 2);
      const piece = new Chess(trialBaseFen).get(pieceSq);
      const PN = tmap({ p: 'un peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey' });
      card = {
        icon: 'target',
        title: t('Encuentra una jugada mejor que ⟦{san}⟧', { san: played.san }),
        body: [
          trialBaseFen.split(' ')[1] === 'w' ? t('Mueven las blancas. Arrastra una pieza o tócala y toca su destino.') : t('Mueven las negras. Arrastra una pieza o tócala y toca su destino.'),
          trial.hint ? t('Pista: mueve **{piece}** (la de {sq}).', { piece: PN[piece?.type] || t('otra pieza'), sq: pieceSq }) : null,
        ],
        actions: [
          !trial.hint && { label: t('Pista'), icon: 'bulb', onClick: () => setTrial((tr) => ({ ...t, hint: 1 })) },
          { label: t('Ver solución'), icon: 'eye', onClick: () => {
            const step = playLine(trialBaseFen, [trial.bestUci])[0];
            setTrial((tr) => ({ ...t, revealed: true, moves: step ? [{ uci: trial.bestUci, san: step.san, fen: step.fen, to: step.to, captured: step.captured }] : [] }));
          } },
          exit,
        ],
      };
    } else if (!verdict || verdict.loading) {
      card = {
        icon: 'search',
        title: verdict?.error ? t('El motor no ha respondido') : t('Stockfish está pensando…'),
        body: [verdict?.error ? verdict.error : t('Evaluando tu jugada contra la mejor de la posición.')],
        actions: [exit],
      };
    } else {
      const c = verdict.coach;
      const last = trial.moves[trial.moves.length - 1];
      if (trial.goal === 'retry') {
        const ok = c && STRONG.has(c.cls);
        const close = c && c.cls === 'good';
        const title = trial.revealed
          ? t('La solución: ⟦{san}⟧', { san: last.san })
          : ok
            ? c.cls === 'best' ? t('¡Bien visto! ⟦{san}⟧ es la mejor jugada.', { san: last.san }) : t('¡Bien! ⟦{san}⟧ también funciona.', { san: last.san })
            : close ? t('Casi: ⟦{san}⟧ es buena, pero hay algo mejor.', { san: last.san }) : c?.title || `⟦${last.san}⟧`;
        card = {
          cls: c?.cls,
          title,
          body: ok || trial.revealed ? c?.body?.slice(0, 2) : c?.body,
          ev: verdict.ev,
          better: !ok && !trial.revealed && c?.better ? {
            text: close ? c.better.text : t('Sigue buscando: la idea correcta existe.'),
          } : null,
          actions: [
            (ok || trial.revealed) && nextError && { label: t('Siguiente error'), icon: 'arrow-right', primary: true, onClick: () => { setTrial(null); seek(nextError.ply); } },
            !ok && !trial.revealed && { label: t('Otra vez'), icon: 'retry', primary: true, onClick: () => setTrial((tr) => ({ ...t, moves: [] })) },
            !ok && !trial.revealed && { label: t('Ver solución'), icon: 'eye', onClick: () => {
              const step = playLine(trialBaseFen, [trial.bestUci])[0];
              setTrial((tr) => ({ ...t, revealed: true, moves: step ? [{ uci: trial.bestUci, san: step.san, fen: step.fen, to: step.to, captured: step.captured }] : [] }));
            } },
            (ok || trial.revealed) && c?.followUp && { label: t('Ver cómo sigue'), icon: 'play', onClick: () => showLine(c.followUp, trial.baseIndex + 1) },
            exit,
          ],
        };
      } else {
        const replyUci = verdict.replyPv?.[0];
        const replySan = replyUci ? playLine(last.fen, [replyUci])[0]?.san : null;
        card = {
          cls: c?.cls,
          title: c?.title || `⟦${last.san}⟧`,
          body: c?.body,
          ev: verdict.ev,
          better: c?.better ? {
            text: c.better.text,
            onShow: () => showLine({ ...c.better.line, label: t('Línea de la mejor jugada') }, trial.baseIndex + trial.moves.length),
          } : null,
          actions: [
            replySan && { key: 'reply', label: <>{t('Respuesta')} <San san={replySan} /></>, title: t('Jugar la respuesta del motor'), icon: 'bot', onClick: () => {
              const step = playLine(last.fen, [replyUci])[0];
              if (step) setTrial((tr) => ({ ...t, moves: [...tr.moves, { uci: replyUci, san: step.san, fen: step.fen, to: step.to, captured: step.captured }] }));
            } },
            { label: t('Deshacer'), icon: 'retry', onClick: () => setTrial((tr) => (tr.moves.length > 1 ? { ...t, moves: tr.moves.slice(0, -1) } : null)) },
            exit,
          ],
          children: (
            <div className="banner" style={{ padding: '6px 10px', fontSize: 12 }}>
              <Icon name="search" size={13} />
              <span>{t('Variante tuya:')} <LineMovesInline sans={trial.moves.map((m) => m.san)} startPly={trial.baseIndex + 1} /></span>
            </div>
          ),
        };
      }
    }
  } else if (!result) {
    pending = (
      <div className="coach">
        {analysis?.status === 'error' ? (
          <>
            <div className="coach-title">{t('El análisis falló')}</div>
            <p className="coach-text">{analysis.error}</p>
            <div>
              <button className="btn btn-sm" onClick={() => api(`/games/${id}/analyze`, { method: 'POST' }).then(() => mutate())}>
                <Icon name="retry" /> {t('Reintentar')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="spinner" />
              <div className="coach-title" style={{ flex: 1 }}>
                {analysis?.status === 'running' ? t('Stockfish está analizando la partida…') : t('En cola de análisis…')}
              </div>
              <span className="mono muted" style={{ fontSize: 12.5 }}>{Math.round((progress || 0) * 100)} %</span>
            </div>
            <div className="progress"><div style={{ width: `${Math.round((progress || 0) * 100)}%` }} /></div>
            <p className="coach-text">{t('Mientras tanto puedes repasar las jugadas. La revisión aparece sola en cuanto termina.')}</p>
          </>
        )}
      </div>
    );
  } else if (index === 0) {
    const o = result.openings?.[result.openings.length - 1];
    card = {
      icon: 'play',
      title: t('Posición inicial'),
      body: [
        o ? t('Apertura: **{name}**.', { name: o.name }) : null,
        t('Avanza con → (o los botones de abajo) y el entrenador te explica cada jugada.'),
      ],
      actions: [{ label: t('Empezar'), icon: 'arrow-right', primary: true, onClick: () => seek(1) }],
    };
  } else if (coach) {
    const rm = result.moves[index - 1];
    card = {
      cls: coach.cls,
      title: coach.title,
      body: coach.body,
      ev: result.evals[index],
      better: coach.better ? {
        text: coach.better.text,
        sans: playLine(coach.better.line.fen, coach.better.line.pv, 8).map((s) => s.san),
        startPly: index,
        onShow: () => showLine({ ...coach.better.line, label: t('Línea de la mejor jugada') }, index),
        onPick: (i) => {
          showLine({ ...coach.better.line, label: t('Línea de la mejor jugada') }, index);
          setLine((l) => (l ? { ...l, at: i } : l));
        },
      } : null,
      note: rushed != null ? (<><Icon name="clock" size={13} /> {t('La jugaste en {time}: un respiro antes de mover y quizá la habrías visto.', { time: spentText(rushed) })}</>) : null,
      actions: [
        coach.followUp && ERROR_CLASSES.has(coach.cls) && { label: t('Ver la respuesta'), icon: 'play', onClick: () => showLine({ ...coach.followUp, label: t('Lo que pasa tras tu jugada') }, index) },
        coach.followUp && !ERROR_CLASSES.has(coach.cls) && { label: t('Ver cómo sigue'), icon: 'play', onClick: () => showLine({ ...coach.followUp, label: t('Cómo sigue la mejor línea') }, index) },
        ERROR_CLASSES.has(rm.class) && rm.best && { label: t('Inténtalo tú'), icon: 'target', primary: true, onClick: startRetry },
        nextError && { label: t('Siguiente error'), icon: 'arrow-right', ghost: true, onClick: () => seek(nextError.ply) },
      ],
    };
  }

  // ── the style ─────────────────────────────────────────────────────────────
  // The styles only differ once there is a review to lay out.
  const ui = result ? reviewUi : 'classic';
  const scrollKey = line ? `l${line.label}${line.at}` : trial ? `t${trial.goal}${trial.moves.length}${trial.revealed ? 'r' : ''}${trialVerdict?.loading ? 'w' : ''}` : `m${index}`;
  const onGame = !line && !trial;
  const fromGame = (i) => { setTrial(null); setLine(null); seek(i); };

  let slot = pending;
  if (card) {
    slot = ui === 'annotated' && onGame ? (
      <div className="ann-wrap">
        <NoteBar {...card} />
        <AnnotatedGame moves={replay.moves} comments={comments} index={index} onSeek={fromGame} />
      </div>
    ) : (
      <CoachCard {...card} scrollKey={scrollKey} />
    );
  }

  const meta = [
    TIME_CLASS[game.time_class] || (game.source ? t('Importada') : game.time_class),
    timeAgo(game.end_time),
    game.opening && game.opening !== 'Undefined' ? game.opening : result?.openings?.[result.openings.length - 1]?.name,
  ].filter(Boolean);

  const atStart = line ? line.at === 0 : index === 0;
  const atEnd = line ? line.at >= line.steps.length : index >= maxIndex;
  const goNext = () => (line ? setLine((l) => ({ ...l, at: Math.min(l.steps.length, l.at + 1) })) : seek(index + 1));

  return (
    <div className={`review-wrap ui-${ui}`}>
      <div className="review-head">
        <Link href="/" className="btn btn-icon btn-ghost" aria-label={t('Volver a mis partidas')} title={t('Mis partidas')}>
          <Icon name="chevron-left" size={20} />
        </Link>
        <div style={{ minWidth: 0 }}>
          <h1>
            {game.white_username} <span className="muted" style={{ fontWeight: 400 }}>vs</span> {game.black_username}
          </h1>
          <div className="sub">
            <span style={{ color: game.user_result === 'win' ? 'var(--win)' : game.user_result === 'loss' ? 'var(--loss)' : 'var(--text-secondary)', fontWeight: 550 }}>
              {resultText(game)}
            </span>
            {meta.length > 0 && ` · ${meta.join(' · ')}`}
          </div>
        </div>
        <div className="actions">
          <button className="btn btn-sm" onClick={() => setExploring(true)} title={t('Explorador de aperturas en esta posición')}>
            <Icon name="book" /><span className="label">{t('Explorar')}</span>
          </button>
          <Link className="btn btn-sm" href={`/analisis?game=${id}&ply=${index}`} title={t('Tablero de análisis libre desde aquí')}>
            <Icon name="search" /><span className="label">{t('Analizar')}</span>
          </Link>
          {game.url && (
            <a className="btn btn-sm btn-ghost" href={game.url} target="_blank" rel="noreferrer" title={t('Abrir en chess.com')}>
              <Icon name="external" /><span className="label">chess.com</span>
            </a>
          )}
          {game.source && (
            <button className="btn btn-sm btn-ghost btn-icon" onClick={removeGame} title={t('Borrar partida importada')}>
              <Icon name="trash" />
            </button>
          )}
        </div>
      </div>

      <div className="review">
        {/* ── board column ── */}
        <div className="review-board">
          <PlayerStrip {...top} />
          <div style={{ display: 'flex', gap: 8 }}>
            {aids.eval && (shownEval || result) && <EvalBar ev={shownEval} orientation={orientation} enter />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <Board
                fen={boardFen}
                orientation={orientation}
                movable={inspecting ? null : movable}
                onMove={onMove}
                lastMove={lastMove}
                tint={tint}
                badge={badge}
                result={boardResult}
                arrows={arrows}
                lines={moveLines}
                squareStyles={squareStyles}
                onSquareClick={onThreatClick}
                onDeselect={() => setInspected(null)}
                inspectedSquare={inspecting ? inspected : null}
                aids={control ? aids : null}
              />
            </div>
          </div>
          <PlayerStrip {...bottom} />

          <div className="controls sticky">
            <button className="btn btn-icon nav-btn" onClick={() => (line ? setLine((l) => ({ ...l, at: 0 })) : seek(0))} disabled={trial || atStart} title={t('Inicio')}>
              <Icon name="first" size={18} />
            </button>
            <button className="btn btn-icon nav-btn" onClick={() => (line ? setLine((l) => ({ ...l, at: Math.max(0, l.at - 1) })) : (setPlaying(false), seek(index - 1)))} disabled={!!trial || atStart} title={t('Anterior (←)')}>
              <Icon name="chevron-left" size={20} />
            </button>
            <button className="btn btn-icon nav-btn" onClick={() => setPlaying((p) => !p)} disabled={!!trial} title={t('Reproducir (espacio)')}>
              <Icon name={playing ? 'pause' : 'play'} size={16} />
            </button>
            <button className="btn btn-icon nav-btn" onClick={goNext} disabled={!!trial || atEnd} title={t('Siguiente (→)')}>
              <Icon name="chevron-right" size={20} />
            </button>
            <button className="btn btn-icon nav-btn" onClick={() => (line ? setLine((l) => ({ ...l, at: l.steps.length })) : seek(maxIndex))} disabled={!!trial || atEnd} title={t('Final de la partida')}>
              <Icon name="last" size={18} />
            </button>
            <span style={{ flex: 1 }} />
            <button
              className="btn btn-icon nav-btn"
              onClick={() => { setControl((v) => !v); setInspected(null); }}
              aria-pressed={control}
              title={t('Ayudas en el tablero: quién llega a cada casilla, colores, piezas en peligro (m)')}
              style={control ? { background: 'var(--text-primary)', color: 'var(--bg)', borderColor: 'var(--text-primary)' } : undefined}
            >
              <Icon name="hash" size={17} />
            </button>
            <button className="btn btn-icon nav-btn" onClick={() => setFlipped((f) => !f)} title={t('Girar tablero (f)')}>
              <Icon name="flip" size={17} />
            </button>
          </div>
          {/* Under the board on a wide screen; on a phone the board block is
              sticky, and the panel there would leave no room for the moves —
              so it goes into the panel below instead (scrolls away). */}
          {inspecting && <div className="wide-only"><AidsPanel aids={aids} orientation={orientation} userColor={userColor} /></div>}
        </div>

        {/* ── review panel ── */}
        <div className="card review-panel">
          {inspecting && <ExchangeCard fen={boardFen} square={inspected} userColor={userColor} />}
          {inspecting && <div className="narrow-only" style={{ padding: '0 12px 12px' }}><AidsPanel aids={aids} orientation={orientation} userColor={userColor} /></div>}
          {upgrading && (
            <div className="banner" style={{ margin: '12px 12px 0', fontSize: 12.5 }}>
              <div className="spinner" style={{ width: 14, height: 14 }} />
              <span style={{ flex: 1 }}>{t('Actualizando el análisis con líneas del motor…')}</span>
              <span className="mono">{Math.round((progress || 0) * 100)} %</span>
            </div>
          )}
          {result && (
            <div className="ptabs">
              <button className={effectiveTab === 'review' ? 'active' : ''} onClick={() => setTab('review')}>{t('Revisión')}</button>
              <button className={effectiveTab === 'summary' ? 'active' : ''} onClick={() => setTab('summary')}>{t('Resumen')}</button>
              {effectiveTab === 'review' && <ViewSwitch />}
            </div>
          )}

          {effectiveTab === 'summary' && result ? (
            <div style={{ overflowY: 'auto' }}>
              <ReviewSummary
                result={result}
                game={game}
                userColor={userColor}
                moments={moments}
                onStart={() => { setTab('review'); if (index === 0) seek(1); }}
                onSeekMoment={(ply) => { setTab('review'); setTrial(null); setLine(null); seek(ply); }}
              />
            </div>
          ) : (
            <>
              {/* Fixed height, whatever it says (on a phone: down to the bar). */}
              <div ref={setSlotEl} className="coach-slot" style={fitHeight ? { height: fitHeight } : undefined}>
                {slot}
              </div>
              {!v2 && result && !upgrading && (
                <div className="muted" style={{ fontSize: 11.5, padding: '0 16px 10px' }}>
                  {t('Revisión en formato antiguo: se rehará sola con las líneas del motor.')}
                </div>
              )}
              {result && (
                <div className="graph-box">
                  <EvalGraph evals={result.evals} moves={result.moves} index={index} onSeek={fromGame} />
                </div>
              )}
              {ui !== 'annotated' && (
                <div className="moves-box">
                  <MoveList
                    moves={replay.moves}
                    index={line || trial ? -1 : index}
                    onSeek={fromGame}
                    maxHeight={result ? 'min(300px, 40vh)' : 420}
                    spentByPly={spentByPly}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LineMovesInline({ sans, startPly }) {
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
      {sans.map((s, i) => {
        const ply = startPly + i;
        return (
          <span key={i}>
            {(ply % 2 === 1 || i === 0) && <span className="mono" style={{ color: 'var(--text-faint)', marginRight: 2 }}>{Math.ceil(ply / 2)}{ply % 2 ? '.' : '…'}</span>}
            <San san={s} />
          </span>
        );
      })}
    </span>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      {/* A game screen: no app header, no tab bar — the head row has the way back. */}
      <div className="game-screen">
        <div className="shell">
          <GameView />
        </div>
      </div>
    </RequireAuth>
  );
}
