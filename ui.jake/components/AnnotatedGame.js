'use client';

import { Fragment, useEffect, useRef } from 'react';
import { ClassIcon } from './ClassIcon';
import { Prose, San } from './San';
import { CLASS_META, LOUD_CLASSES } from '@/lib/format';

// «Comentada» (lib/reviewUi.js): the game the way a chess book prints it — the
// moves in numbered rows, and after a move worth a word, Tic-Tac's comment
// right there between the rows. Every comment is on the page at once, so it
// reads like a story and nothing changes size from one move to the next: only
// the light on the current move (and its comment) moves, and the list scrolls
// itself — never the page — to keep it in view.

// The moves that get a comment: the ones the review shouts about, minus the
// plain «Mejor» (most moves of a good game; the bar on top covers them).
export const NOTE_CLASSES = new Set([...LOUD_CLASSES].filter((c) => c !== 'best'));

const moveLabel = (m) => `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '…'} ⟦${m.san}⟧`;

function Note({ m, c, on, onSeek }) {
  const meta = CLASS_META[m.class];
  const lines = (c.body || []).filter(Boolean);
  return (
    <button
      type="button"
      className={`ann-note ${on ? 'on' : ''}`}
      style={{ '--c': meta ? `var(${meta.cssVar})` : 'var(--border-strong)' }}
      onClick={() => onSeek(m.ply)}
      data-note={m.ply}
    >
      <span className="ann-note-head">
        <ClassIcon cls={m.class} size={16} />
        <b><Prose text={moveLabel(m)} /></b>
        {meta && <span style={{ color: 'var(--c)', fontWeight: 600 }}>{meta.label}</span>}
      </span>
      {lines.length > 0 && (
        <span className="ann-note-text">
          {lines.map((t, i) => <Fragment key={i}><Prose text={t} />{i < lines.length - 1 ? ' ' : ''}</Fragment>)}
        </span>
      )}
      {c.better && <span className="ann-note-better"><Prose text={c.better.text} /></span>}
    </button>
  );
}

// moves: the replay's [{ ply, color, san, class? }]; comments: { [ply]: coach }
export function AnnotatedGame({ moves, comments, index, onSeek }) {
  const ref = useRef(null);

  // Keep the current move — and its comment, if it has one — in view, scrolling
  // only the list (scrollIntoView would drag the page and the sticky board).
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    if (index === 0) { box.scrollTop = 0; return; }
    const mv = box.querySelector(`[data-ply="${index}"]`);
    if (!mv) return;
    const note = box.querySelector(`[data-note="${index}"]`);
    const b = box.getBoundingClientRect();
    const top = mv.getBoundingClientRect().top;
    const bottom = (note || mv).getBoundingClientRect().bottom;
    if (top < b.top + 4 || bottom > b.bottom - 4) {
      // Not (all) in view: put the row a little under the top edge, so what
      // comes next shows below it.
      box.scrollTop += top - b.top - Math.min(48, b.height * 0.15);
    }
  }, [index]);

  const rows = [];
  for (let i = 0; i < moves.length; i += 2) rows.push({ n: i / 2 + 1, w: moves[i], b: moves[i + 1] || null });

  return (
    <div className="ann" ref={ref}>
      {rows.map((r) => (
        <Fragment key={r.n}>
          <div className="ann-row">
            <span className="num">{r.n}</span>
            {[r.w, r.b].map((m, k) => (m ? (
              <span
                key={k}
                className={`mv ${index === m.ply ? 'current' : ''}`}
                data-ply={m.ply}
                role="button"
                tabIndex={-1}
                onClick={() => onSeek(m.ply)}
              >
                {m.class && LOUD_CLASSES.has(m.class) ? <ClassIcon cls={m.class} size={15} /> : m.class ? <span style={{ width: 15, flex: 'none' }} /> : null}
                <San san={m.san} />
              </span>
            ) : <span key={k} />))}
          </div>
          {[r.w, r.b].filter((m) => m && comments[m.ply]).map((m) => (
            <Note key={m.ply} m={m} c={comments[m.ply]} on={index === m.ply} onSeek={onSeek} />
          ))}
        </Fragment>
      ))}
    </div>
  );
}
