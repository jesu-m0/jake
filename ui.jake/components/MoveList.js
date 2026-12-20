'use client';

import { useEffect, useRef } from 'react';
import { ClassIcon } from './ClassIcon';
import { San } from './San';
import { LOUD_CLASSES, spentText } from '@/lib/format';

// Numbered move list. Notable classifications (best and better, every error)
// carry their round badge; quiet ones (excellent/good/book) stay plain so the
// eye goes to what matters. Click to jump; the current move stays in view.

function Move({ m, isCurrent, onClick, spent }) {
  const ref = useRef(null);
  // Keep the current move visible, scrolling ONLY the list — never the page
  // (scrollIntoView bubbles to the window and yanks the board away on mobile).
  useEffect(() => {
    if (!isCurrent || !ref.current) return;
    const el = ref.current;
    const box = el.closest('.movelist');
    if (!box) return;
    const elRect = el.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    if (elRect.top < boxRect.top + 4) box.scrollTop -= boxRect.top - elRect.top + 4;
    else if (elRect.bottom > boxRect.bottom - 4) box.scrollTop += elRect.bottom - boxRect.bottom + 4;
  }, [isCurrent]);

  const loud = m.class && LOUD_CLASSES.has(m.class);
  return (
    <span ref={ref} className={`mv ${isCurrent ? 'current' : ''}`} onClick={onClick} role="button" tabIndex={-1}>
      {loud ? <ClassIcon cls={m.class} size={15} /> : m.class ? <span style={{ width: 15, flex: 'none' }} /> : null}
      <San san={m.san} />
      {spent != null && <span className="time">{spentText(spent)}</span>}
    </span>
  );
}

// moves: [{ ply, san, class? }]; spentByPly: { [ply]: seconds } (optional)
export function MoveList({ moves, index, onSeek, maxHeight = 320, spentByPly = null, style }) {
  const rows = [];
  for (let i = 0; i < moves.length; i += 2) rows.push({ n: i / 2 + 1, w: moves[i], b: moves[i + 1] || null });

  return (
    <div className="movelist" style={{ maxHeight, ...style }}>
      {rows.map((r) => (
        <div key={r.n} style={{ display: 'contents' }}>
          <span className="num">{r.n}</span>
          <Move m={r.w} isCurrent={index === r.w.ply} onClick={() => onSeek(r.w.ply)} spent={spentByPly?.[r.w.ply]} />
          {r.b ? (
            <Move m={r.b} isCurrent={index === r.b.ply} onClick={() => onSeek(r.b.ply)} spent={spentByPly?.[r.b.ply]} />
          ) : (
            <span />
          )}
        </div>
      ))}
    </div>
  );
}
