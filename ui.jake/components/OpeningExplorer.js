'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Chess } from 'chess.js';
import { api } from '@/lib/api';
import { Board } from './Board';
import { Icon } from './Icon';
import { San } from './San';
import { RESULT_LABEL, countText, evalText, winPct, TIME_CLASS, timeAgo } from '@/lib/format';
import { t, tmap, tp } from '@/lib/i18n';

// "Explorar": what to play in the position you're reviewing, answered by two
// sources that take turns depending on how far into the game you are.
//
//   ⚙ Motor  — Stockfish's best moves HERE. Works in every position, in or out
//              of theory, so it is always on top and never empty.
//   📖 Libro — what humans actually played: Maestros / Online (Lichess, via the
//              API /explorer) and Mías (your own games, /openings/tree).
//
// Why both: in the opening the engine can't choose for you (it scores half a
// dozen moves within a fifth of a pawn) but the book can — it tells you which
// of those equal moves people actually meet. Out of theory the book is empty
// and the engine is all there is. So the book SHRINKS to a one-line note when
// nothing reaches the position, and the engine strip expands to fill the panel.
//
// The two also cross-check each other: a book move that is in the engine's top
// list gets a ✓, which is what stops "most played" from reading as "best" — the
// trap that made a thin sample actively misleading before.

// (the board is the shared components/Board)

const fetcher = (path) => api(path);

const BOOKS = tmap([
  ['masters', 'Maestros'],
  ['lichess', 'Online'],
  ['mine', 'Mías'],
]);

const BOOK_NOTE = tmap({
  masters: 'Partidas de maestros (sobre el tablero).',
  lichess: 'Partidas online clasificadas (1400+, blitz/rápida/clásica).',
  mine: 'Solo tus partidas sincronizadas de chess.com.',
});

const ENGINE_LINES = 5; // asked for; the strip shows fewer while the book has data
const ENGINE_COMPACT = 3;
const ENGINE_MOVETIME_MS = 1500;
const ENGINE_DEBOUNCE_MS = 300; // clicking through a line shouldn't fire a search per step
const LOW_SAMPLE = 20; // below this the book's percentages are noise, not information
const SAME_CP = 30; // a third of a pawn: below it, two moves are the same move in practice

// "12." before White's move, "12…" before Black's — read off the FEN, so it
// stays right whatever move the review was sitting on.
function movePrefix(fen) {
  const [, turn, , , , fullmove] = fen.split(' ');
  const n = Number(fullmove) || 1;
  return turn === 'w' ? `${n}.` : `${n}…`;
}

// Whole percentages that add up to exactly 100 (the draws slice absorbs the
// rounding: it's the middle band and the least-read of the three).
function shares({ white, draws, black, total }) {
  if (!total) return { w: 0, d: 0, b: 0 };
  const w = Math.round((white / total) * 100);
  const b = Math.round((black / total) * 100);
  return { w, d: Math.max(0, 100 - w - b), b };
}

// The user's own tree (win/draw/loss from THEIR side) in the same shape as the
// world books (white/draws/black), so one row renderer serves all three.
function fromOwnGames(raw, color) {
  if (!raw) return null;
  const moves = (raw.moves || []).map((m) => ({
    uci: m.uci,
    san: m.san,
    white: color === 'white' ? m.win : m.loss,
    draws: m.draw,
    black: color === 'white' ? m.loss : m.win,
    total: m.n,
    averageRating: null,
  }));
  return {
    db: 'mine',
    opening: null,
    total: moves.reduce((s, m) => s + m.total, 0),
    moves,
    topGames: [],
    games: raw.games || [],
  };
}

