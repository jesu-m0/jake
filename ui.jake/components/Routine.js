'use client';

import { useEffect, useState } from 'react';
import { Prose } from './San';
import { t } from '@/lib/i18n';

// «Antes de mover» (lib/routine.js): the four questions, top to bottom, each
// with its light — green nothing to worry about, orange look here, and the
// third one green when there's something to win. In 'ask' the answers stay
// folded until you tap the question (the habit is asking it yourself first);
// 'tell' opens them all. Tapping one also rings its squares on the board
// (onMarks). Folds back on every new position.
export function Routine({ items, ask = true, onMarks, posKey }) {
  const [open, setOpen] = useState(() => new Set());
  useEffect(() => { setOpen(new Set()); onMarks?.(null); }, [posKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (it) => {
    const next = new Set(open);
    if (next.has(it.id)) next.delete(it.id);
    else next.add(it.id);
    setOpen(next);
    // The board shows the squares of the last question opened.
    onMarks?.(next.has(it.id) && Object.keys(it.marks).length ? it.marks : null);
  };
  return (
    <div className="card routine">
      <div className="routine-head">{t('Antes de mover')}</div>
      <ol>
        {items.map((it, i) => {
          const shown = !ask || open.has(it.id);
          const light = it.id === 'safe' ? 'info' : it.good ? 'good' : it.ok ? 'ok' : 'warn';
          return (
            <li key={it.id} className={`routine-item ${light}${shown ? ' open' : ''}`}>
              <button type="button" onClick={() => toggle(it)} aria-expanded={shown}>
                <span className="n">{i + 1}</span>
                <span className="q">{it.q}</span>
                <span className="light" aria-hidden />
              </button>
              {shown && (
                <div className="a">
                  {it.says.map((say, j) => <p key={j}><Prose text={say} /></p>)}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
