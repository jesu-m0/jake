'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { PracticeBoard } from './PracticeBoard';
import { PlayBoard } from './PlayBoard';
import { ClassIcon } from './ClassIcon';
import { Icon } from './Icon';
import { explainMove } from '@/lib/coach';
import { CLASS_META, MOTIF_META, TIME_CLASS, timeAgo } from '@/lib/format';
import { t, tp } from '@/lib/i18n';

// The trainer's modes over the user's own material (each one is a page under
// /entrenar: errores, rush, finales).
//   Errores  — "find the best move" on your mistakes, filterable by severity
//              AND by tactical motif (the backend tags each puzzle).
//   Rush     — the same pool against the clock: 3 minutes, 3 fails.
//   Finales  — canonical endgame drills played out against the live engine.
// The mistake pool comes from every analyzed game (the background job keeps it
// growing on its own); blunders are drawn twice as often as mistakes.

const fetcher = (path) => api(path);

// Weighted pick avoiding repeats until the pool is exhausted.
function pickNext(pool, seen) {
  let fresh = pool.filter((p) => !seen.has(p.id));
  if (fresh.length === 0) {
    seen.clear(); // lap complete — start over
    fresh = pool;
  }
  const weighted = [];
  for (const p of fresh) weighted.push(p, ...(p.class === 'blunder' ? [p] : []));
  return weighted[Math.floor(Math.random() * weighted.length)];
}

function coachFor(active) {
  if (!active) return null;
  return explainMove({
    fenBefore: active.fenBefore,
    move: { color: active.color, class: active.class, san: active.san, uci: active.uci, bestSan: active.bestSan, best: active.bestUci, fen: active.fenAfter },
    evalBefore: active.evalBefore,
    evalAfter: active.evalAfter,
    opponentBest: active.opponentBest,
    you: true,
  });
}

const toPuzzle = (p) => ({
  fenBefore: p.fenBefore,
  bestUci: p.bestUci,
  bestSan: p.bestSan,
  playedSan: p.san,
  color: p.color,
  evalBefore: p.evalBefore,
});

// ── Errores ─────────────────────────────────────────────────────────────────

