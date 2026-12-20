'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Board } from './Board';
import { Icon } from './Icon';
import { San } from './San';
import { reducedMotion } from './PuzzleFx';
import { t, tmap } from '@/lib/i18n';

// The diagram of an opening on the setup screen of /entrenar/aperturas
// (2026-11-23: «que saliese un diagrama que mostrase el tablero y la idea
// detrás de cada apertura»). The explanation is a handful of steps — the idea,
// each step of the plan, the trap (lessonSteps in lib/openingLessons.js) — and
// the board acts each one out: it plays the moves one after another (the
// opening itself plays on its own when you pick it), and once they've landed
// draws the arrows and rings of that step. Moving to the next step only plays
// what's new; a step that branches off goes back to where the lines part.
// Tapping the board moves on. Nothing here is interactive chess: it's a slide.

const PLY_MS = 380; // one move after another: slow enough to follow each one
const ARROW = { go: 'rgb(127, 184, 90)', aim: 'rgb(91, 155, 213)', hit: 'rgb(235, 87, 87)' };
const RING = { target: 'rgba(242, 201, 76, 1)', danger: 'rgb(235, 87, 87)', good: 'rgb(127, 184, 90)' };
const LEGEND = tmap({ go: 'Tu jugada', aim: 'Tus piezas', hit: 'El rival' });
const ring = (c) => ({ boxShadow: `inset 0 0 0 3.5px ${c}, inset 0 0 0 5px rgba(0, 0, 0, 0.35)` });

const isPrefix = (a, b) => a.length <= b.length && a.every((m, i) => m === b[i]);

// Where the board starts when a step is (re)played: the step before it if this
// one carries on from there, else the opening's own moves (the start position
// for the idea, so the opening plays itself).
export function stepFrom(lesson, steps, i) {
  if (i === 0) return [];
  return isPrefix(steps[i - 1].full, steps[i].full) ? steps[i - 1].full : lesson.moves;
}

// The board walks from what it shows to `full`, one move at a time; back to
// where the two lines part first, in one go, if they don't share it all.
// `reset` changing (another lesson) starts from the initial position.
function usePlayback(full, { run, reset, nonce, from }) {
  const [shown, setShown] = useState([]);
  const ref = useRef({ shown: [], reset });
  const key = full.join(' ');
  useEffect(() => {
    if (!run) return undefined;
    const set = (v) => { ref.current.shown = v; setShown(v); };
    if (ref.current.reset !== reset) {
      ref.current.reset = reset;
      ref.current.shown = [];
    }
    if (from) ref.current.shown = from; // a replay: jump back, then play
    if (reducedMotion()) { set(full); return undefined; }
    const cur = ref.current.shown;
    let k = 0;
    while (k < cur.length && k < full.length && cur[k] === full[k]) k++;
    const jumped = cur.length > k || from != null;
    set(full.slice(0, k));
    let i = k;
    let timer;
    const tick = () => {
      i++;
      set(full.slice(0, i));
      if (i < full.length) timer = setTimeout(tick, PLY_MS);
    };
    if (i < full.length) timer = setTimeout(tick, jumped ? PLY_MS + 160 : 160);
    return () => clearTimeout(timer);
  }, [key, run, reset, nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  return { shown, settled: shown.length === full.length && isPrefix(shown, full) };
}

// Square centre in a 0..8 box, as seen from `orientation` (as in Board.js).
function centre(sq, orientation) {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  return orientation === 'white' ? [f + 0.5, 7.5 - r] : [7.5 - f, r + 0.5];
}

// An arrow from square to square: knights in their L (two along the long
// side, then one — as the lines of the # aids), the tip a little short of the
// centre, the shaft ending where the head starts.
const HEAD = 0.42;
const HALF = 0.3;
// `side` moves it a little to its own right: two pieces that hit each other
// would otherwise draw one arrow on top of the other.
function arrowShape(from, to, orientation, side = 0) {
  let a = centre(from, orientation);
  let b = centre(to, orientation);
  if (side) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const o = [(-(b[1] - a[1]) / l) * side, ((b[0] - a[0]) / l) * side];
    a = [a[0] + o[0], a[1] + o[1]];
    b = [b[0] + o[0], b[1] + o[1]];
  }
  const df = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
  const dr = Math.abs(Number(to[1]) - Number(from[1]));
  let pts = [a, b];
  if (df * dr === 2) pts = [a, Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]], b];
  const p = pts[pts.length - 2];
  const len = Math.hypot(b[0] - p[0], b[1] - p[1]);
  const u = [(b[0] - p[0]) / len, (b[1] - p[1]) / len];
  const tip = [b[0] - u[0] * 0.16, b[1] - u[1] * 0.16];
  const base = [tip[0] - u[0] * HEAD, tip[1] - u[1] * HEAD];
  const n = [-u[1] * HALF, u[0] * HALF];
  const shaft = [...pts.slice(0, -1), base];
  return {
    d: 'M' + shaft.map((q) => `${q[0].toFixed(3)} ${q[1].toFixed(3)}`).join(' L'),
    head: [tip, [base[0] + n[0], base[1] + n[1]], [base[0] - n[0], base[1] - n[1]]].map((q) => q.map((v) => v.toFixed(3)).join(',')).join(' '),
  };
}

