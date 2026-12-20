'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Chess } from 'chess.js';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Board } from '@/components/Board';
import { San } from '@/components/San';
import { ProgressTabs } from '@/components/ProgressTabs';
import { RESULT_LABEL, TIME_CLASS, timeAgo } from '@/lib/format';
import { t } from '@/lib/i18n';

// Opening explorer over the user's OWN games (GET /openings/tree): walk the
// moves you actually play, split by color, and see how each one scores for
// you. No theory book — the stats are your repertoire's track record. The
// "líneas que pierden puntos" card surfaces where to spend study time.

const START_FEN = new Chess().fen();
const fetcher = (path) => api(path);

function Explorer() {
  const [color, setColor] = useState('white');
  const [path, setPath] = useState([]); // [{ san, uci, fen }]
  const currentFen = path.length ? path[path.length - 1].fen : START_FEN;

  const { data, isLoading } = useSWR(
    `/openings/tree?color=${color}&fen=${encodeURIComponent(currentFen)}`,
    fetcher
  );
  const { data: linesData } = useSWR(`/openings/lines?color=${color}`, fetcher);

  function push(uci) {
    const c = new Chess(currentFen);
    let mv;
    try {
      mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    } catch {
      return false;
    }
    setPath((p) => [...p, { san: mv.san, uci, fen: c.fen() }]);
    return true;
  }

  function jumpToLine(sans) {
    const c = new Chess();
    const next = [];
    for (const san of sans) {
      try {
        const mv = c.move(san);
        next.push({ san: mv.san, uci: mv.lan, fen: c.fen() });
      } catch {
        break;
      }
    }
    setPath(next);
  }

  function switchColor(next) {
    setColor(next);
    setPath([]); // the other color is a different tree
  }

  const moves = data?.moves ?? [];
  const maxN = useMemo(() => Math.max(1, ...moves.map((m) => m.n)), [moves]);

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <div className="tabs">
          {[['white', 'Con blancas'], ['black', 'Con negras']].map(([key, label]) => (
            <button key={key} className={color === key ? 'active' : ''} onClick={() => switchColor(key)}>
              {t(label)}
            </button>
          ))}
        </div>
        {data && (
          <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
            {color === 'white' ? t('{n} partidas con blancas', { n: data.totalGames }) : t('{n} partidas con negras', { n: data.totalGames })}
          </span>
        )}
      </div>

      <div className="split">
        <div className="board-col">
          <Board
            fen={currentFen}
            orientation={color}
            movable="both"
            onMove={(uci) => push(uci)}
            lastMove={path.length ? { from: path[path.length - 1].uci.slice(0, 2), to: path[path.length - 1].uci.slice(2, 4) } : null}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>
            <button className="chip" onClick={() => setPath([])} style={{ cursor: 'pointer', opacity: path.length === 0 ? 1 : 0.7 }}>
              {t('inicio')}
            </button>
            {path.map((m, i) => (
              <button
                key={i}
                className="chip"
                onClick={() => setPath(path.slice(0, i + 1))}
                style={{ cursor: 'pointer', opacity: i === path.length - 1 ? 1 : 0.7, outline: i === path.length - 1 ? '1px solid var(--accent)' : 'none' }}
              >
                {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}<San san={m.san} />
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {path.length > 0 && (
              <button className="btn btn-sm" onClick={() => setPath(path.slice(0, -1))}>← {t('Atrás')}</button>
            )}
            <Link className="btn btn-sm" href={`/analisis?fen=${encodeURIComponent(currentFen)}`}>{t('Analizar posición')}</Link>
            <Link className="btn btn-sm" href={`/jugar?fen=${encodeURIComponent(currentFen)}&color=${color === 'white' ? 'w' : 'b'}`}>
              {t('Jugar desde aquí')}
            </Link>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div className="card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 8 }}>
              {t('QUÉ SE JUGÓ AQUÍ')}
            </div>
            {isLoading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}><div className="spinner" /></div>
            ) : moves.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                {t('No tienes partidas que pasen por esta posición.')}
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <tbody>
                  {moves.map((m) => (
                    <tr
                      key={m.uci}
                      onClick={() => push(m.uci)}
                      style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}
                    >
                      <td style={{ padding: '7px 8px 7px 0', width: 64 }}><San san={m.san} /></td>
                      <td style={{ width: '34%' }}>
                        {/* frequency bar + W-D-L strip: how often, how it goes */}
                        <div style={{ height: 4, borderRadius: 2, background: 'var(--surface-2)' }}>
                          <div style={{ height: '100%', borderRadius: 2, width: `${(m.n / maxN) * 100}%`, background: 'var(--accent)' }} />
                        </div>
                        <div style={{ display: 'flex', gap: 2, height: 4, marginTop: 3, borderRadius: 2, overflow: 'hidden' }}>
                          {m.win > 0 && <span style={{ flex: m.win, background: 'var(--win)' }} />}
                          {m.draw > 0 && <span style={{ flex: m.draw, background: 'var(--draw)' }} />}
                          {m.loss > 0 && <span style={{ flex: m.loss, background: 'var(--loss)' }} />}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{m.n}</td>
                      <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{m.score} %</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {moves.length > 0 && (
              <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>
                {t('jugada · frecuencia y V-T-D · partidas · puntuación')}
              </div>
            )}
          </div>

          {data?.games?.length > 0 && (
            <div className="card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 8 }}>
                {t('TUS PARTIDAS POR AQUÍ')}
              </div>
              {data.games.map((g) => (
                <Link
                  key={g.id}
                  href={`/game/${g.id}`}
                  style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '5px 0', borderTop: '1px solid var(--border)', fontSize: 13 }}
                >
                  <span style={{ color: g.result === 'win' ? 'var(--win)' : g.result === 'loss' ? 'var(--loss)' : 'var(--draw)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                    {(RESULT_LABEL[g.result] || '·')[0]}
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>vs {g.opponent}</span>
                  <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 12, whiteSpace: 'nowrap' }}>
                    {TIME_CLASS[g.timeClass] || g.timeClass} · {timeAgo(g.endTime)}
                  </span>
                </Link>
              ))}
            </div>
          )}

          {linesData?.lines?.length > 0 && (
            <div className="card" style={{ padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 8 }}>
                {t('LÍNEAS QUE TE CUESTAN PUNTOS')}
              </div>
              {linesData.lines.slice(0, 6).map((l, i) => (
                <button
                  key={i}
                  onClick={() => jumpToLine(l.sans)}
                  style={{
                    display: 'flex',
                    gap: 8,
                    width: '100%',
                    textAlign: 'left',
                    alignItems: 'baseline',
                    padding: '6px 0',
                    background: 'none',
                    border: 'none',
                    borderTop: '1px solid var(--border)',
                    cursor: 'pointer',
                    color: 'var(--text-primary)',
                    fontSize: 12.5,
                  }}
                >
                  <span style={{ fontFamily: 'var(--font-mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {l.sans.map((s, j) => (j % 2 === 0 ? `${Math.floor(j / 2) + 1}.${s}` : s)).join(' ')}
                  </span>
                  <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{t('{n} p.', { n: l.n })}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: l.score < 50 ? 'var(--loss)' : 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {l.score} %
                  </span>
                </button>
              ))}
              <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-muted)' }}>
                {t('Tus líneas más repetidas con peor puntuación. Toca una para verla en el tablero.')}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <ProgressTabs active="aperturas" sub={t('El árbol de lo que juegas tú, y cómo te va con cada jugada.')} />
        <Explorer />
      </div>
    </RequireAuth>
  );
}
