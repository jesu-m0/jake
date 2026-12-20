'use client';

import { useId } from 'react';
import { PIECES } from './pieces';
import { ANIMALS } from './animals';
import { OBJECTS, ODD } from './objects';
import './mascots.css';

// The 50 mascots of app/mascotas. Each one is a body drawn in a 100×100
// viewBox around the shared <Face> (Face.js), so all of them react to the
// same five moods. Two were picked (2026-11-24) to live in the app:
//   - Muralla, the turtle, is THE mascot: the one on the Puzles map, the one
//     that celebrates (components/Mascot.js);
//   - Tic-Tac, the chess clock, is the coach: whatever gives advice or calls
//     out a mistake speaks through it (CoachCard, the Puzles bubble, the
//     opening lessons).
// And the bots of Jugar (lib/bots.js) are mascots too, one each (22 of them
// since 2026-11-26).

export const CATEGORIES = [
  { id: 'pieza', label: 'Piezas', list: PIECES },
  { id: 'animal', label: 'Animales', list: ANIMALS },
  { id: 'objeto', label: 'Objetos', list: OBJECTS },
  { id: 'rara', label: 'Sin sentido', list: ODD },
];

export const MASCOTS = CATEGORIES.flatMap((c) => c.list.map((m) => ({ ...m, cat: c.id, catLabel: c.label })))
  .map((m, i) => ({ ...m, n: i + 1 }));

export const MOODS = [
  { id: 'idle', label: 'Normal' },
  { id: 'happy', label: 'Contenta' },
  { id: 'think', label: 'Pensando' },
  { id: 'sad', label: 'Triste' },
  { id: 'wow', label: 'Sorpresa' },
];

export const MAIN = 'muralla';
export const COACH = 'tictac';
export const mascotById = (id) => MASCOTS.find((m) => m.id === id) || null;

// The coach's face for a move's class (lib/format CLASS_META ids).
export function moodForClass(cls) {
  if (cls === 'brilliant' || cls === 'great') return 'wow';
  if (cls === 'best' || cls === 'excellent' || cls === 'good' || cls === 'book') return 'happy';
  if (cls === 'inaccuracy') return 'think';
  if (cls === 'mistake' || cls === 'blunder' || cls === 'miss') return 'sad';
  return 'idle';
}

// A mascot by id, e.g. <MascotAvatar id="tictac" mood="happy" size={34} />.
// `jumpKey`: change it and the mascot jumps once (a new verdict, a new bot).
export function MascotAvatar({ id, mood = 'idle', size = 40, className = '', delay = 0, jumpKey = null }) {
  const m = mascotById(id);
  if (!m) return null;
  return <MascotArt key={jumpKey ?? undefined} m={m} mood={mood} size={size} delay={delay} className={`${jumpKey != null ? 'jump' : ''} ${className}`} />;
}

// `delay` staggers the idle loops so a grid of them doesn't breathe in sync.
export function MascotArt({ m, mood = 'idle', size = 120, delay = 0, className = '' }) {
  const uid = `mz${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={m.name}
      className={`mz ${m.anim ? `mz-${m.anim}` : ''} ${className}`}
      style={{ '--d': `${-delay}s`, '--b': `${-(delay * 1.7) % 4.6}s` }}
    >
      <ellipse className="mz-shadow" cx="50" cy="91.5" rx={m.shadow ?? 26} ry="3.4" fill="#000" opacity=".4" />
      <g className="mz-body">{m.draw({ mood, uid })}</g>
    </svg>
  );
}
