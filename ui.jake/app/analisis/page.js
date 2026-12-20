'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { Chess } from 'chess.js';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Board, EvalBar } from '@/components/Board';
import { AidsPanel } from '@/components/AidsPanel';
import { useBoardAids } from '@/lib/aids';
import { EvalPill } from '@/components/CoachCard';
import { Icon } from '@/components/Icon';
import { MoveList } from '@/components/MoveList';
import { San } from '@/components/San';
import { evalText } from '@/lib/format';
import { t } from '@/lib/i18n';

// Free analysis board: move pieces anywhere, and the server's Stockfish streams
// its top lines for whatever is on the board (POST /analysis/position, MultiPV).
// Entry points: blank board, ?fen=<position>, or ?game=<id>[&ply=N] to walk a
// stored game and branch off from any move ("explora desde aquí").
//
// The line is linear: moving while inside it truncates what follows — the
// classic analysis-board behavior. No variation tree in v1.

const START_FEN = new Chess().fen();
const fetcher = (path) => api(path);

function AnalysisBoard() {
  const params = useSearchParams();
  const gameId = params.get('game');

  const [baseFen, setBaseFen] = useState(() => {
    const f = params.get('fen');
    if (f) {
      try {
        new Chess(f);
        return f;
      } catch { /* fall through to the start position */ }
    }
    return START_FEN;
  });
  const [line, setLine] = useState([]); // [{ san, uci, fen }]
  const [index, setIndex] = useState(0); // 0 = base position, i = after line[i-1]
  const [flipped, setFlipped] = useState(false);
  const [control, setControl] = useState(false); // the # aids; pieces stay movable
  const aids = useBoardAids();
  const [fenInput, setFenInput] = useState('');
  const [engine, setEngine] = useState({ lines: [], end: null, loading: true });
  const seq = useRef(0);

  const currentFen = index === 0 ? baseFen : line[index - 1].fen;

  // Walk a stored game: preload its whole move list as the line.
  const { data: gameData } = useSWR(gameId ? `/games/${gameId}` : null, fetcher);
  useEffect(() => {
    if (!gameData?.game?.pgn) return;
    try {
      const c = new Chess();
      c.loadPgn(gameData.game.pgn);
      const history = c.history({ verbose: true });
      setBaseFen(history[0]?.before || START_FEN);
      setLine(history.map((m) => ({ san: m.san, uci: m.lan, fen: m.after })));
      const ply = Number(params.get('ply'));
      setIndex(Number.isInteger(ply) && ply >= 0 && ply <= history.length ? ply : history.length);
      if (gameData.game.user_color === 'black') setFlipped(true);
    } catch { /* bad PGN: leave the empty board */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameData]);

  // Ask the engine about the position on the board (debounced; stale replies
  // are dropped so fast scrubbing never paints old lines).
  useEffect(() => {
    const mySeq = ++seq.current;
    setEngine((e) => ({ ...e, loading: true }));
    const timer = setTimeout(async () => {
      try {
        const r = await api('/analysis/position', { method: 'POST', body: { fen: currentFen, multipv: 3 } });
        if (seq.current === mySeq) setEngine({ lines: r.lines, end: r.end, loading: false });
      } catch {
        if (seq.current === mySeq) setEngine({ lines: [], end: null, loading: false });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [currentFen]);

  const applyUci = useCallback((uci) => {
    const c = new Chess(currentFen);
    let mv;
    try {
      mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    } catch {
      return false;
    }
    setLine((l) => [...l.slice(0, index), { san: mv.san, uci, fen: c.fen() }]);
    setIndex(index + 1);
    return true;
  }, [currentFen, index]);

  function loadFen() {
    const f = fenInput.trim();
    try {
      new Chess(f);
    } catch {
      setFenInput('');
      return;
    }
    setBaseFen(f);
    setLine([]);
    setIndex(0);
    setFenInput('');
  }

  // Keyboard: step the line like the game viewer does.
  useEffect(() => {
    function onKey(e) {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(line.length, i + 1));
      if (e.key === 'Home') setIndex(0);
      if (e.key === 'End') setIndex(line.length);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [line.length]);

  const top = engine.lines[0] || null;
  const arrows = useMemo(
    () => (top?.uci && !engine.loading ? [[top.uci.slice(0, 2), top.uci.slice(2, 4), 'rgba(127, 184, 90, 0.85)']] : []),
    [top, engine.loading]
  );
  const sideToMove = currentFen.split(' ')[1];
  const last = index > 0 ? line[index - 1] : null;
  const evalNow = engine.end
    ? { cp: engine.end.reason === 'checkmate' ? null : 0, mate: engine.end.reason === 'checkmate' ? (engine.end.winner === 'w' ? 0.5 : -0.5) : null }
    : top ? { cp: top.cp, mate: top.mate } : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('Análisis')}</h1>
          <p className="page-sub">
            {t('Mueve las piezas como quieras: Stockfish te enseña sus tres mejores líneas en cada posición.')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={() => { setBaseFen(START_FEN); setLine([]); setIndex(0); }}>
            <Icon name="retry" /> {t('Posición inicial')}
          </button>
          <Link className="btn btn-primary" href={`/jugar?fen=${encodeURIComponent(currentFen)}&color=${sideToMove}`}>
            <Icon name="bot" /> {t('Jugar desde aquí')}
          </Link>
        </div>
      </div>

      <div className="split">
        <div className="board-col">
          <div style={{ display: 'flex', gap: 8 }}>
            {aids.eval && <EvalBar ev={evalNow} orientation={flipped ? 'black' : 'white'} enter />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <Board
                fen={currentFen}
                orientation={flipped ? 'black' : 'white'}
                movable="both"
                onMove={(uci) => applyUci(uci)}
                lastMove={last ? { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) } : null}
                arrows={arrows}
                aids={control ? aids : null}
              />
            </div>
          </div>
          <div className="controls">
            <button className="btn btn-icon nav-btn" onClick={() => setIndex(0)} disabled={index === 0} title={t('Inicio')}><Icon name="first" size={18} /></button>
            <button className="btn btn-icon nav-btn" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} title={t('Anterior (←)')}><Icon name="chevron-left" size={20} /></button>
            <button className="btn btn-icon nav-btn" onClick={() => setIndex((i) => Math.min(line.length, i + 1))} disabled={index >= line.length} title={t('Siguiente (→)')}><Icon name="chevron-right" size={20} /></button>
            <button className="btn btn-icon nav-btn" onClick={() => setIndex(line.length)} disabled={index >= line.length} title={t('Final de la partida')}><Icon name="last" size={18} /></button>
            <span style={{ flex: 1 }} />
            <button
              className="btn btn-icon nav-btn"
              onClick={() => setControl((v) => !v)}
              aria-pressed={control}
              title={t('Ayudas en el tablero: quién llega a cada casilla, colores, piezas en peligro')}
              style={control ? { background: 'var(--text-primary)', color: 'var(--bg)', borderColor: 'var(--text-primary)' } : undefined}
            >
              <Icon name="hash" size={17} />
            </button>
            <button className="btn btn-icon nav-btn" onClick={() => setFlipped((f) => !f)} title={t('Girar tablero')}><Icon name="flip" size={17} /></button>
          </div>
          {control && <AidsPanel aids={aids} orientation={flipped ? 'black' : 'white'} />}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div className="card">
            <div className="card-head">
              <span className="caption">{t('Líneas del motor')}</span>
              {engine.loading ? <span className="spinner" style={{ width: 13, height: 13 }} /> : <EvalPill ev={evalNow} />}
            </div>
            <div style={{ padding: '6px 8px 8px' }}>
              {engine.end ? (
                <p className="secondary" style={{ padding: 8, fontSize: 13.5 }}>
                  {engine.end.reason === 'checkmate' ? t('Fin de la partida: jaque mate.') : t('Fin de la partida: tablas.')}
                </p>
              ) : engine.lines.length === 0 && !engine.loading ? (
                <p className="muted" style={{ padding: 8, fontSize: 13 }}>{t('Sin respuesta del motor.')}</p>
              ) : (
                engine.lines.map((l, i) => (
                  <button
                    key={i}
                    onClick={() => l.uci && applyUci(l.uci)}
                    className="moment"
                    title={t('Jugar la primera jugada de esta línea')}
                    style={{ display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: '8px', borderRadius: 8, alignItems: 'baseline' }}
                  >
                    <span className="mono" style={{ fontWeight: 650, minWidth: 48, color: i === 0 ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                      {evalText(l)}
                    </span>
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)', overflow: 'hidden', display: 'flex', flexWrap: 'wrap', gap: '0 6px', maxHeight: 40 }}>
                      {l.pvSan.slice(0, 10).map((san, j) => <San key={j} san={san} />)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <span className="caption">{t('Tu línea')}</span>
              {gameId && gameData?.game && (
                <Link href={`/game/${gameId}`} className="muted" style={{ fontSize: 12.5 }}>{t('Volver a la revisión')}</Link>
              )}
            </div>
            <div style={{ padding: '10px 12px 12px' }}>
              {line.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>{t('Arrastra (o toca) una pieza para empezar.')}</p>
              ) : (
                <MoveList
                  moves={line.map((m, i) => ({ ply: i + 1, san: m.san }))}
                  index={index}
                  onSeek={(i) => setIndex(i)}
                  maxHeight={260}
                />
              )}
            </div>
          </div>

          <div className="card card-pad">
            <div className="caption" style={{ marginBottom: 8 }}>{t('Cargar posición (FEN)')}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input mono"
                style={{ flex: 1, fontSize: 12.5 }}
                placeholder="rnbqkbnr/pppppppp/8/8/…"
                value={fenInput}
                onChange={(e) => setFenInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadFen()}
              />
              <button className="btn" onClick={loadFen}>{t('Cargar')}</button>
            </div>
          </div>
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
        <Suspense fallback={<div className="center-pad"><div className="spinner" /></div>}>
          <AnalysisBoard />
        </Suspense>
      </div>
    </RequireAuth>
  );
}
