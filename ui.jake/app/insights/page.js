'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { ProgressTabs } from '@/components/ProgressTabs';
import { PHASE_META, TIME_CLASS, timeAgo } from '@/lib/format';
import { t, tp } from '@/lib/i18n';

// Insights — the chess.com-Diamond-style progress dashboard, from the server's
// own data (GET /insights). House chart style throughout: stretched SVG with no
// text inside, HTML labels, scrub for exact values, a stat-tile headline that
// carries the takeaway (see StatsPanel.js, the original of the pattern).

const fetcher = (path) => api(path);
const W = 640;
const H = 120;

// One-series scrubbable line, StatsPanel's AccuracyTrend generalized: any
// series of { value, sub } points plus a headline the parent computes.
function TrendCard({ title, headline, delta, deltaGoodWhenDown = false, points, formatValue = (v) => v }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);

  if (points.length < 2) return null;
  const vals = points.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const pad = (hi - lo) * 0.1 || 1;
  const yMin = lo - pad;
  const yMax = hi + pad;
  const y = (v) => H - ((v - yMin) / (yMax - yMin)) * H;
  const pts = points.map((p, i) => ({
    x: points.length > 1 ? (i / (points.length - 1)) * W : W / 2,
    y: y(p.value),
    p,
  }));

  function indexFromEvent(e) {
    const rect = ref.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    return Math.max(0, Math.min(pts.length - 1, Math.round((x / W) * (pts.length - 1))));
  }

  const shown = hover != null ? pts[hover].p : null;
  const deltaGood = delta != null && (deltaGoodWhenDown ? delta <= 0 : delta >= 0);

  return (
    <div className="card" style={{ padding: 14 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
        <span className="caption">{title}</span>
        <span className="mono" style={{ fontSize: 22, fontWeight: 650 }}>{headline}</span>
        {delta != null && (
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: deltaGood ? 'var(--win)' : 'var(--loss)' }}>
            {delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}
          </span>
        )}
      </div>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        style={{ display: 'block', width: '100%', height: 100, cursor: 'crosshair', touchAction: 'none' }}
        onPointerMove={(e) => setHover(indexFromEvent(e))}
        onPointerLeave={() => setHover(null)}
      >
        <polyline
          points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={hover === i ? 5 : 3.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
        ))}
        {hover != null && <line x1={pts[hover].x} y1="0" x2={pts[hover].x} y2={H} stroke="rgba(237,242,234,0.45)" strokeWidth="1" />}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12.5, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', minHeight: 18 }}>
        <span>{shown ? shown.sub : tp(points.length, '{n} partida', '{n} partidas')}</span>
        {shown && <span style={{ color: 'var(--text-primary)' }}>{formatValue(shown.value)}</span>}
      </div>
    </div>
  );
}

// W-D-L strip + score, the Openings-table pattern (color plus numbers, never
// color alone).
function ResultRow({ label, win, draw, loss }) {
  const n = win + draw + loss;
  if (n === 0) return null;
  const score = Math.round(((win + draw / 2) / n) * 100);
  return (
    <tr style={{ borderTop: '1px solid var(--border)' }}>
      <td style={{ padding: '6px 8px 6px 0', width: '40%' }}>
        <div>{t(label)}</div>
        <div style={{ display: 'flex', gap: 2, height: 4, marginTop: 3, borderRadius: 2, overflow: 'hidden', maxWidth: 120 }}>
          {win > 0 && <span style={{ flex: win, background: 'var(--win)' }} />}
          {draw > 0 && <span style={{ flex: draw, background: 'var(--draw)' }} />}
          {loss > 0 && <span style={{ flex: loss, background: 'var(--loss)' }} />}
        </div>
      </td>
      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{n}</td>
      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{win}-{draw}-{loss}</td>
      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{score} %</td>
    </tr>
  );
}

function StatTable({ title, children, footer }) {
  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="caption" style={{ marginBottom: 8 }}>{title}</div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <tbody>{children}</tbody>
      </table>
      {footer && <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>{footer}</div>}
    </div>
  );
}

const DAYPARTS = [
  { id: 'morning', label: 'Mañana (6–12h)', from: 6, to: 12 }, // labels: keys for t()
  { id: 'afternoon', label: 'Tarde (12–19h)', from: 12, to: 19 },
  { id: 'evening', label: 'Noche (19–24h)', from: 19, to: 24 },
  { id: 'night', label: 'Madrugada (0–6h)', from: 0, to: 6 },
];

