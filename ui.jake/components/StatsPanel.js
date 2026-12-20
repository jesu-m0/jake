'use client';

import { useMemo, useRef, useState } from 'react';
import { timeAgo, RESULT_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';

// "Am I getting better?" on the dashboard, from the games already loaded: the
// recent accuracy (mean of the last 10 analyzed, delta vs the 10 before), the
// record, and the accuracy trend as a thin scrubbable line — stretched SVG, no
// text inside it, readout in HTML underneath (the house chart style).

const W = 640;
const H = 100;

function Trend({ analyzed }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const vals = analyzed.map((g) => g.user_accuracy);
  const yMin = Math.max(0, Math.min(50, Math.floor(Math.min(...vals) / 10) * 10));
  const y = (v) => H - 6 - ((v - yMin) / (100 - yMin)) * (H - 12);
  const pts = analyzed.map((g, i) => ({ x: analyzed.length > 1 ? (i / (analyzed.length - 1)) * W : W / 2, y: y(g.user_accuracy), g }));
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${path} L${W},${H} L0,${H} Z`;

  function idx(e) {
    const r = ref.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    return Math.max(0, Math.min(pts.length - 1, Math.round((x / W) * (pts.length - 1))));
  }
  const shown = hover != null ? pts[hover].g : null;

  return (
    <div style={{ minWidth: 0, flex: '1 1 260px' }}>
      <div style={{ position: 'relative', height: 76 }}>
        <svg
          ref={ref}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          style={{ display: 'block', width: '100%', height: '100%', cursor: 'crosshair', touchAction: 'pan-y' }}
          onPointerMove={(e) => setHover(idx(e))}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="acc-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[60, 80].filter((v) => v > yMin).map((v) => (
            <line key={v} x1="0" y1={y(v)} x2={W} y2={y(v)} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="2 4" />
          ))}
          <path d={area} fill="url(#acc-fill)" />
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {hover != null && <line x1={pts[hover].x} y1="0" x2={pts[hover].x} y2={H} stroke="var(--text-faint)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {hover != null && (
          <span
            aria-hidden
            style={{
              position: 'absolute', left: `${(pts[hover].x / W) * 100}%`, top: `${(pts[hover].y / H) * 100}%`,
              width: 8, height: 8, margin: '-4px 0 0 -4px', borderRadius: '50%', background: 'var(--accent)',
              boxShadow: '0 0 0 2px var(--surface)', pointerEvents: 'none',
            }}
          />
        )}
      </div>
      <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginTop: 4, minHeight: 16 }}>
        <span>{shown ? `${timeAgo(shown.end_time)} · vs ${shown.user_color === 'white' ? shown.black_username : shown.white_username}` : t('Precisión en tus {n} partidas analizadas', { n: analyzed.length })}</span>
        {shown && (
          <span className="mono" style={{ color: 'var(--text-primary)' }}>
            {shown.user_accuracy.toFixed(1)} · {RESULT_LABEL[shown.user_result] || '—'}
          </span>
        )}
      </div>
    </div>
  );
}

export function StatsPanel({ games }) {
  const analyzed = useMemo(() => games.filter((g) => g.user_accuracy != null).slice().reverse(), [games]);
  const record = useMemo(() => {
    const r = { win: 0, loss: 0, draw: 0 };
    for (const g of games) if (r[g.user_result] != null) r[g.user_result] += 1;
    return r;
  }, [games]);

  if (analyzed.length < 2) return null;

  const vals = analyzed.map((g) => g.user_accuracy);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const recent = vals.slice(-10);
  const prev = vals.slice(-20, -10);
  const delta = prev.length >= 5 ? mean(recent) - mean(prev) : null;

  return (
    <div className="card" style={{ padding: 16, marginBottom: 16, display: 'flex', gap: 24, alignItems: 'stretch', flexWrap: 'wrap' }}>
      <div className="stat" style={{ minWidth: 120 }}>
        <span className="caption">{t('Precisión · últimas {n}', { n: recent.length })}</span>
        <span className="value">
          {mean(recent).toFixed(1)}
          {delta != null && (
            <span className="mono" style={{ fontSize: 12.5, fontWeight: 500, marginLeft: 8, color: delta >= 0 ? 'var(--win)' : 'var(--loss)' }}>
              {delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}
            </span>
          )}
        </span>
      </div>
      <div className="stat" style={{ minWidth: 120 }}>
        <span className="caption">{t('Resultados')}</span>
        <span className="value" style={{ display: 'flex', gap: 10, fontSize: 20 }}>
          <span style={{ color: 'var(--win)' }} title={t('Victorias')}>{record.win}<small style={{ fontSize: 11, marginLeft: 2, color: 'var(--text-muted)' }}>{RESULT_LABEL.win[0]}</small></span>
          <span style={{ color: 'var(--loss)' }} title={t('Derrotas')}>{record.loss}<small style={{ fontSize: 11, marginLeft: 2, color: 'var(--text-muted)' }}>{RESULT_LABEL.loss[0]}</small></span>
          <span style={{ color: 'var(--draw)' }} title={t('Tablas')}>{record.draw}<small style={{ fontSize: 11, marginLeft: 2, color: 'var(--text-muted)' }}>{RESULT_LABEL.draw[0]}</small></span>
        </span>
      </div>
      <Trend analyzed={analyzed} />
    </div>
  );
}