// Stockfish's top moves for `fen`. Debounced (walking a line fast shouldn't
// queue a search per step) and sequence-guarded (a slow answer for a position
// we already left must never paint over the current one). Previous lines are
// kept while a new search runs, dimmed, so the strip never blinks empty.
function useEngine(fen) {
  const [state, setState] = useState({ lines: [], end: null, legalMoves: 0, loading: true, failed: false });
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    // Keep the old lines (dimmed) but drop `end`: carrying a stale "checkmate"
    // into a position that isn't one would be a flat-out lie for ~2 s.
    setState((s) => ({ ...s, loading: true, failed: false, end: null }));
    const timer = setTimeout(async () => {
      try {
        const r = await api('/analysis/position', {
          method: 'POST',
          body: { fen, multipv: ENGINE_LINES, movetimeMs: ENGINE_MOVETIME_MS },
        });
        if (seq.current !== mine) return;
        setState({
          lines: r.lines || [],
          end: r.end || null,
          legalMoves: r.legalMoves || 0,
          loading: false,
          failed: false,
        });
      } catch {
        if (seq.current !== mine) return;
        setState({ lines: [], end: null, legalMoves: 0, loading: false, failed: true });
      }
    }, ENGINE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [fen]);

  return state;
}

function ResultBar({ row }) {
  const { w, d, b } = shares(row);
  const seg = [
    { pct: w, bg: '#E9EAE2', fg: '#1A1F19' },
    { pct: d, bg: '#8B949E', fg: '#15181C' },
    { pct: b, bg: '#3B434C', fg: '#E6EAE4' },
  ];
  return (
    <div
      title={`Blancas ${w} % · Tablas ${d} % · Negras ${b} %`}
      style={{
        display: 'flex',
        height: 18,
        borderRadius: 4,
        overflow: 'hidden',
        border: '1px solid var(--border)',
        fontFamily: 'var(--font-mono)',
        fontSize: 10.5,
        fontWeight: 700,
      }}
    >
      {seg.map((s, i) =>
        s.pct > 0 ? (
          <span
            key={i}
            style={{
              width: `${s.pct}%`,
              background: s.bg,
              color: s.fg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {s.pct >= 14 ? `${s.pct}%` : ''}
          </span>
        ) : null
      )}
    </div>
  );
}

// One engine move: the move itself, its evaluation, and how the line continues.
function EngineRow({ line, rank, tag, prefix, expanded, isGameMove, onPlay }) {
  const san = line.pvSan?.[0];
  if (!san) return null;
  const rest = line.pvSan.slice(1, expanded ? 11 : 7).join(' ');
  const best = rank === 0;
  const pct = Math.round(winPct(line));

  return (
    <button
      onClick={() => line.uci && onPlay(line.uci)}
      title={`${san} · blancas ${pct} % · pulsa ${rank + 1}`}
      style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: 9,
        width: '100%',
        textAlign: 'left',
        padding: '7px 6px',
        background: best ? 'var(--accent-faint)' : 'none',
        border: 'none',
        borderTop: rank > 0 ? '1px solid var(--border)' : 'none',
        borderRadius: best ? 6 : 0,
        cursor: 'pointer',
        color: 'var(--text-primary)',
        minWidth: 0,
      }}
    >
      <span style={{ fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap', flexShrink: 0 }}>
        <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>{prefix}</span>{' '}
        <San san={san} style={{ color: best ? 'var(--class-best)' : 'var(--text-primary)' }} />
        {isGameMove && (
          <span style={{ color: 'var(--accent-bright)', fontSize: 11, marginLeft: 5 }} title={t('La jugada de la partida')}>
            ●
          </span>
        )}
      </span>
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 12.5,
          fontWeight: 700,
          minWidth: 42,
          textAlign: 'right',
          flexShrink: 0,
          color: best ? 'var(--class-best)' : 'var(--text-secondary)',
        }}
      >
        {evalText(line)}
      </span>
      {tag && (
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            padding: '2px 6px',
            borderRadius: 4,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            background: best ? 'var(--accent-subtle)' : 'var(--surface-2)',
            color: best ? 'var(--accent-bright)' : 'var(--text-muted)',
          }}
        >
          {tag}
        </span>
      )}
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 12,
          color: 'var(--text-muted)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          minWidth: 0,
        }}
      >
        {rest}
      </span>
    </button>
  );
}

