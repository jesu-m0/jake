'use client';

import { Prose } from './San';
import { COACH, MAIN, MascotAvatar } from './mascots';

// The mascots of Puzles (2026-11-24): Muralla, the turtle, is the app's
// own — it walks the map, waits at the level, celebrates the result — and
// Tic-Tac, the chess clock, is the coach that talks in the bubble.
// Moods: idle · happy · think · sad · wow (components/mascots/Face.js).
// `color` (a world's colour) is kept for the callers but no longer paints it:
// the turtle has its own colours.

export function Mascot({ mood = 'idle', size = 44, bob = false, className = '', id = MAIN }) {
  return (
    <span
      aria-hidden
      className={`mascot mood-${mood}${bob ? ' bob' : ''} ${className}`}
      style={{ display: 'inline-block', flex: 'none', width: size, height: size, lineHeight: 0 }}
    >
      <MascotAvatar id={id} mood={mood} size={size} />
    </span>
  );
}

// Tic-Tac and what it says: a speech bubble with a title, sentences, a slot
// for extras (the solution line, the rating change) and the actions.
export function CoachBubble({ mood = 'idle', title, lines = [], tone = null, children, actions = [] }) {
  return (
    <div className={`pz-say${tone ? ` tone-${tone}` : ''}`}>
      <Mascot id={COACH} mood={mood} size={48} />
      <div className="pz-bubble" key={title}>
        {title && <div className="pz-bubble-title"><Prose text={title} /></div>}
        {lines.filter(Boolean).map((t, i) => (
          <p key={i} className="pz-bubble-text"><Prose text={t} /></p>
        ))}
        {children}
        {actions.filter(Boolean).length > 0 && (
          <div className="pz-actions">
            {actions.filter(Boolean).map((a) => (
              <button
                key={a.key || a.label}
                className={`btn btn-sm ${a.primary ? 'btn-primary' : ''} ${a.ghost ? 'btn-ghost' : ''}`}
                onClick={a.onClick}
                disabled={a.disabled}
                title={a.title}
              >
                {a.icon}
                {a.label}
                {a.kbd && <span className="kbd" style={{ marginLeft: 2 }}>{a.kbd}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