function Arrows({ arrows, orientation }) {
  return (
    <svg className="idea-arrows" viewBox="0 0 8 8" aria-hidden="true">
      {arrows.map((x, i) => {
        const both = arrows.some((y) => y.from === x.to && y.to === x.from);
        const s = arrowShape(x.from, x.to, orientation, both ? 0.14 : 0);
        return (
          <g key={`${x.kind}${x.from}${x.to}`} style={{ '--i': i, color: ARROW[x.kind] }}>
            <path className="shaft" d={s.d} pathLength="1" />
            <polygon className="head" points={s.head} />
          </g>
        );
      })}
    </svg>
  );
}

// The moves a step plays, numbered from where they start: «3… ♗c5 4. O-O».
export function StepMoves({ moves, start }) {
  return (
    <span className="op-line">
      {moves.map((m, k) => {
        const ply = start + k;
        const no = Math.floor(ply / 2) + 1;
        return (
          <span key={k}>
            {ply % 2 === 0 ? <span className="mono muted">{no}.</span> : k === 0 ? <span className="mono muted">{no}…</span> : null}
            <San san={m} />
          </span>
        );
      })}
    </span>
  );
}

export function IdeaBoard({ lesson, steps, step, onStep, orientation }) {
  const s = steps[step];
  const box = useRef(null);
  const [run, setRun] = useState(false);
  const [replay, setReplay] = useState({ nonce: 0, at: null, from: null });

  // Play only once it's in view: on a phone the board sits below the list of
  // openings, and the opening playing itself is the point.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setRun(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setRun(true); io.disconnect(); } }, { threshold: 0.45 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // A replay belongs to the step it was asked on: moving on plays normally.
  const here = `${lesson.id}:${step}`;
  const from = replay.at === here ? replay.from : null;
  const { shown, settled } = usePlayback(s.full, { run, reset: lesson.id, nonce: replay.nonce, from });

  const { fen, lastMove } = useMemo(() => {
    const c = new Chess();
    for (const m of shown) c.move(m);
    const last = c.history({ verbose: true }).at(-1);
    return { fen: c.fen(), lastMove: last ? { from: last.from, to: last.to } : null };
  }, [shown]);

  const arrows = useMemo(() => {
    const out = [];
    for (const kind of ['aim', 'hit', 'go']) for (const a of s[kind]) {
      const [from, to] = a.split('-');
      out.push({ kind, from, to });
    }
    return out;
  }, [s]);
  const squareStyles = useMemo(() => {
    if (!settled) return null;
    const out = {};
    for (const kind of ['good', 'target', 'danger']) for (const sq of s[kind]) out[sq] = ring(RING[kind]);
    return out;
  }, [s, settled]);
  const kinds = ['go', 'aim', 'hit'].filter((k) => s[k].length);

  const next = () => onStep(Math.min(steps.length - 1, step + 1));
  const again = () => setReplay((r) => ({ nonce: r.nonce + 1, at: here, from: stepFrom(lesson, steps, step) }));

  return (
    <div className="idea">
      <div ref={box} className="idea-board">
        <Board
          fen={fen}
          orientation={orientation}
          lastMove={lastMove}
          squareStyles={squareStyles}
          onSquareClick={next}
          animationDuration={260}
          result={null}
        />
        {settled && arrows.length > 0 && (
          <Arrows key={`${lesson.id}:${step}:${replay.nonce}:${orientation}`} arrows={arrows} orientation={orientation} />
        )}
      </div>
      <div className="idea-bar">
        <span className="idea-legend">
          {kinds.map((k) => (
            <span key={k}><i style={{ background: ARROW[k] }} />{LEGEND[k]}</span>
          ))}
        </span>
        <span className="idea-nav">
          <button className="btn btn-ghost btn-sm btn-icon" onClick={again} title={t('Otra vez')} aria-label={t('Otra vez')}><Icon name="retry" size={15} /></button>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={() => onStep(Math.max(0, step - 1))} disabled={step === 0} aria-label={t('Paso anterior')}><Icon name="chevron-left" size={16} /></button>
          <span className="mono muted idea-count">{step + 1}/{steps.length}</span>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={next} disabled={step === steps.length - 1} aria-label={t('Paso siguiente')}><Icon name="chevron-right" size={16} /></button>
        </span>
      </div>
    </div>
  );
}

const LABEL = { idea: () => t('La idea'), plan: (n) => t('Plan · {n}', { n }), watch: () => t('Cuidado') };

// The steps as a list: all of them readable at a glance, the one on the board
// lit, with the moves it plays.
export function IdeaSteps({ lesson, steps, step, onStep }) {
  return (
    <ol className="idea-steps">
      {steps.map((s, i) => {
        const on = i === step;
        const from = stepFrom(lesson, steps, i);
        const moves = i === 0 ? [] : s.full.slice(from.length);
        const both = moves.length > 1; // the rival's moves too: one way it can go
        return (
          <li key={i}>
            <button className={`idea-step k-${s.kind}${on ? ' on' : ''}`} aria-current={on ? 'step' : undefined} onClick={() => onStep(i)}>
              <span className="idea-step-mark">
                {s.kind === 'idea' ? <Icon name="bulb" size={13} /> : s.kind === 'watch' ? <Icon name="alert" size={13} /> : s.n}
              </span>
              <span className="idea-step-body">
                <span className="idea-step-label">{LABEL[s.kind](s.n)}</span>
                <span className="idea-step-text">{s.text}</span>
                {on && moves.length > 0 && (
                  <span className="idea-step-moves">
                    {both && <span className="muted">{t('Por ejemplo')}</span>}
                    <StepMoves moves={moves} start={from.length} />
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
