'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { isBuiltinSet, pieceUrl, usePieceSet } from '@/lib/pieces';
import { localeOf, t, tp } from '@/lib/i18n';

// The small pictures of the puzzle history: a static board thumbnail, the
// rating curve and the activity calendar. Plain SVG, no chart library.

// ── MiniBoard ───────────────────────────────────────────────────────────────

const FILES = 'abcdefgh';

export function MiniBoard({ fen, size = 64, flip = false, mark = null, fluid = false }) {
  const set = usePieceSet();
  const icons = isBuiltinSet(set) ? 'merida' : set;
  const cells = useMemo(() => {
    const out = [];
    const rows = (fen || '8/8/8/8/8/8/8/8').split(' ')[0].split('/');
    rows.forEach((row, r) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { f += Number(ch); continue; }
        const code = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
        out.push({ r, f, code });
        f++;
      }
    });
    return out;
  }, [fen]);
  const s = size / 8;
  const at = (r, f) => (flip ? { x: (7 - f) * s, y: (7 - r) * s } : { x: f * s, y: r * s });
  const markSq = mark ? { f: FILES.indexOf(mark[0]), r: 8 - Number(mark[1]) } : null;
  return (
    <svg width={fluid ? '100%' : size} height={fluid ? undefined : size} viewBox={`0 0 ${size} ${size}`} className="mini-board" aria-hidden style={fluid ? { display: 'block' } : undefined}>
      {Array.from({ length: 64 }, (_, i) => {
        const r = Math.floor(i / 8);
        const f = i % 8;
        const { x, y } = at(r, f);
        return <rect key={i} x={x} y={y} width={s} height={s} fill={(r + f) % 2 ? 'var(--board-dark)' : 'var(--board-light)'} />;
      })}
      {markSq && (() => { const { x, y } = at(markSq.r, markSq.f); return <rect x={x} y={y} width={s} height={s} fill="var(--board-hl)" />; })()}
      {cells.map(({ r, f, code }) => {
        const { x, y } = at(r, f);
        return <image key={`${r}${f}`} href={pieceUrl(icons, code)} x={x} y={y} width={s} height={s} />;
      })}
    </svg>
  );
}

// ── Rating curve ────────────────────────────────────────────────────────────

const RANGES = [
  ['7d', '7 días', 7 * 86400], // labels: keys for t()
  ['30d', '30 días', 30 * 86400],
  ['all', 'Todo', Infinity],
];

