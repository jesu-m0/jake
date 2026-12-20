'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { explainTry, playLine } from '@/lib/coach';
import { classColor, liveEval } from '@/lib/format';
import { explainSolution, puzzleStart } from '@/lib/puzzleExplain';
import * as talk from '@/lib/puzzleTalk';
import { themeLabel, sortThemes } from '@/lib/puzzleThemes';
import { Board } from './Board';
import { LineMoves } from './CoachCard';
import { CoachBubble } from './Mascot';
import { SquareBurst } from './PuzzleFx';
import { Icon } from './Icon';
import { t } from '@/lib/i18n';

// One Lichess puzzle, played the way chess.com plays them: the board shows the
// position, the opponent's move slides in, and it's your turn. Right moves are
// answered by the opponent's reply until the line ends; on the last move any
// mate counts (Lichess' rule). A wrong move stays on the board in red while the
// live engine says what it allows (explainTry, the review coach), then «Otra
// vez» puts it back. Two hints: the piece, then the arrow. Done, the pawn says
// why the solution works (lib/puzzleExplain.js) and the line can be walked.
//
// puzzle    { id, fen, moves, rating, themes }   (Lichess: moves[0] is the opponent's)
// mode      'path' | 'free' | 'daily' | 'replay'  — the path nudges with the theme
// lesson    the level's themes (path nudge)
// boss      true: no «Ver solución»; every slip or hint calls onSlip(), which
//           returns the lives left — at 0 the puzzle ends as failed
// onResult  ({ solved, mistakes, hints, revealed, ms }) — once per puzzle
// after     shown in the bubble once it's over (rating change, «Siguiente»)
// side      extra content above the bubble (desktop: beside the board)
// color     the world's colour for the pawn

const REPLY_MS = 420;
const SETUP_MS = 650;
const REVEAL_MS = 700;
const HINT_RING = { boxShadow: 'inset 0 0 0 4px rgba(242, 201, 76, 0.95)' };