function Insights() {
  const [timeClass, setTimeClass] = useState('all');
  const query = timeClass === 'all' ? '/insights' : `/insights?time_class=${timeClass}`;
  const { data, error, isLoading } = useSWR(query, fetcher);

  const computed = useMemo(() => {
    if (!data) return null;
    const games = data.games;

    // ELO series needs ONE time class to mean anything; on "Todas" chart the
    // most-played one and say so.
    let ratingClass = timeClass;
    if (timeClass === 'all') {
      const byClass = new Map();
      for (const g of games) byClass.set(g.timeClass, (byClass.get(g.timeClass) || 0) + 1);
      ratingClass = [...byClass.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    }
    const ratingPoints = games
      .filter((g) => g.timeClass === ratingClass && g.rating != null && g.rated)
      .map((g) => ({ value: g.rating, sub: timeAgo(g.endTime) }));

    // Blunder trend: rolling mean (window 10) over analyzed games.
    const analyzed = games.filter((g) => g.blunder != null);
    const WINDOW = 10;
    const errPoints = analyzed.map((g, i) => {
      const win = analyzed.slice(Math.max(0, i - WINDOW + 1), i + 1);
      const mean = win.reduce((a, b) => a + b.blunder + b.mistake, 0) / win.length;
      return { value: Math.round(mean * 100) / 100, sub: timeAgo(g.endTime) };
    });
    const errRecent = errPoints.length ? errPoints[errPoints.length - 1].value : null;
    const errPrev = errPoints.length > WINDOW ? errPoints[errPoints.length - 1 - WINDOW].value : null;

    const byColor = { white: { win: 0, draw: 0, loss: 0 }, black: { win: 0, draw: 0, loss: 0 } };
    const byPart = Object.fromEntries(DAYPARTS.map((p) => [p.id, { win: 0, draw: 0, loss: 0 }]));
    for (const g of games) {
      if (byColor[g.color]) byColor[g.color][g.result] += 1;
      const hour = new Date(g.endTime * 1000).getHours(); // browser TZ — the player's clock
      const part = DAYPARTS.find((p) => hour >= p.from && hour < p.to);
      if (part) byPart[part.id][g.result] += 1;
    }

    return { ratingClass, ratingPoints, errPoints, errRecent, errPrev, byColor, byPart, analyzedCount: analyzed.length };
  }, [data, timeClass]);

  if (error) {
    return (
      <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
        {error.message}
        <div style={{ marginTop: 12 }}><Link className="btn btn-sm" href="/">{t('Volver')}</Link></div>
      </div>
    );
  }
  if (isLoading || !data || !computed) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><div className="spinner" /></div>;
  }

  const { ratingPoints, errPoints } = computed;
  const lastRating = ratingPoints.length ? ratingPoints[ratingPoints.length - 1].value : null;
  const ratingDelta = ratingPoints.length > 10 ? lastRating - ratingPoints[ratingPoints.length - 11].value : null;

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <div className="tabs">
          {[['all', 'Todas'], ['rapid', 'Rápidas'], ['blitz', 'Blitz'], ['bullet', 'Bullet'], ['daily', 'Diarias'], ['bot', 'vs bot']].map(([key, label]) => (
            <button key={key} className={timeClass === key ? 'active' : ''} onClick={() => setTimeClass(key)}>
              {t(label)}
            </button>
          ))}
        </div>
        <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
          {t('{n} partidas · {a} analizadas', { n: data.games.length, a: data.analyzedCount })}
        </span>
      </div>

      {data.games.length < 2 ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
          {t('Aún no hay suficientes partidas aquí. Juega (o sincroniza) y vuelve.')}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
          {ratingPoints.length >= 2 && (
            <TrendCard
              title={timeClass === 'all'
                ? t('ELO · {tc} (tu ritmo más jugado)', { tc: TIME_CLASS[computed.ratingClass] || computed.ratingClass })
                : `ELO · ${TIME_CLASS[computed.ratingClass] || computed.ratingClass}`}
              headline={lastRating}
              delta={ratingDelta}
              points={ratingPoints}
            />
          )}
          {errPoints.length >= 2 && (
            <TrendCard
              title={t('ERRORES GRAVES + ERRORES / PARTIDA')}
              headline={computed.errRecent?.toFixed(2)}
              delta={computed.errPrev != null ? computed.errRecent - computed.errPrev : null}
              deltaGoodWhenDown
              points={errPoints}
              formatValue={(v) => v.toFixed(2)}
            />
          )}

          <StatTable title={t('POR FASE DE LA PARTIDA')} footer={t('precisión · errores?? / errores? · tiempo medio por jugada')}>
            {Object.entries(data.phases).map(([id, p]) => (
              <tr key={id} style={{ borderTop: '1px solid var(--border)' }}>
                <td style={{ padding: '6px 8px 6px 0' }}>
                  <div>{PHASE_META[id]}</div>
                  {p.acc != null && (
                    <div style={{ height: 4, marginTop: 3, borderRadius: 2, background: 'var(--surface-2)', maxWidth: 120 }}>
                      <div style={{ height: '100%', borderRadius: 2, width: `${p.acc}%`, background: 'var(--accent)' }} />
                    </div>
                  )}
                </td>
                <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{p.acc ?? '—'}</td>
                <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                  <span style={{ color: 'var(--class-blunder)' }}>{p.blunder}??</span>{' '}
                  <span style={{ color: 'var(--class-mistake)' }}>{p.mistake}?</span>
                </td>
                <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                  {p.avgSpent != null ? `${p.avgSpent} s` : '—'}
                </td>
              </tr>
            ))}
          </StatTable>

          <StatTable title={t('APUROS DE TIEMPO')} footer={t('jugadas con ese reloj · errores graves (tasa)')}>
            {data.clockBuckets.map((b) => {
              const rate = b.moves > 0 ? ((b.blunder / b.moves) * 100).toFixed(1) : null;
              return (
                <tr key={b.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={{ padding: '6px 8px 6px 0' }}>{b.label}</td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{b.moves}</td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--class-blunder)' }}>{b.blunder}??</td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{rate != null ? `${rate} %` : '—'}</td>
                </tr>
              );
            })}
          </StatTable>

          <StatTable title={t('POR COLOR')} footer={t('partidas · V-T-D · puntuación')}>
            <ResultRow label={t('Con blancas')} {...computed.byColor.white} />
            <ResultRow label={t('Con negras')} {...computed.byColor.black} />
          </StatTable>

          <StatTable title={t('POR HORA DEL DÍA')} footer={t('partidas · V-T-D · puntuación')}>
            {DAYPARTS.map((p) => (
              <ResultRow key={p.id} label={p.label} {...computed.byPart[p.id]} />
            ))}
          </StatTable>
        </div>
      )}
    </>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <ProgressTabs active="insights" sub={t('Cómo evoluciona tu juego: rating, errores, fases y reloj.')} />
        <Insights />
      </div>
    </RequireAuth>
  );
}