export function Mistakes({ initialPhase = 'all' }) {
  const [severity, setSeverity] = useState('all'); // 'all' | 'blunder' | 'mistake' | 'miss'
  const [motif, setMotif] = useState('all'); // 'all' | motif id | 'other'
  // 'opening' = the first 10 moves (the same cut as core/phase.js on the api).
  const [phase, setPhase] = useState(initialPhase); // 'all' | 'opening'
  const query = severity === 'all' ? '/training/mistakes' : `/training/mistakes?severity=${severity}`;
  const { data, error, isLoading } = useSWR(query, fetcher);

  const [puzzle, setPuzzle] = useState(null);
  const [score, setScore] = useState({ solved: 0, total: 0, streak: 0 });
  const seen = useRef(new Set());

  // Motif filtering is client-side: one fetch carries the tags, the chips just
  // slice the pool (and show their counts).
  const every = useMemo(() => data?.mistakes ?? [], [data]);
  const openingCount = useMemo(() => every.filter((p) => p.ply <= 20).length, [every]);
  const all = useMemo(() => (phase === 'opening' ? every.filter((p) => p.ply <= 20) : every), [every, phase]);
  const motifCounts = useMemo(() => {
    const counts = new Map();
    for (const p of all) {
      const k = p.motif || 'other';
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return counts;
  }, [all]);
  const pool = useMemo(
    () => (motif === 'all' ? all : all.filter((p) => (p.motif || 'other') === motif)),
    [all, motif]
  );

  useEffect(() => {
    setPuzzle((current) =>
      current && pool.some((p) => p.id === current.id) ? current : pool.length > 0 ? pickNext(pool, seen.current) : null
    );
  }, [pool]);

  const active = puzzle;
  const coachWhy = useMemo(() => coachFor(active), [active]);

  function next() {
    if (active) seen.current.add(active.id);
    setPuzzle(pickNext(pool, seen.current));
  }

  function onDone(status) {
    setScore((s) => ({
      solved: s.solved + (status === 'solved' ? 1 : 0),
      total: s.total + 1,
      streak: status === 'solved' ? s.streak + 1 : 0,
    }));
  }

  if (error) {
    return (
      <div className="card empty">
        <div className="empty-icon"><Icon name="alert" size={20} /></div>
        <p>{error.message}</p>
      </div>
    );
  }
  if (isLoading || !data) return <div className="center-pad"><div className="spinner" /></div>;

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <div className="tabs">
          {[['all', 'Todos'], ['blunder', 'Errores graves'], ['mistake', 'Errores'], ['miss', 'Oportunidades']].map(([key, label]) => (
            <button key={key} className={severity === key ? 'active' : ''} onClick={() => setSeverity(key)}>
              {key !== 'all' && <ClassIcon cls={key} size={14} title={false} />}
              {t(label)}
            </button>
          ))}
        </div>
        <span className="mono muted" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
          {t('{a}/{b} aciertos', { a: score.solved, b: score.total })}{score.streak >= 2 ? ` · ${t('racha de {n}', { n: score.streak })}` : ''}
        </span>
      </div>

      <div className="tabs" style={{ marginBottom: 10 }}>
        <button className={phase === 'all' ? 'active' : ''} onClick={() => setPhase('all')}>{t('Toda la partida')}</button>
        <button className={phase === 'opening' ? 'active' : ''} onClick={() => setPhase('opening')}>
          {t('Apertura')} <span className="mono" style={{ color: 'var(--text-faint)' }}>{openingCount}</span>
        </button>
      </div>

      {/* motif chips: what the missed move WAS (mate, fork, pin…) */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        <button className="chip" aria-pressed={motif === 'all'} onClick={() => setMotif('all')}>
          {t('Todos')} <span className="mono" style={{ color: 'var(--text-faint)' }}>{all.length}</span>
        </button>
        {[...Object.keys(MOTIF_META)].filter((k) => motifCounts.get(k)).map((k) => (
          <button key={k} className="chip" aria-pressed={motif === k} onClick={() => setMotif(k)}>
            {MOTIF_META[k].label} <span className="mono" style={{ color: 'var(--text-faint)' }}>{motifCounts.get(k)}</span>
          </button>
        ))}
      </div>

      {!active ? (
        <div className="card empty">
          <div className="empty-icon"><Icon name="target" size={20} /></div>
          <h3>{all.length === 0 && data.gamesScanned === 0 ? t('Aún no hay partidas analizadas') : t('Nada de este tipo')}</h3>
          <p>
            {all.length === 0 && data.gamesScanned === 0
              ? t('En cuanto el servidor revise tus partidas, aquí aparecerán tus errores para entrenarlos.')
              : t('No hay errores de este tipo en tus partidas analizadas.')}
          </p>
        </div>
      ) : (
        <div className="split">
          <div className="board-col compact">
            <PracticeBoard
              puzzle={toPuzzle(active)}
              coachWhy={coachWhy}
              onDone={onDone}
              footer={
                <>
                  <button className="btn btn-primary btn-sm" onClick={next}>{t('Siguiente')} <Icon name="arrow-right" /></button>
                  <Link className="btn btn-sm" href={`/game/${active.gameId}`}>{t('Ver la partida')}</Link>
                </>
              }
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="caption">{t('De dónde sale')}</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600 }}>vs {active.opponent}</span>
                <span className="muted" style={{ fontSize: 12.5 }}>
                  {TIME_CLASS[active.timeClass] || active.timeClass || t('Importada')} · {timeAgo(active.endTime)}
                </span>
              </div>
              {active.opening && active.opening !== 'Undefined' && <div className="secondary" style={{ fontSize: 13 }}>{active.opening}</div>}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 550, color: `var(${CLASS_META[active.class].cssVar})` }}>
                  <ClassIcon cls={active.class} size={16} /> {CLASS_META[active.class].label}
                </span>
                <span className="chip">{MOTIF_META[active.motif || 'other'].label}</span>
                <span className="muted" style={{ fontSize: 12.5 }}>{t('jugada {n}', { n: Math.ceil(active.ply / 2) })}</span>
              </div>
              <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={next}>
                {t('Saltar este ejercicio')} <Icon name="arrow-right" />
              </button>
            </div>
            <p className="muted" style={{ fontSize: 12.5, padding: '0 4px' }}>
              {t('{n} posiciones de tus últimas {games} partidas analizadas. Cada una es un momento en el que se te escapó algo: encuéntralo ahora y la próxima vez lo verás en la partida.', { n: pool.length, games: data.gamesScanned })}
            </p>
          </div>
        </div>
      )}
    </>
  );
}

// ── Rush ────────────────────────────────────────────────────────────────────

const RUSH_SECONDS = 180;
const RUSH_STRIKES = 3;