export function OpeningExplorer({
  startFen, // position the review was sitting on
  startLabel, // "12. Nf3" / "Inicio" — the crumb that returns to it
  playedUci, // the move actually played in the game from startFen
  userColor, // 'white' | 'black' — whose repertoire the "Mías" book shows
  orientation: initialOrientation,
  onClose,
}) {
  const [db, setDb] = useState('masters');
  const [line, setLine] = useState([]); // [{ san, uci, fen }] walked inside the explorer
  const [orientation, setOrientation] = useState(initialOrientation || 'white');
  const [showAllEngine, setShowAllEngine] = useState(false);

  const fen = line.length ? line[line.length - 1].fen : startFen;
  const lastMove = line.length ? line[line.length - 1] : null;
  const playPath = line.map((m) => m.uci).join(',');

  // The world books take root FEN + the moves played from it (that's how the
  // opening gets named); our own tree just takes the position.
  const key =
    db === 'mine'
      ? `/openings/tree?color=${userColor}&fen=${encodeURIComponent(fen)}`
      : `/explorer?db=${db}&fen=${encodeURIComponent(startFen)}${playPath ? `&play=${playPath}` : ''}`;

  const { data: raw, error } = useSWR(key, fetcher, {
    keepPreviousData: true, // walking the tree shouldn't flash a spinner
    revalidateOnFocus: false,
    dedupingInterval: 60000,
    shouldRetryOnError: false,
  });

  // keepPreviousData can hand us the answer of the book we just switched away
  // from, whose rows have a different shape. `totalGames` only exists in our own
  // tree's payload, so it tells the two apart; a mismatch means "still loading".
  const data = useMemo(() => {
    if (!raw) return null;
    const isOwnBook = raw.totalGames !== undefined;
    if (db === 'mine') return isOwnBook ? fromOwnGames(raw, userColor) : null;
    return isOwnBook ? null : raw;
  }, [db, raw, userColor]);

  const engine = useEngine(fen);

  // A new base position (the review moved) starts the line over.
  useEffect(() => setLine([]), [startFen]);

  const moves = data?.moves ?? [];
  const prefix = movePrefix(fen);
  // The move actually played in the game — only meaningful at the position the
  // review was sitting on, before we walked anywhere.
  const gameUci = line.length === 0 ? playedUci : null;

  // Book state drives the whole layout: with nothing to show it collapses to a
  // note and the engine takes the panel.
  const bookLoaded = !!data && !error;
  const bookEmpty = bookLoaded && moves.length === 0;
  const bookThin = bookLoaded && data.total > 0 && data.total < LOW_SAMPLE;
  const engineExpanded = bookEmpty || !!error || showAllEngine;
  const shownLines = engine.lines.slice(0, engineExpanded ? ENGINE_LINES : ENGINE_COMPACT);

  // How far each move is from the best one, from the MOVER's point of view —
  // evals are White-positive, so for Black "better" means a smaller number and
  // the subtraction flips. Anything inside a third of a pawn is the same move in
  // practice, and saying so out loud is the point: in the opening half the list
  // ties, which is exactly when the book below — not the engine — decides.
  const engineTags = useMemo(() => {
    const ls = engine.lines;
    if (!ls.length) return [];
    const best = ls[0];
    const whiteToMove = fen.split(' ')[1] === 'w';
    return ls.map((l, i) => {
      if (i === 0) return t('mejor');
      if (l.mate != null || best.mate != null) return null; // mate doesn't tie
      const loss = whiteToMove ? best.cp - l.cp : l.cp - best.cp;
      return loss <= SAME_CP ? t('casi igual') : null;
    });
  }, [engine.lines, fen]);

  // uci -> rank, for the ✓ on book rows. Only meaningful when the engine had
  // more moves to choose from than it reported: if every legal move is in the
  // list, being "in the top 5" says nothing at all.
  const engineRank = useMemo(() => {
    const m = new Map();
    if (engine.legalMoves > engine.lines.length) {
      engine.lines.forEach((l, i) => {
        if (l.uci) m.set(l.uci, i);
      });
    }
    return m;
  }, [engine.legalMoves, engine.lines]);

  // The book's most-played move, when the engine would pick something else.
  // This is the whole point of showing both: "most played" is a popularity
  // count, and on a thin sample it can quietly recommend a bad move.
  const engineDisagrees =
    engineRank.size > 0 && moves.length > 1 && moves[0]?.uci && !engineRank.has(moves[0].uci)
      ? engine.lines[0]?.pvSan?.[0] || null
      : null;

  function playMove(uci) {
    const c = new Chess(fen);
    let mv;
    try {
      mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    } catch {
      return false;
    }
    setLine((l) => [...l, { san: mv.san, uci: mv.lan, fen: c.fen() }]);
    return true;
  }

  const back = () => setLine((l) => l.slice(0, -1));

  useEffect(() => {
    function onKey(e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        back();
      } else if (e.key === 'f') {
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      } else if (e.key >= '1' && e.key <= '5') {
        // Play the nth engine move — the fastest way to walk the best line.
        const l = engine.lines[Number(e.key) - 1];
        if (l?.uci) {
          e.preventDefault();
          playMove(l.uci);
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, engine.lines, fen]);

  return (
    <>
      {/* ── Board side ── */}
      <div className="review-board">
        <Board
          fen={fen}
          orientation={orientation}
          movable="both"
          onMove={(uci) => playMove(uci)}
          lastMove={lastMove ? { from: lastMove.uci.slice(0, 2), to: lastMove.uci.slice(2, 4) } : null}
        />

      {/* Breadcrumb: where we came from, plus every move added in the explorer */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>
          <button
            className="chip"
            onClick={() => setLine([])}
            style={{ opacity: line.length === 0 ? 1 : 0.7 }}
            title={t('Volver a la posición de la partida')}
          >
            {startLabel}
          </button>
          {line.map((m, i) => (
            <button
              key={i}
              className="chip"
              onClick={() => setLine(line.slice(0, i + 1))}
              style={{ opacity: i === line.length - 1 ? 1 : 0.7, outline: i === line.length - 1 ? '1px solid var(--accent)' : 'none' }}
            >
              <San san={m.san} />
            </button>
          ))}
        </div>

        <div className="controls">
          <button className="btn btn-sm" onClick={back} disabled={line.length === 0} title={t('Deshacer jugada (←)')}><Icon name="chevron-left" /> {t('Atrás')}</button>
          <Link className="btn btn-sm" href={`/analisis?fen=${encodeURIComponent(fen)}`}><Icon name="search" /> {t('Analizar')}</Link>
          <Link className="btn btn-sm" href={`/jugar?fen=${encodeURIComponent(fen)}&color=${fen.split(' ')[1]}`}><Icon name="bot" /> {t('Jugar')}</Link>
          <button
            className="btn btn-sm btn-icon"
            style={{ marginLeft: 'auto' }}
            onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
            title={t('Girar tablero (f)')}
          >
            <Icon name="flip" />
          </button>
        </div>
      </div>

      {/* ── Explorer side ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        {/* ⚙ Engine — always first, always answers, whatever the position. */}
        <div className="card" style={{ padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="search" size={14} /> {t('Motor')}</span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('las mejores jugadas aquí')}</span>
            {engine.loading && <div className="spinner" style={{ width: 13, height: 13 }} />}
            <button
              className="btn btn-sm btn-ghost"
              onClick={onClose}
              title={t('Cerrar y volver a la revisión (Esc)')}
              aria-label={t('Cerrar el explorador')}
              style={{ marginLeft: 'auto', fontSize: 16, lineHeight: 1, padding: '4px 8px' }}
            >
              ✕
            </button>
          </div>

          {engine.end ? (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {engine.end.reason === 'checkmate' ? t('Se acabó la partida aquí: jaque mate.') : t('Se acabó la partida aquí: tablas.')}
            </div>
          ) : engine.failed ? (
            <div style={{ fontSize: 13, color: 'var(--class-inaccuracy)' }}>
              {t('El motor no ha respondido. Puede estar ocupado analizando partidas; vuelve a abrir en un momento.')}
            </div>
          ) : shownLines.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 14 }}>
              <div className="spinner" />
            </div>
          ) : (
            <div style={{ opacity: engine.loading ? 0.5 : 1, transition: 'opacity 120ms' }}>
              {shownLines.map((l, i) => (
                <EngineRow
                  key={l.uci || i}
                  line={l}
                  rank={i}
                  tag={engineTags[i]}
                  prefix={prefix}
                  expanded={engineExpanded}
                  isGameMove={!!gameUci && l.uci === gameUci}
                  onPlay={playMove}
                />
              ))}
              {!engineExpanded && engine.lines.length > shownLines.length && (
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => setShowAllEngine(true)}
                  style={{ marginTop: 4, fontSize: 12 }}
                >
                  {tp(engine.lines.length - shownLines.length, '+ {n} jugada más', '+ {n} jugadas más')}
                </button>
              )}
            </div>
          )}

          <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
            {t('Ventaja tras la jugada:')} <b>+</b> {t('favorece a blancas,')} <b>−</b> {t('a negras.')}
            {shownLines.length > 1 && <> {t('Pulsa')} <b>1</b>–<b>{shownLines.length}</b> {t('para seguir una línea.')}</>}
          </div>
        </div>

        {/* 📖 Book — what people play. Collapses to a note when it has nothing. */}
        <div className="card" style={{ padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="book" size={14} /> {t('Libro')}</span>
            <div className="tabs" style={{ marginLeft: 'auto' }}>
              {BOOKS.map(([bookKey, label]) => (
                <button key={bookKey} className={db === bookKey ? 'active' : ''} onClick={() => setDb(bookKey)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Position header: opening name (world books) + sample size */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {data?.opening ? `${data.opening.eco} · ${data.opening.name}` : BOOK_NOTE[db]}
            </span>
            <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--text-muted)' }}>
              {data && !bookEmpty ? tp(data.total, '{count} partida', '{count} partidas', { count: countText(data.total) }) : ''}
            </span>
          </div>

          {error ? (
            <div style={{ fontSize: 13, color: 'var(--class-inaccuracy)' }}>
              {error.message}
              {db !== 'mine' && (
                <div style={{ marginTop: 8 }}>
                  <button className="btn btn-sm" onClick={() => setDb('mine')}>{t('Ver tus partidas')}</button>
                </div>
              )}
            </div>
          ) : !data ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}><div className="spinner" /></div>
          ) : bookEmpty ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              <b style={{ color: 'var(--text-secondary)' }}>{t('Fuera del libro.')}</b> {t('Ninguna partida de esta base llega a la posición, así que aquí manda el motor.')}
              {db === 'masters' && ` ${t('Prueba con «Online», que llega mucho más lejos.')}`}
            </div>
          ) : (
            <>
              {bookThin && (
                <div
                  style={{
                    fontSize: 12.5,
                    color: 'var(--class-inaccuracy)',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: '6px 9px',
                    marginBottom: 8,
                  }}
                >
                  {db === 'mine'
                    ? tp(data.total, 'Solo has llegado aquí {count} vez: muy poco para sacar conclusiones.', 'Solo has llegado aquí {count} veces: muy poco para sacar conclusiones.', { count: countText(data.total) })
                    : tp(data.total, 'Solo {count} partida llega aquí: los porcentajes son casualidad, no teoría.', 'Solo {count} partidas llegan aquí: los porcentajes son casualidad, no teoría.', { count: countText(data.total) })}{' '}
                  {t('Fíjate en el motor.')}
                </div>
              )}

              <div style={{ maxHeight: 340, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <tbody>
                    {moves.map((m) => {
                      const rank = engineRank.get(m.uci);
                      const approved = rank !== undefined;
                      return (
                        <tr
                          key={m.uci}
                          onClick={() => playMove(m.uci)}
                          title={`${tp(m.total, '{count} partida', '{count} partidas', { count: countText(m.total) })}${m.averageRating ? ` · ${t('elo medio {n}', { n: m.averageRating })}` : ''}`}
                          style={{
                            borderTop: '1px solid var(--border)',
                            cursor: 'pointer',
                            background: m.uci === gameUci ? 'var(--accent-faint)' : undefined,
                          }}
                        >
                          <td style={{ padding: '6px 8px 6px 0', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{prefix}</span>{' '}
                            <San san={m.san} />
                            {approved && (
                              <span
                                style={{
                                  color: rank === 0 ? 'var(--class-best)' : 'var(--class-good)',
                                  fontSize: 11.5,
                                  marginLeft: 5,
                                  fontWeight: 700,
                                }}
                                title={rank === 0 ? t('La mejor según el motor') : t('El motor también la aprueba')}
                              >
                                ✓
                              </span>
                            )}
                            {m.uci === gameUci && (
                              <span style={{ color: 'var(--accent-bright)', fontSize: 11, marginLeft: 5 }} title={t('La jugada de la partida')}>●</span>
                            )}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            {countText(m.total)}
                          </td>
                          <td style={{ padding: '6px 0 6px 4px', width: '44%' }}>
                            <ResultBar row={m} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {engineDisagrees && (
                <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  {db === 'mine' ? t('La que más juegas es') : t('La más jugada es')}{' '}
                  <San san={moves[0].san} />{t(', pero el motor prefiere')}{' '}
                  <b style={{ fontFamily: 'var(--font-mono)', color: 'var(--class-best)' }}>{engineDisagrees}</b>.
                </div>
              )}

              <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
                {t('Jugada · partidas · resultado (blancas / tablas / negras).')} <b style={{ color: 'var(--class-best)' }}>✓</b> {t('= el motor también la aprueba. Toca una jugada para seguir la línea; arrastra una pieza para salirte del libro.')}
              </div>
            </>
          )}
        </div>

        {/* Masters/online: the famous games through here. Own book: yours. */}
        {data?.topGames?.length > 0 && (
          <div className="card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 8 }}>
              {t('PARTIDAS DESTACADAS')}
            </div>
            {data.topGames.map((g) => (
              <a
                key={g.id}
                href={`https://lichess.org/${g.id}`}
                target="_blank"
                rel="noreferrer"
                style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '5px 0', borderTop: '1px solid var(--border)', fontSize: 12.5 }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {g.white.name} – {g.black.name}
                </span>
                <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {g.winner === 'white' ? '1–0' : g.winner === 'black' ? '0–1' : '½–½'}
                  {g.year ? ` · ${g.year}` : ''}
                </span>
              </a>
            ))}
          </div>
        )}

        {db === 'mine' && data?.games?.length > 0 && (
          <div className="card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 8 }}>
              {t('TUS PARTIDAS POR AQUÍ')}
            </div>
            {data.games.map((g) => (
              <Link
                key={g.id}
                href={`/game/${g.id}`}
                style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '5px 0', borderTop: '1px solid var(--border)', fontSize: 12.5 }}
              >
                <span style={{ color: g.result === 'win' ? 'var(--win)' : g.result === 'loss' ? 'var(--loss)' : 'var(--draw)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                  {(RESULT_LABEL[g.result] || '·')[0]}
                </span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>vs {g.opponent}</span>
                <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {TIME_CLASS[g.timeClass] || g.timeClass} · {timeAgo(g.endTime)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