function clock(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function PuzzleBoard({ puzzle, mode = 'free', lesson = null, boss = false, onSlip, onResult, after, side, color }) {
  const start = useMemo(() => puzzleStart(puzzle), [puzzle]);
  const color0 = start?.setup ? (start.setup.color === 'w' ? 'b' : 'w') : 'w';
  const orientation = color0 === 'w' ? 'white' : 'black';

  const [pos, setPos] = useState(puzzle.fen);
  const [ply, setPly] = useState(0); // index in puzzle.moves of the next move to play
  const [phase, setPhase] = useState('intro'); // intro | turn | reply | wrong | solved | revealed | out
  const [last, setLast] = useState(null);
  const [badge, setBadge] = useState(null);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [wrong, setWrong] = useState(null); // { uci, san, before, prevLast, why, reply }
  const [say, setSay] = useState(null); // { title, lines, mood, tone }
  const [view, setView] = useState(null); // walking the solution once done: step index
  const [shake, setShake] = useState(0);
  const [burst, setBurst] = useState(null); // { square, kind, key }
  const [now, setNow] = useState(0);
  const t0 = useRef(0);
  const timers = useRef([]);
  const reported = useRef(false);
  const counts = useRef({ mistakes: 0, hints: 0 });

  const later = useCallback((fn, ms) => { timers.current.push(setTimeout(fn, ms)); }, []);
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  // New puzzle: show the position, then the opponent's move slides in.
  useEffect(() => {
    clearTimers();
    reported.current = false;
    counts.current = { mistakes: 0, hints: 0 };
    setPos(puzzle.fen);
    setPly(0);
    setPhase('intro');
    setLast(null);
    setBadge(null);
    setMistakes(0);
    setHints(0);
    setWrong(null);
    setView(null);
    setBurst(null);
    setSay({ title: talk.turnLine(puzzle, color0, { mode, themes: lesson }), mood: 'think' });
    if (start) {
      later(() => {
        setPos(start.fen);
        setLast({ from: start.setup.uci.slice(0, 2), to: start.setup.uci.slice(2, 4) });
        setPly(1);
        setPhase('turn');
        t0.current = Date.now();
      }, SETUP_MS);
    }
    return clearTimers;
  }, [puzzle.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = phase === 'solved' || phase === 'revealed' || phase === 'out';

  // The clock, while it's your puzzle.
  useEffect(() => {
    if (done || phase === 'intro') return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [done, phase]);

  const report = useCallback((r) => {
    if (reported.current) return;
    reported.current = true;
    onResult?.({ ...r, mistakes: counts.current.mistakes, hints: counts.current.hints, ms: t0.current ? Date.now() - t0.current : null });
  }, [onResult]);

  const explanation = useMemo(() => (done ? explainSolution(puzzle) : null), [done, puzzle]);

  function finishSolved(fen) {
    setPhase('solved');
    const clean = counts.current.mistakes === 0 && counts.current.hints === 0;
    setSay({ title: talk.solvedTitle(clean, puzzle.id), lines: [talk.solvedNote(clean, puzzle.id)], mood: 'happy', tone: 'good' });
    report({ solved: true, revealed: false });
    setNow(Date.now());
    return fen;
  }

  // The rest of the solution, played out on the board from `base`.
  function playOut(base) {
    const steps = playLine(base, puzzle.moves.slice(ply));
    setPos(base);
    setLast(null);
    steps.forEach((s, i) => {
      later(() => {
        setPos(s.fen);
        setLast({ from: s.uci.slice(0, 2), to: s.uci.slice(2, 4) });
        if (i === steps.length - 1) setBadge({ square: s.to, cls: 'best', key: `${puzzle.id}-rev` });
      }, REVEAL_MS * (i + 1));
    });
  }

  // A slip in a boss costs a life: returns the lives left (null outside a
  // boss). At none left the puzzle is over and the solution plays out.
  function slip(base) {
    if (!boss) return null;
    const left = onSlip?.() ?? null;
    if (left != null && left <= 0) {
      setPhase('out');
      setWrong(null);
      setBadge(null);
      setSay({ title: talk.lifeLost(0), lines: [t('Esta era la solución.')], mood: 'sad', tone: 'bad' });
      report({ solved: false, revealed: false });
      later(() => playOut(base), 900);
      return 0;
    }
    return left;
  }

  function onMove(uci) {
    if (phase !== 'turn') return false;
    const expected = puzzle.moves[ply];
    const step = playLine(pos, [uci])[0];
    if (!step) return false;

    if (uci === expected || step.mate) {
      setPos(step.fen);
      setLast({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
      setBadge({ square: step.to, cls: 'best', key: `${puzzle.id}-${ply}` });
      const final = step.mate || ply + 1 >= puzzle.moves.length;
      setBurst({ square: step.to, kind: final ? 'win' : 'ok', key: `${puzzle.id}-${ply}` });
      if (final) {
        finishSolved(step.fen);
        return true;
      }
      setPhase('reply');
      const replyUci = puzzle.moves[ply + 1];
      later(() => {
        const reply = playLine(step.fen, [replyUci])[0];
        if (!reply) return;
        setPos(reply.fen);
        setLast({ from: replyUci.slice(0, 2), to: replyUci.slice(2, 4) });
        setBadge(null);
        setPly(ply + 2);
        setPhase('turn');
        setSay({ title: talk.stepLine(reply.san, `${puzzle.id}${ply}`), mood: 'happy', tone: 'good' });
      }, REPLY_MS);
      return true;
    }

    // Wrong: it stays on the board, in red, while the engine says why.
    counts.current.mistakes += 1;
    setMistakes(counts.current.mistakes);
    setShake((s) => s + 1);
    const before = pos;
    setWrong({ uci, san: step.san, before, prevLast: last, why: null, reply: null });
    setPos(step.fen);
    setLast({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    setBadge({ square: step.to, cls: 'mistake', key: `${puzzle.id}-w${counts.current.mistakes}` });
    const left = slip(before);
    if (left === 0) return true;
    setPhase('wrong');
    const n = counts.current.mistakes;
    setSay({ title: talk.wrongTitle(step.san, n, puzzle.id), lines: [left != null ? talk.lifeLost(left) : null], mood: 'sad', tone: 'bad' });
    const ask = (fen) => api('/analysis/position', { method: 'POST', body: { fen, multipv: 1, movetimeMs: 500 } });
    Promise.all([ask(before), ask(step.fen)])
      .then(([rb, ra]) => {
        const replyPv = ra.lines?.[0]?.pv || [];
        const why = explainTry({
          fenBefore: before,
          uci,
          evalBefore: liveEval(rb),
          bestPv: puzzle.moves.slice(ply),
          evalAfter: liveEval(ra),
          replyPv,
          you: true,
        });
        setWrong((w) => (w && w.uci === uci ? { ...w, why, reply: replyPv[0] || null } : w));
      })
      .catch(() => {});
    return true;
  }

  function retry() {
    if (!wrong) return;
    setPos(wrong.before);
    setLast(wrong.prevLast);
    setBadge(null);
    setWrong(null);
    setPhase('turn');
    setSay({ title: talk.wrongPrompt(counts.current.mistakes, puzzle.id), mood: 'think' });
  }

  function hint() {
    if (done || hints >= 2) return;
    const base = phase === 'wrong' && wrong ? wrong.before : pos;
    if (phase === 'wrong') retry();
    counts.current.hints += 1;
    setHints(counts.current.hints);
    const left = slip(base);
    if (left === 0) return;
    const expected = puzzle.moves[ply];
    const from = expected.slice(0, 2);
    const piece = playLine(base, [expected])[0]?.piece;
    const lives = left != null ? talk.lifeLost(left) : null;
    setSay(
      counts.current.hints === 1
        ? { title: talk.hintPieceLine(piece || 'p', from), mood: 'idle', lines: [lives] }
        : { title: talk.hintArrowLine(), mood: 'idle', lines: [lives] }
    );
  }

  function reveal() {
    if (done) return;
    const base = phase === 'wrong' && wrong ? wrong.before : pos;
    setWrong(null);
    setBadge(null);
    setPhase('revealed');
    setSay({ title: talk.revealTitle(), lines: [talk.revealNote(puzzle.id)], mood: 'idle' });
    report({ solved: false, revealed: true });
    playOut(base);
  }

  // Keyboard: Enter = try again (after a slip); h = hint.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (e.key === 'Enter' && phase === 'wrong') { e.preventDefault(); retry(); }
      if ((e.key === 'h' || e.key === 'H') && !done && phase !== 'intro') hint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Walking the solution once it's over.
  const steps = explanation?.steps || [];
  const shownFen = done && view != null ? (view === 0 ? start.fen : steps[view - 1]?.fen) : pos;
  const shownLast = done && view != null
    ? (view === 0 ? { from: start.setup.uci.slice(0, 2), to: start.setup.uci.slice(2, 4) } : { from: steps[view - 1].uci.slice(0, 2), to: steps[view - 1].uci.slice(2, 4) })
    : last;

  const expected = puzzle.moves[ply];
  const squareStyles = !done && hints >= 1 && phase === 'turn' && expected ? { [expected.slice(0, 2)]: HINT_RING } : null;
  const arrows = [];
  if (!done && hints >= 2 && phase === 'turn' && expected) arrows.push([expected.slice(0, 2), expected.slice(2, 4), 'rgba(127, 184, 90, 0.85)']);
  if (phase === 'wrong' && wrong?.reply) arrows.push([wrong.reply.slice(0, 2), wrong.reply.slice(2, 4), 'rgba(235, 87, 87, 0.85)']);

  const tint = badge?.cls ? classColor(badge.cls) : null;
  const elapsed = t0.current ? (done ? now : Math.max(now, Date.now())) - t0.current : 0;
  const themes = sortThemes(puzzle.themes).slice(0, 3);

  let actions = [];
  let lines = say?.lines || [];
  let extra = null;
  if (phase === 'wrong') {
    lines = [
      ...lines,
      ...(wrong?.why ? [wrong.why.body?.[0] || wrong.why.title].filter(Boolean) : [t('Mirando qué pasa después…')]),
    ];
    actions = [
      { label: t('Otra vez'), icon: <Icon name="retry" size={14} />, primary: true, onClick: retry, kbd: '↵' },
      hints < 2 && { label: t('Pista'), icon: <Icon name="bulb" size={14} />, onClick: hint },
      !boss && { label: t('Ver solución'), icon: <Icon name="eye" size={14} />, onClick: reveal, ghost: true },
    ];
  } else if (phase === 'turn' || phase === 'reply' || phase === 'intro') {
    actions = [
      hints < 2 && { label: hints === 0 ? t('Pista') : t('Otra pista'), icon: <Icon name="bulb" size={14} />, onClick: hint, disabled: phase !== 'turn', kbd: 'H' },
      !boss && { label: t('Ver solución'), icon: <Icon name="eye" size={14} />, onClick: reveal, ghost: true, disabled: phase !== 'turn' },
    ];
  } else if (done) {
    lines = [...lines, ...(explanation?.text || [])];
    extra = (
      <>
        {explanation?.theme && (
          <div className="pz-theme">
            <span className="chip">{explanation.theme.label}</span>
            <span>{explanation.theme.text}</span>
          </div>
        )}
        {explanation?.sans?.length > 0 && (
          <div className="pz-line">
            <LineMoves sans={explanation.sans} startPly={explanation.startPly} at={view} onPick={(i) => setView(i === view ? null : i)} max={16} />
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t('Atrás')} onClick={() => setView((v) => Math.max(0, (v ?? steps.length) - 1))}><Icon name="chevron-left" /></button>
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t('Adelante')} onClick={() => setView((v) => (v == null || v + 1 >= steps.length ? null : v + 1))}><Icon name="chevron-right" /></button>
              <Link className="btn btn-sm btn-ghost" href={`/analisis?fen=${encodeURIComponent(start.fen)}`}>
                <Icon name="search" size={14} /> {t('Analizar')}
              </Link>
            </div>
          </div>
        )}
        {after}
      </>
    );
  }

  return (
    <div className="split pz-split">
      <div className="board-col">
        <div className={`pz-board${shake ? ` shake-${shake % 2}` : ''}${phase === 'solved' ? ' won' : ''}`}>
          {burst && view == null && <SquareBurst key={burst.key} square={burst.square} orientation={orientation} kind={burst.kind} />}
          <Board
            fen={shownFen}
            orientation={orientation}
            movable={phase === 'turn' ? color0 : null}
            onMove={onMove}
            lastMove={shownLast}
            tint={view == null ? tint : null}
            badge={view == null ? badge : null}
            arrows={arrows}
            squareStyles={squareStyles}
          />
        </div>
        <div className="pz-turnbar">
          <span className={`pz-turn ${color0}`}>
            <span className="dot" /> {done ? (phase === 'solved' ? t('Resuelto') : t('Fallado')) : color0 === 'w' ? t('Juegan las blancas') : t('Juegan las negras')}
          </span>
          <span className="mono muted">{clock(elapsed)}</span>
        </div>
      </div>
      <div className="pz-side">
        {side}
        <CoachBubble mood={say?.mood} title={say?.title} lines={lines} tone={say?.tone} actions={actions} color={color}>
          {extra}
        </CoachBubble>
        {done && (
          <div className="pz-meta">
            <span>{t('Puzle de Lichess')} · <b className="mono">{puzzle.rating}</b></span>
            {themes.map((th) => <span key={th} className="chip">{themeLabel(th)}</span>)}
            {puzzle.gameUrl && (
              <a href={puzzle.gameUrl} target="_blank" rel="noreferrer" className="pz-ext">
                {t('Partida original')} <Icon name="external" size={12} />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