export function Rush() {
  const { data, isLoading } = useSWR('/training/mistakes', fetcher);
  const pool = useMemo(() => data?.mistakes ?? [], [data]);

  const [run, setRun] = useState(null); // { endsAt, solved, strikes, over } | null
  const [puzzle, setPuzzle] = useState(null);
  const [left, setLeft] = useState(RUSH_SECONDS);
  const [best, setBest] = useState(0);
  const seen = useRef(new Set());

  useEffect(() => {
    setBest(Number(localStorage.getItem('jake-rush-best') || 0));
  }, []);

  // The countdown; hitting zero ends the run.
  useEffect(() => {
    if (!run || run.over) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.round((run.endsAt - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining <= 0) setRun((r) => ({ ...r, over: true }));
    }, 250);
    return () => clearInterval(timer);
  }, [run]);

  // Persist the best score when a run ends.
  useEffect(() => {
    if (run?.over && run.solved > best) {
      setBest(run.solved);
      localStorage.setItem('jake-rush-best', String(run.solved));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.over]);

  function start() {
    seen.current.clear();
    setLeft(RUSH_SECONDS);
    setRun({ endsAt: Date.now() + RUSH_SECONDS * 1000, solved: 0, strikes: 0, over: false });
    setPuzzle(pickNext(pool, seen.current));
  }

  function onDone(status) {
    setRun((r) => {
      if (!r || r.over) return r;
      const solved = r.solved + (status === 'solved' ? 1 : 0);
      const strikes = r.strikes + (status === 'solved' ? 0 : 1);
      return { ...r, solved, strikes, over: strikes >= RUSH_STRIKES };
    });
    // Brief pause to see the verdict, then the next position.
    setTimeout(() => {
      setPuzzle((p) => {
        if (p) seen.current.add(p.id);
        return pickNext(pool, seen.current);
      });
    }, 800);
  }

  if (isLoading || !data) return <div className="center-pad"><div className="spinner" /></div>;
  if (pool.length < 3) {
    return (
      <div className="card empty">
        <div className="empty-icon"><Icon name="zap" size={20} /></div>
        <h3>{t('Todavía no hay material')}</h3>
        <p>{t('El rush necesita un puñado de errores analizados. Deja al servidor revisar más partidas y vuelve.')}</p>
      </div>
    );
  }

  if (!run || run.over) {
    const isRecord = run?.over && run.solved >= best && run.solved > 0;
    return (
      <div className="card empty" style={{ maxWidth: 520, margin: '0 auto' }}>
        <div className="empty-icon"><Icon name={run?.over ? (isRecord ? 'crown' : 'clock') : 'zap'} size={20} /></div>
        {run?.over ? (
          <>
            <div className="mono" style={{ fontSize: 34, fontWeight: 650, color: 'var(--text-primary)' }}>{run.solved}</div>
            <p>{isRecord ? t('¡Nuevo récord!') : t('Récord: {n}', { n: best })} · {tp(run.strikes, '{n} fallo', '{n} fallos')}</p>
          </>
        ) : (
          <>
            <h3>{t('Rush de errores')}</h3>
            <p>{t('{min} minutos y {lives} vidas. Posiciones de tus propias partidas: solo vale la mejor jugada.', { min: Math.round(RUSH_SECONDS / 60), lives: RUSH_STRIKES })}</p>
            {best > 0 && <p className="mono muted">{t('Tu récord: {n}', { n: best })}</p>}
          </>
        )}
        <button className="btn btn-primary" onClick={start}>{run?.over ? t('Otra vez') : t('Empezar')}</button>
      </div>
    );
  }

  return (
    <div className="split">
      <div className="board-col compact">
        {puzzle && <PracticeBoard puzzle={toPuzzle(puzzle)} coachWhy={null} onDone={onDone} strict />}
      </div>
      <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="stat">
          <span className="caption">{t('Tiempo')}</span>
          <span className="value" style={{ color: left <= 20 ? 'var(--loss)' : 'var(--text-primary)' }}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </span>
        </div>
        <div className="stat">
          <span className="caption">{t('Resueltos')}</span>
          <span className="value">{run.solved}</span>
        </div>
        <div className="stat">
          <span className="caption">{t('Vidas')}</span>
          <span style={{ display: 'flex', gap: 6, marginTop: 4 }}>
            {Array.from({ length: RUSH_STRIKES }).map((_, i) => (
              <span key={i} style={{ width: 12, height: 12, borderRadius: '50%', background: i < RUSH_STRIKES - run.strikes ? 'var(--win)' : 'var(--surface-3)' }} />
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Finales ─────────────────────────────────────────────────────────────────

export function Endgames() {
  const { data, isLoading } = useSWR('/training/endgames', fetcher);
  const [drill, setDrill] = useState(null);

  if (isLoading || !data) return <div className="center-pad"><div className="spinner" /></div>;

  if (drill) {
    return (
      <div className="split">
        <div className="board-col compact">
          <PlayBoard
            startFen={drill.fen}
            userColor={drill.userColor}
            skill={20}
            goal={drill.goal}
            footer={<button className="btn btn-sm" onClick={() => setDrill(null)}><Icon name="arrow-left" /> {t('Todos los finales')}</button>}
          />
        </div>
        <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 650, fontSize: 15 }}>{t(drill.name)}</span>
            <span className="chip">{drill.goal === 'win' ? t('Objetivo: ganar') : t('Objetivo: tablas')}</span>
          </div>
          <p className="secondary" style={{ fontSize: 13.5 }}>{t(drill.description)}</p>
          <div className="banner" style={{ alignItems: 'flex-start' }}>
            <Icon name="bulb" size={15} style={{ marginTop: 2 }} />
            <span>{t(drill.hint)}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12 }}>
      {data.drills.map((d) => (
        <button key={d.id} className="card card-pad moment" onClick={() => setDrill(d)} style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 600 }}>{t(d.name)}</span>
            <span className="chip" style={{ marginLeft: 'auto' }}>{d.goal === 'win' ? t('ganar') : t('tablas')}</span>
          </span>
          <span className="secondary" style={{ fontSize: 13 }}>{t(d.description)}</span>
          <span className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
            {t('Contra el motor a máxima fuerza')} <Icon name="arrow-right" size={13} />
          </span>
        </button>
      ))}
    </div>
  );
}

