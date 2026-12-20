'use client';

import { useEffect, useRef, useState } from 'react';
import { ClassIcon } from './ClassIcon';
import { Icon } from './Icon';
import { Prose, San } from './San';
import { evalText, winPct } from '@/lib/format';
import { COACH, MascotAvatar, moodForClass } from './mascots';
import { t } from '@/lib/i18n';

// The coach bubble at the top of the review panel. Purely presentational:
// the page decides what to say for each mode (a move of the game, a line
// being shown, a move the user tried) and this lays it out the same way:
//
//   [Tic-Tac] [badge] title                         [eval]
//   body sentences…
//   ┌ better box: the engine move, why, its line ──── [Ver] ┐
//   [actions]
//
// Text comes from lib/coach.js with ⟦SAN⟧ marks (Prose renders figurines).
//
// The one talking is Tic-Tac, the coach mascot (components/mascots): its face
// follows the move's class (happy on a good one, sad on a blunder) unless
// `mood` says otherwise, and it jumps when the title changes.
//
// The review puts the card in a slot of FIXED height (.coach-slot,
// 2026-12-01: the text changing height every move made everything under it go
// up and down). So the card is three stacked parts — the head, the middle that
// scrolls when it doesn't fit (ScrollFade), and the buttons at the foot — and
// the text always starts, and the buttons always sit, in the same place.

export function EvalPill({ ev }) {
  if (!ev) return null;
  const white = winPct(ev) >= 50;
  return <span className={`eval-pill ${white ? 'w' : 'b'}`}>{evalText(ev)}</span>;
}

// A clickable move sequence: "12. ♘f3 ♗g4 13. h3". `startPly` is the ply of
// the first move (1-based); `at` highlights the move shown on the board.
export function LineMoves({ sans, startPly, at = null, onPick, max = 14 }) {
  const shown = sans.slice(0, max);
  return (
    <div className="line">
      {shown.map((san, i) => {
        const ply = startPly + i;
        const white = ply % 2 === 1;
        const num = white ? `${Math.ceil(ply / 2)}.` : i === 0 ? `${Math.ceil(ply / 2)}…` : null;
        return (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {num && <span className="mono" style={{ color: 'var(--text-faint)', fontSize: 11.5 }}>{num}</span>}
            <button className={at === i + 1 ? 'on' : ''} onClick={onPick ? () => onPick(i + 1) : undefined} disabled={!onPick}>
              <San san={san} />
            </button>
          </span>
        );
      })}
      {sans.length > max && <span>…</span>}
    </div>
  );
}

// A box that scrolls when its content doesn't fit, with a fade at the edge
// that still has more, back at the top whenever `resetKey` changes (a new move
// starts reading from its first line).
export function ScrollFade({ resetKey, className = '', children }) {
  const ref = useRef(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    el.scrollTop = 0;
    const check = () => setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener('scroll', check, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', check); };
  }, [resetKey]);
  return (
    <div ref={ref} className={`scroll-fade ${more ? 'more' : ''} ${className}`}>
      <div className="scroll-fade-in">{children}</div>
    </div>
  );
}

// `scrollKey`: what resets the scroll. An action marked `exit` (leave the line /
// the try) becomes the ✕ of the head — at the end of a row of buttons it was the
// first to be cut on a phone.
export function CoachCard({ cls, icon, title, body = [], ev, better, children, actions = [], note, mood = null, scrollKey }) {
  const lines = body.filter(Boolean);
  const exit = actions.find((a) => a && a.exit);
  return (
    <div className="coach">
      <div className="coach-head">
        {/* Tic-Tac stands in for the old generic icon; a move keeps its class
            badge, tucked into the mascot's corner. `icon` only tunes the face:
            'search' = it's looking at something. */}
        <span className="coach-who" aria-hidden="true">
          <MascotAvatar id={COACH} mood={mood || (icon === 'search' ? 'think' : moodForClass(cls))} size={44} jumpKey={title} />
          {cls && <span className="coach-who-badge"><ClassIcon cls={cls} size={19} /></span>}
        </span>
        <div className="coach-title" style={{ flex: 1, minWidth: 0 }}>
          <Prose text={title} />
        </div>
        <EvalPill ev={ev} />
        <ExitButton action={exit} />
      </div>

      <ScrollFade className="coach-scroll" resetKey={scrollKey ?? title}>
        {lines.length > 0 && (
          <div className="coach-text" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {lines.map((line, i) => (
              <p key={i}><Prose text={line} /></p>
            ))}
          </div>
        )}

        {better && (
          <div className="coach-better">
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <ClassIcon cls="best" size={18} style={{ marginTop: 1 }} />
              <div className="coach-text" style={{ flex: 1, color: 'var(--text-primary)' }}>
                <Prose text={better.text} />
              </div>
              {better.onShow && (
                <button className="btn btn-sm" onClick={better.onShow} title={t('Ver la línea en el tablero')}>
                  <Icon name="play" size={13} /> Ver
                </button>
              )}
            </div>
            {better.sans?.length > 1 && <LineMoves sans={better.sans} startPly={better.startPly} onPick={better.onPick} max={10} />}
          </div>
        )}

        {children}

        {note && <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>{note}</div>}
      </ScrollFade>

      <Actions actions={exit ? actions.filter((a) => a !== exit) : actions} className="coach-actions" />
    </div>
  );
}

export function ExitButton({ action }) {
  if (!action) return null;
  return (
    <button className="btn btn-sm btn-icon btn-ghost coach-exit" onClick={action.onClick} title={action.label} aria-label={action.label}>
      <Icon name="x" size={16} />
    </button>
  );
}

// The card's buttons: [{ label, icon, onClick, primary?, ghost?, disabled?, title?, key?, dup? }]
// (falsy entries are skipped, so a page can write `cond && {…}`). `dup`: the
// phone's bottom bar already does it (stepping a line), so a phone hides it.
export function Actions({ actions = [], className = '', size = 'sm' }) {
  const list = actions.filter(Boolean);
  if (!list.length) return null;
  return (
    <div className={className}>
      {list.map((a) => (
        <button
          key={a.key || a.label}
          className={`btn ${size === 'sm' ? 'btn-sm' : ''} ${a.primary ? 'btn-primary' : ''} ${a.ghost ? 'btn-ghost' : ''} ${a.dup ? 'act-dup' : ''}`}
          onClick={a.onClick}
          disabled={a.disabled}
          title={a.title}
        >
          {a.icon && <Icon name={a.icon} size={14} />}
          <span className="btn-label">{a.label}</span>
        </button>
      ))}
    </div>
  );
}
