'use client';

import { useMemo, useRef, useState } from 'react';
import { winPct, evalText, CLASS_META } from '@/lib/format';
import { San } from './San';
import { t } from '@/lib/i18n';

// Advantage chart (the classic review graph): White's win probability per
// position as a light area growing from the bottom — the eval bar tipped on
// its side. Polarity is carried by light/dark (CVD-safe by construction), so
// no legend. Decisive moves get a dot in their class color (the tooltip names
// them). Hover = crosshair + readout; click/drag = jump to that move.

const W = 640;
const H = 120;
const MARK = new Set(['brilliant', 'great', 'mistake', 'miss', 'blunder']);

export function EvalGraph({ evals, moves, index, onSeek, height = 84 }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const [dragging, setDragging] = useState(false);

  const pts = useMemo(
    () => evals.map((ev, i) => ({
      x: evals.length > 1 ? (i / (evals.length - 1)) * W : 0,
      y: H - (winPct(ev) / 100) * H,
    })),
    [evals]
  );

  const areaPath = useMemo(() => {
    if (!pts.length) return '';
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return `${line} L${W},${H} L0,${H} Z`;
  }, [pts]);

  const marks = useMemo(
    () => moves.map((m, i) => ({ m, p: pts[i + 1] })).filter(({ m, p }) => p && MARK.has(m.class)),
    [moves, pts]
  );

  function indexFromEvent(e) {
    const rect = ref.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    return Math.max(0, Math.min(evals.length - 1, Math.round((x / W) * (evals.length - 1))));
  }

  const shown = hover ?? index;
  const shownMove = shown > 0 ? moves[shown - 1] : null;
  const pctX = (i) => (pts[i] ? (pts[i].x / W) * 100 : 0);

  return (
    <div>
      <div style={{ position: 'relative', height, borderRadius: 8, overflow: 'hidden', boxShadow: 'inset 0 0 0 1px var(--border)' }}>
        <svg
          ref={ref}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          style={{ display: 'block', width: '100%', height: '100%', cursor: 'pointer', touchAction: 'pan-y' }}
          onPointerMove={(e) => {
            const i = indexFromEvent(e);
            setHover(i);
            if (dragging) onSeek(i);
          }}
          onPointerLeave={() => { setHover(null); setDragging(false); }}
          onPointerDown={(e) => { setDragging(true); onSeek(indexFromEvent(e)); }}
          onPointerUp={() => setDragging(false)}
        >
          <rect x="0" y="0" width={W} height={H} fill="#26262b" />
          <path d={areaPath} fill="#e4e4e1" />
          <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(127,127,135,0.55)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="3 3" />
          {pts[index] && (
            <line x1={pts[index].x} y1="0" x2={pts[index].x} y2={H} stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          )}
          {hover != null && hover !== index && pts[hover] && (
            <line x1={pts[hover].x} y1="0" x2={pts[hover].x} y2={H} stroke="rgba(160,160,170,0.7)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {/* Dots in HTML so they stay round on the stretched chart */}
        {marks.map(({ m, p }) => (
          <span
            key={m.ply}
            aria-hidden
            style={{
              position: 'absolute',
              left: `${(p.x / W) * 100}%`,
              top: `${(p.y / H) * 100}%`,
              width: 9,
              height: 9,
              marginLeft: -4.5,
              marginTop: -4.5,
              borderRadius: '50%',
              background: `var(${CLASS_META[m.class].cssVar})`,
              boxShadow: '0 0 0 2px #26262b',
              pointerEvents: 'none',
              opacity: m.ply === index ? 1 : 0.95,
              transform: m.ply === index ? 'scale(1.35)' : 'none',
              transition: 'transform 120ms ease',
            }}
          />
        ))}
        {hover != null && (
          <span
            style={{
              position: 'absolute',
              top: 6,
              left: `clamp(4px, calc(${pctX(hover)}% - 40px), calc(100% - 84px))`,
              width: 80,
              textAlign: 'center',
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              background: 'rgba(17,17,19,0.92)',
              color: 'var(--text-primary)',
              borderRadius: 5,
              padding: '2px 0',
              pointerEvents: 'none',
              boxShadow: '0 0 0 1px var(--border-strong)',
            }}
          >
            {evalText(evals[hover])}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 6, fontSize: 12, color: 'var(--text-muted)', minHeight: 18 }}>
        <span>
          {shownMove ? (
            <>
              {Math.ceil(shownMove.ply / 2)}{shownMove.color === 'w' ? '.' : '…'} <San san={shownMove.san} />
              {shownMove.class && (
                <span style={{ marginLeft: 6, color: `var(${CLASS_META[shownMove.class]?.cssVar})` }}>
                  {CLASS_META[shownMove.class]?.label}
                </span>
              )}
            </>
          ) : (
            t('Posición inicial')
          )}
        </span>
        <span className="mono" style={{ color: 'var(--text-secondary)' }}>{evalText(evals[shown])}</span>
      </div>
    </div>
  );
}