export function RatingChart({ history, height = 170 }) {
  const [range, setRange] = useState('all');
  const [hover, setHover] = useState(null);
  const box = useRef(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    if (!box.current) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const pts = useMemo(() => {
    const span = RANGES.find((r) => r[0] === range)[2];
    const since = Date.now() / 1000 - span;
    return history.filter((h) => h.t >= since);
  }, [history, range]);

  const W = width;
  const H = height;
  const pad = { l: 36, r: 10, t: 12, b: 22 };
  if (pts.length < 2) {
    return (
      <div className="pz-chart-empty" ref={box}>
        {history.length < 2 ? t('Resuelve unos cuantos puzles y aquí verás cómo sube tu rating.') : t('Nada en este periodo.')}
        <RangeTabs range={range} setRange={setRange} />
      </div>
    );
  }
  const lo = Math.min(...pts.map((p) => p.r));
  const hi = Math.max(...pts.map((p) => p.r));
  const span = Math.max(40, hi - lo);
  const y0 = Math.floor((lo - span * 0.12) / 10) * 10;
  const y1 = Math.ceil((hi + span * 0.12) / 10) * 10;
  // x by attempt order, not by time: a burst of 30 puzzles in one evening
  // is the interesting part and would collapse into a dot on a time axis.
  const x = (i) => pad.l + (i / (pts.length - 1)) * (W - pad.l - pad.r);
  const y = (r) => pad.t + (1 - (r - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.r).toFixed(1)}`).join(' ');
  const area = `${d} L${x(pts.length - 1)} ${H - pad.b} L${x(0)} ${H - pad.b} Z`;
  const ticks = 4;
  const step = Math.max(10, Math.round((y1 - y0) / ticks / 10) * 10);
  const yt = [];
  for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) yt.push(v);
  const fmt = (ts) => new Date(ts * 1000).toLocaleDateString(localeOf(), { day: 'numeric', month: 'short' });
  const h = hover != null ? pts[hover] : null;

  return (
    <div className="pz-chart" ref={box}>
      <div className="pz-chart-head">
        <div>
          <span className="mono" style={{ fontSize: 20, fontWeight: 650 }}>{pts[pts.length - 1].r}</span>
          <span className={`pz-delta ${pts[pts.length - 1].r - pts[0].r >= 0 ? 'up' : 'down'}`}>
            {pts[pts.length - 1].r - pts[0].r >= 0 ? '+' : ''}{pts[pts.length - 1].r - pts[0].r}
          </span>
        </div>
        <RangeTabs range={range} setRange={setRange} />
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        className="pz-chart-svg"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (pts.length - 1));
          setHover(Math.max(0, Math.min(pts.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id="pzfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {yt.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--border)" />
            <text x={pad.l - 6} y={y(v) + 3.5} textAnchor="end" className="pz-axis">{v}</text>
          </g>
        ))}
        <text x={pad.l} y={H - 6} className="pz-axis">{fmt(pts[0].t)}</text>
        <text x={W - pad.r} y={H - 6} textAnchor="end" className="pz-axis">{fmt(pts[pts.length - 1].t)}</text>
        <path d={area} fill="url(#pzfill)" />
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--border-strong)" />
            <circle cx={x(hover)} cy={y(h.r)} r="4" fill="var(--accent)" stroke="var(--bg)" strokeWidth="2" />
            <g transform={`translate(${Math.min(x(hover) + 8, W - 112)} ${pad.t})`}>
              <rect width="104" height="34" rx="6" fill="var(--surface-3)" stroke="var(--border-strong)" />
              <text x="8" y="14" className="pz-tip-v">{h.r}</text>
              <text x="8" y="27" className="pz-tip-l">{t('{date} · puzle {n}', { date: fmt(h.t), n: history.indexOf(h) + 1 })}</text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}

function RangeTabs({ range, setRange }) {
  return (
    <div className="tabs tabs-sm">
      {RANGES.map(([k, label]) => (
        <button key={k} className={range === k ? 'active' : ''} onClick={() => setRange(k)}>{t(label)}</button>
      ))}
    </div>
  );
}

// ── Activity calendar ───────────────────────────────────────────────────────

// 26 weeks × 7 days, Monday on top, like a contributions graph: the shade is
// how many puzzles, the dot marks a day with all of them clean.
export function ActivityCalendar({ days, today }) {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const end = new Date(`${today}T12:00:00`);
  const dow = (end.getDay() + 6) % 7; // Monday = 0
  const weeks = 26;
  const first = new Date(end.getTime() - ((weeks - 1) * 7 + dow) * 864e5);
  const cols = [];
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(first.getTime() + (w * 7 + d) * 864e5);
      const key = date.toISOString().slice(0, 10);
      col.push({ key, future: date > end, v: byDay.get(key) });
    }
    cols.push(col);
  }
  const level = (n) => (!n ? 0 : n < 3 ? 1 : n < 8 ? 2 : n < 15 ? 3 : 4);
  const months = [];
  cols.forEach((c, i) => {
    const m = new Date(`${c[0].key}T12:00:00`).getMonth();
    if (i === 0 || m !== new Date(`${cols[i - 1][0].key}T12:00:00`).getMonth()) {
      months.push({ i, label: new Date(`${c[0].key}T12:00:00`).toLocaleDateString(localeOf(), { month: 'short' }) });
    }
  });
  const total = days.reduce((a, d) => a + d.n, 0);
  const active = days.filter((d) => d.n > 0).length;
  return (
    <div className="pz-cal">
      <div className="pz-cal-months" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 15px))` }}>
        {months.map((m) => <span key={m.i} style={{ gridColumn: m.i + 1 }}>{m.label}</span>)}
      </div>
      <div className="pz-cal-grid" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 15px))` }}>
        {cols.map((c, i) => (
          <div key={i} className="pz-cal-col">
            {c.map((d) => (
              <span
                key={d.key}
                className={`pz-cal-cell l${level(d.v?.n)}${d.future ? ' future' : ''}`}
                title={d.v ? t('{date}: {n} puzles, {clean} a la primera', { date: new Date(`${d.key}T12:00:00`).toLocaleDateString(localeOf(), { day: 'numeric', month: 'long' }), n: d.v.n, clean: d.v.clean }) : d.key}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="pz-cal-foot">
        <span>{tp(active, '{total} puzles en {n} día', '{total} puzles en {n} días', { total })}</span>
        <span className="pz-cal-key">{t('Menos')} {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`pz-cal-cell l${l}`} />)} {t('Más')}</span>
      </div>
    </div>
  );
}
