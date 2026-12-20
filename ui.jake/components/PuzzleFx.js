'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

// The «juice» of Puzles: numbers that count instead of jumping, a burst on the
// square of a right move, confetti when a level falls. Everything respects
// prefers-reduced-motion (then the number just changes and nothing flies).

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A number that counts from where it was to `target` (ease-out, ~0.9 s).
export function useCountUp(target, { from = null, ms = 900, delay = 0 } = {}) {
  const [v, setV] = useState(from ?? target);
  const prev = useRef(from ?? target);
  useEffect(() => {
    if (target == null) return undefined;
    const start = prev.current ?? target;
    if (start === target || reducedMotion()) {
      setV(target);
      prev.current = target;
      return undefined;
    }
    let raf;
    let t0 = null;
    const step = (t) => {
      if (t0 == null) t0 = t + delay;
      const k = Math.max(0, Math.min(1, (t - t0) / ms));
      const e = 1 - (1 - k) ** 3;
      setV(Math.round(start + (target - start) * e));
      if (k < 1) raf = requestAnimationFrame(step);
      else prev.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

// Deterministic pseudo-random in [0, 1) — the same confetti every render.
const rnd = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Confetti from the middle of the screen: up, then down with a spin.
// `power` 1 = a level, 2 = three stars or a boss.
export function Confetti({ color = 'var(--accent)', power = 1 }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setOn(false), 3200);
    return () => clearTimeout(id);
  }, []);
  const pieces = useMemo(() => {
    const n = power > 1 ? 70 : 40;
    const palette = [color, '#f2c94c', '#ededef', '#7fb85a', '#5b9bd5', '#eb5757'];
    return Array.from({ length: n }, (_, i) => ({
      x: (rnd(i, 1) * 2 - 1) * (power > 1 ? 46 : 36), // vw
      up: -(18 + rnd(i, 2) * 26), // vh
      r: (rnd(i, 3) * 2 - 1) * 720,
      d: rnd(i, 4) * 0.25,
      dur: 1.9 + rnd(i, 5) * 1.1,
      w: 5 + rnd(i, 6) * 5,
      h: 8 + rnd(i, 7) * 8,
      c: palette[i % palette.length],
      round: i % 5 === 0,
    }));
  }, [color, power]);
  if (!on || reducedMotion()) return null;
  return (
    <div className="pz-confetti" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            '--x': `${p.x}vw`, '--up': `${p.up}vh`, '--r': `${p.r}deg`,
            animationDelay: `${p.d}s`, animationDuration: `${p.dur}s`,
            width: p.w, height: p.round ? p.w : p.h, background: p.c, borderRadius: p.round ? '50%' : 2,
          }}
        />
      ))}
    </div>
  );
}

// A ring and a few sparks on one square of the board (a right move, the
// winning move). Lives inside .pz-board, which is position: relative.
export function SquareBurst({ square, orientation = 'white', kind = 'ok' }) {
  if (!square) return null;
  const f = square.charCodeAt(0) - 97;
  const r = Number(square[1]);
  const left = (orientation === 'white' ? f : 7 - f) * 12.5;
  const top = (orientation === 'white' ? 8 - r : r - 1) * 12.5;
  return (
    <span className={`pz-burst ${kind}`} style={{ left: `${left}%`, top: `${top}%` }} aria-hidden>
      <span className="ring" />
      {Array.from({ length: kind === 'win' ? 10 : 6 }, (_, i) => (
        <span key={i} className="spark" style={{ '--a': `${(360 / (kind === 'win' ? 10 : 6)) * i + 15}deg` }} />
      ))}
    </span>
  );
}

// The trip on the map after a level: Results leaves a note, the map plays it.
const TRAVEL_KEY = 'jake.pz.travel';
export function leaveTravel(t) {
  try { sessionStorage.setItem(TRAVEL_KEY, JSON.stringify({ ...t, at: Date.now() })); } catch { /* private mode */ }
}
export function takeTravel() {
  try {
    const raw = sessionStorage.getItem(TRAVEL_KEY);
    sessionStorage.removeItem(TRAVEL_KEY);
    const t = raw ? JSON.parse(raw) : null;
    return t && Date.now() - t.at < 5 * 60 * 1000 ? t : null;
  } catch {
    return null;
  }
}
