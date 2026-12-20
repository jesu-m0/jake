'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { TrainHead } from '@/components/TrainHead';
import { Icon } from '@/components/Icon';
import { CoachBubble, Mascot } from '@/components/Mascot';
import { PuzzleBoard } from '@/components/PuzzleBoard';
import { BiomeIcon, PuzzleMap, Stars } from '@/components/PuzzleMap';
import { ActivityCalendar, MiniBoard, RatingChart } from '@/components/PuzzleCharts';
import { FREE_THEMES, THEMES, sortThemes, themeLabel } from '@/lib/puzzleThemes';
import { bossIntro } from '@/lib/puzzleTalk';
import { puzzleStart } from '@/lib/puzzleExplain';
import { useCountUp } from '@/components/PuzzleFx';
import { timeAgo } from '@/lib/format';
import { localeOf, t, tmap, tp } from '@/lib/i18n';

// Puzles: a sample of the Lichess puzzle library (CC0) in four ways —
//   Camino    the path of worlds (levels + a boss each), the headline
//   Libre     endless rated puzzles near your rating, by theme if you like
//   Del día   one per day, with its streak
//   Historial what happened: rating curve, calendar, themes, last puzzles
// Backend: api.jake routes/puzzles.js. Nothing here needs chess.com.

const fetcher = (path) => api(path);
const VIEWS = [
  ['camino', 'Camino', 'map'],
  ['libre', 'Libre', 'shuffle'],
  ['dia', 'Del día', 'calendar'],
  ['historial', 'Historial', 'history'],
];

export function RatingBadge({ rating, delta = null }) {
  const shown = useCountUp(rating?.value ?? null);
  if (!rating) return null;
  return (
    <div className="pz-rating" title={rating.provisional ? t('Provisional: se asienta tras unos cuantos puzles') : t('Máximo: {n}', { n: rating.peak })}>
      <span className="caption">{t('Rating de puzles')}</span>
      <span className="pz-rating-v mono">
        {shown}{rating.provisional && <span className="q">?</span>}
        {delta != null && delta !== 0 && <span key={`${rating.value}`} className={`pz-delta pop ${delta > 0 ? 'up' : 'down'}`}>{delta > 0 ? '+' : ''}{delta}</span>}
      </span>
    </div>
  );
}

// ── Camino ──────────────────────────────────────────────────────────────────

function lessonText(node) {
  if (!node.themes?.length) return t('De todo un poco');
  return node.themes.map((th) => themeLabel(th) || th).join(' · ');
}

function NodeSheet({ node, world, onClose, arrived = false }) {
  const boss = node.kind === 'boss';
  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog pz-sheet" style={{ '--w': world.color }} onClick={(e) => e.stopPropagation()}>
        <div className="pz-sheet-head">
          <span className={`pz-node ${boss ? 'boss' : ''} ${node.passed ? 'passed' : ''} open static`}>
            {boss ? <Icon name="crown" size={22} /> : <span className="num">{node.index + 1}</span>}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="caption">{arrived ? (node.index === 0 && !boss ? t('¡Mundo nuevo!') : t('¡Desbloqueado!')) : t('Mundo {n} · {name}', { n: world.n, name: t(world.name) })}</div>
            <h2 className="pz-sheet-title">{boss ? t('El jefe') : t('Nivel {id}', { id: node.id })}</h2>
            <div className="secondary" style={{ fontSize: 13 }}>{lessonText(node)}</div>
          </div>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label={t('Cerrar')}><Icon name="x" /></button>
        </div>
        <div className="pz-sheet-body">
          {boss ? (
            <p>{bossIntro(node.lives)}</p>
          ) : node.themes?.length === 1 && THEMES[node.themes[0]] ? (
            <p>{THEMES[node.themes[0]].desc}</p>
          ) : (
            <p>{t(world.intro)}</p>
          )}
          <div className="pz-sheet-facts">
            <div><span className="caption">{t('Puzles')}</span><b>{node.size}</b></div>
            <div><span className="caption">{t('Dificultad')}</span><b className="mono">≈ {node.rating}</b></div>
            <div>
              <span className="caption">{boss ? t('Vidas') : t('Para pasar')}</span>
              <b>{boss ? Array.from({ length: node.lives }, (_, i) => <Icon key={i} name="heart" size={14} className="pz-heart" />) : t('{n} de {total}', { n: Math.ceil(node.size * 0.6), total: node.size })}</b>
            </div>
            <div><span className="caption">{t('Tu mejor')}</span>{node.plays ? <Stars n={node.stars} size={14} /> : <b className="muted">—</b>}</div>
          </div>
          <Link className="btn btn-primary btn-lg btn-block" href={`/puzles/nivel/${node.id}`}>
            <Icon name="play" size={14} /> {node.plays ? t('Jugar otra vez') : boss ? t('Retar al jefe') : t('Jugar')}
          </Link>
          {node.plays > 0 && <p className="muted" style={{ fontSize: 12, textAlign: 'center' }}>{t('Cada vez salen puzles distintos.')} {tp(node.plays, 'Jugado una vez.', 'Jugado {n} veces.')}</p>}
        </div>
      </div>
    </div>
  );
}

function Camino({ home, goDaily }) {
  const [sheet, setSheet] = useState(null);
  const { path, daily } = home;
  const cur = useMemo(() => {
    for (const w of path.worlds) {
      const n = w.nodes.find((x) => x.id === path.current);
      if (n) return { node: n, world: w };
    }
    return null;
  }, [path]);

  return (
    <>
      <div className="pz-top">
        {cur && (
          <div className="card pz-continue" style={{ '--w': cur.world.color }}>
            <Mascot size={52} mood="happy" color={cur.world.color} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="caption">{home.rating.fresh ? t('Empieza aquí') : t('Sigue por aquí')}</div>
              <div className="pz-continue-title">
                {cur.node.kind === 'boss' ? t('El jefe de {world}', { world: t(cur.world.name) }) : t('Nivel {id}', { id: cur.node.id })}
                <span className="secondary"> · {lessonText(cur.node)}</span>
              </div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {t('Mundo {n}, {name}: {focus}.', { n: cur.world.n, name: t(cur.world.name), focus: t(cur.world.focus).toLowerCase() })}
              </div>
            </div>
            <Link className="btn btn-primary" href={`/puzles/nivel/${cur.node.id}`}>
              <Icon name="play" size={13} /> {t('Jugar')}
            </Link>
          </div>
        )}
        {daily && (
          <button className={`card pz-daily-mini${daily.done ? ' done' : ''}`} onClick={goDaily}>
            <span className={`pz-flame${daily.streak > 0 ? ' on' : ''}`}><Icon name="flame" size={20} /></span>
            <div style={{ textAlign: 'left' }}>
              <div className="caption">{t('Puzle del día')}</div>
              <div style={{ fontWeight: 600 }}>
                {daily.done ? (daily.solved ? t('Hecho') : t('Hecho, con fallo')) : t('Pendiente')}
                <span className="muted" style={{ fontWeight: 500 }}> · {tp(daily.streak, '{n} día seguido', '{n} días seguidos')}</span>
              </div>
            </div>
            <Icon name="chevron-right" />
          </button>
        )}
      </div>
      <PuzzleMap path={path} onPick={(node, world) => node.unlocked && setSheet({ node, world })} onArrive={(node, world) => setSheet({ node, world, arrived: true })} />
      {sheet && <NodeSheet {...sheet} onClose={() => setSheet(null)} />}
    </>
  );
}

// ── Libre ───────────────────────────────────────────────────────────────────

function Libre({ home, onRating }) {
  const [theme, setTheme] = useState(null);
  const [puzzle, setPuzzle] = useState(null);
  const [result, setResult] = useState(null); // { delta, rating, solved, clean }
  const [error, setError] = useState(null);
  const [session, setSession] = useState({ n: 0, clean: 0, streak: 0 });
  const seen = useRef([]);
  const queued = useRef(null);

  const fetchNext = useCallback(async (th) => {
    const q = new URLSearchParams();
    if (th) q.set('theme', th);
    if (seen.current.length) q.set('exclude', seen.current.slice(-40).join(','));
    return (await api(`/puzzles/next?${q}`)).puzzle;
  }, []);

  const load = useCallback(async (th) => {
    setError(null);
    setResult(null);
    try {
      const p = queued.current && queued.current.theme === th ? queued.current.puzzle : await fetchNext(th);
      queued.current = null;
      seen.current.push(p.id);
      setPuzzle(p);
      // the next one, while this one is being solved
      fetchNext(th).then((n) => { queued.current = { theme: th, puzzle: n }; }).catch(() => {});
    } catch (e) {
      setError(e.message);
    }
  }, [fetchNext]);

  useEffect(() => { queued.current = null; load(theme); }, [theme, load]);

  async function onResult(r) {
    setSession((s) => ({ n: s.n + 1, clean: s.clean + (r.solved && !r.mistakes && !r.hints ? 1 : 0), streak: r.solved && !r.mistakes && !r.hints ? s.streak + 1 : 0 }));
    try {
      const out = await api('/puzzles/attempts', { method: 'POST', body: { puzzleId: puzzle.id, mode: 'free', ...r } });
      setResult(out);
      onRating(out.rating, out.delta);
    } catch {
      setResult({ delta: 0 });
    }
  }

  useEffect(() => {
    if (!result) return undefined;
    const onKey = (e) => { if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); load(theme); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [result, theme, load]);

  const counts = useMemo(() => new Map((home.themes || []).map((th) => [th.id, th.count])), [home.themes]);

  return (
    <>
      <div className="pz-chips">
        <button className="chip" aria-pressed={!theme} onClick={() => setTheme(null)}>{t('Cualquiera')}</button>
        {FREE_THEMES.filter((th) => !counts.size || counts.get(th)).map((th) => (
          <button key={th} className="chip" aria-pressed={theme === th} onClick={() => setTheme(th)}>{themeLabel(th)}</button>
        ))}
      </div>
      {error && <div className="card empty"><p>{error}</p></div>}
      {!puzzle && !error && <div className="center-pad"><div className="spinner" /></div>}
      {puzzle && (
        <PuzzleBoard
          key={puzzle.id}
          puzzle={puzzle}
          mode="free"
          onResult={onResult}
          side={
            <div className="card pz-session">
              <div><span className="caption">{t('Esta sesión')}</span><b className="mono">{session.clean}/{session.n}</b></div>
              <div><span className="caption">{t('Racha')}</span><b className={`mono pz-streak${session.streak >= 3 ? ' hot' : ''}`} key={session.streak}>{session.streak >= 3 && <Icon name="flame" size={14} />}{session.streak}</b></div>
              <div><span className="caption">{t('Tema')}</span><b>{theme ? themeLabel(theme) : t('Cualquiera')}</b></div>
            </div>
          }
          after={
            result && (
              <div className="pz-after">
                <span className={`pz-delta big ${result.delta > 0 ? 'up' : result.delta < 0 ? 'down' : ''}`}>
                  {result.rated ? `${result.delta > 0 ? '+' : ''}${result.delta}` : t('Sin rating')}
                </span>
                <span className="muted">{result.rated ? t('Tu rating: {n}', { n: result.rating?.value }) : t('Ya lo habías hecho')}</span>
                {[3, 5, 10, 15, 20, 30, 50].includes(session.streak) && result.delta >= 0 && (
                  <span className="pz-milestone"><Icon name="flame" size={14} /> {t('¡Racha de {n}!', { n: session.streak })}</span>
                )}
                <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} onClick={() => load(theme)}>
                  {t('Siguiente')} <Icon name="arrow-right" size={14} />
                </button>
              </div>
            )
          }
        />
      )}
    </>
  );
}

// ── Del día ─────────────────────────────────────────────────────────────────

function Dia({ onRating }) {
  const { data, error, mutate } = useSWR('/puzzles/daily', fetcher);
  const [result, setResult] = useState(null);
  const [again, setAgain] = useState(false);

  if (error) return <div className="card empty"><p>{error.message}</p></div>;
  if (!data) return <div className="center-pad"><div className="spinner" /></div>;

  async function onResult(r) {
    if (data.done) return; // a replay of today's: nothing to record
    try {
      const out = await api('/puzzles/attempts', { method: 'POST', body: { puzzleId: data.puzzle.id, mode: 'daily', ...r } });
      setResult(out);
      onRating(out.rating, out.delta);
      mutate();
    } catch { /* the board already says how it went */ }
  }

  const week = [];
  for (let i = 6; i >= 0; i--) week.push(i);
  const streak = data.streak;

  const side = (
    <div className="card pz-daily">
      <div className="pz-daily-head">
        <span className={`pz-flame big${streak > 0 ? ' on' : ''}`}><Icon name="flame" size={28} /></span>
        <div>
          <div className="pz-daily-n mono">{streak}</div>
          <div className="muted" style={{ fontSize: 12.5 }}>{streak === 1 ? t('día seguido') : t('días seguidos')}</div>
        </div>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          <div className="caption">{t('Hoy')}</div>
          <div style={{ fontWeight: 600 }}>
            {(() => { const s = new Date(`${data.day}T12:00:00`).toLocaleDateString(localeOf(), { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); })()}
          </div>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 12.5 }}>{t('Un puzle al día, cerca de tu nivel. Resuélvelo para no perder la racha: se corta si pasa un día entero sin hacerlo.')}</p>
    </div>
  );

  if (data.done && !again) {
    return (
      <div className="split pz-split">
        <div className="board-col">
          <div className="pz-board"><MiniBoardBig puzzle={data.puzzle} /></div>
        </div>
        <div className="pz-side">
          {side}
          <CoachBubble
            mood={data.solved ? 'happy' : 'idle'}
            title={data.solved ? (data.clean ? t('¡Hecho, y a la primera!') : t('Hecho por hoy.')) : t('Hoy se resistió.')}
            lines={[data.solved ? t('Mañana hay otro. La racha sigue viva.') : t('No pasa nada: mañana hay otro. Puedes repetirlo para verlo con calma (ya no cuenta).')]}
            actions={[{ label: t('Repetirlo'), icon: <Icon name="retry" size={14} />, onClick: () => setAgain(true) }]}
          />
        </div>
      </div>
    );
  }

  return (
    <PuzzleBoard
      key={`${data.puzzle.id}${again ? 'r' : ''}`}
      puzzle={data.puzzle}
      mode="daily"
      onResult={onResult}
      side={side}
      after={
        result && (
          <div className="pz-after">
            <span className={`pz-delta big ${result.delta > 0 ? 'up' : result.delta < 0 ? 'down' : ''}`}>{result.rated ? `${result.delta > 0 ? '+' : ''}${result.delta}` : t('Sin rating')}</span>
            <span className="muted">{tp(data.streak, 'Racha: {n} día', 'Racha: {n} días')}</span>
          </div>
        )
      }
    />
  );
}

// The finished daily, as a static picture of the position you faced.
function MiniBoardBig({ puzzle }) {
  const start = puzzleStart(puzzle);
  return <MiniBoard fen={start?.fen || puzzle.fen} size={320} fluid flip={start?.setup?.color === 'w'} mark={start?.setup?.to} />;
}

// ── Historial ───────────────────────────────────────────────────────────────

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function ThemeBars({ themes }) {
  const shown = themes.filter((th) => THEMES[th.id]).slice(0, 12);
  if (!shown.length) return <p className="muted" style={{ fontSize: 13 }}>{t('Aún no hay temas: juega unos cuantos puzles.')}</p>;
  const max = Math.max(...shown.map((th) => th.n));
  return (
    <div className="pz-bars">
      {shown.map((th) => (
        <div key={th.id} className="pz-bar-row" title={THEMES[th.id].desc}>
          <span className="pz-bar-label">{THEMES[th.id].label}</span>
          <span className="pz-bar-track">
            <span className="pz-bar" style={{ width: `${(th.n / max) * 100}%` }}>
              <span className="pz-bar-ok" style={{ width: `${pct(th.clean, th.n)}%` }} />
            </span>
          </span>
          <span className="pz-bar-v mono">{pct(th.clean, th.n)}%<span className="muted"> · {th.n}</span></span>
        </div>
      ))}
      <div className="pz-bar-key"><span className="pz-bar-ok sw" /> {t('a la primera')} <span className="pz-bar sw" /> {t('intentados')}</div>
    </div>
  );
}

function StrongWeak({ themes }) {
  const enough = themes.filter((th) => THEMES[th.id] && th.n >= 4);
  if (enough.length < 3) return null;
  const by = [...enough].sort((a, b) => pct(b.clean, b.n) - pct(a.clean, a.n));
  const strong = by.slice(0, 3);
  const weak = by.slice(-3).reverse().filter((th) => !strong.includes(th));
  return (
    <div className="pz-sw">
      <div className="card card-pad">
        <div className="caption" style={{ color: 'var(--win)' }}>{t('Lo que mejor ves')}</div>
        {strong.map((th) => <div key={th.id} className="pz-sw-row"><span>{THEMES[th.id].label}</span><span className="mono">{pct(th.clean, th.n)}%</span></div>)}
      </div>
      <div className="card card-pad">
        <div className="caption" style={{ color: 'var(--class-mistake)' }}>{t('Para repasar')}</div>
        {weak.map((th) => <div key={th.id} className="pz-sw-row"><span>{THEMES[th.id].label}</span><span className="mono">{pct(th.clean, th.n)}%</span></div>)}
        <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>{t('En «Libre» puedes elegir el tema y practicar solo ese.')}</p>
      </div>
    </div>
  );
}

const MODE_LABEL = tmap({ path: 'Camino', free: 'Libre', daily: 'Del día', replay: 'Repaso' });

function Historial({ home }) {
  const { data, error } = useSWR('/puzzles/stats', fetcher);
  if (error) return <div className="card empty"><p>{error.message}</p></div>;
  if (!data) return <div className="center-pad"><div className="spinner" /></div>;
  const tot = data.totals;
  if (!tot.attempts) {
    return (
      <div className="card empty">
        <div className="empty-icon"><Icon name="history" size={20} /></div>
        <h3>{t('Todavía no hay historia')}</h3>
        <p>{t('Cuando resuelvas puzles, aquí verás tu rating, los días que has jugado, qué temas ves mejor y cada puzle para repetirlo.')}</p>
      </div>
    );
  }
  return (
    <div className="pz-hist">
      <div className="pz-kpis">
        <div className="card"><span className="caption">{t('Rating')}</span><b className="mono">{data.rating.value}{data.rating.provisional ? '?' : ''}</b><span className="muted">{t('máximo {n}', { n: data.rating.peak })}</span></div>
        <div className="card"><span className="caption">{t('Resueltos')}</span><b className="mono">{tot.solved}</b><span className="muted">{t('de {n}', { n: tot.attempts })}</span></div>
        <div className="card"><span className="caption">{t('A la primera')}</span><b className="mono">{pct(tot.clean, tot.attempts)}%</b><span className="muted">{tp(tot.clean, '{n} puzle', '{n} puzles')}</span></div>
        <div className="card"><span className="caption">{t('Mejor racha')}</span><b className="mono">{tot.bestStreak}</b><span className="muted">{t('ahora {n}', { n: tot.streak })}</span></div>
        <div className="card"><span className="caption">{t('Tiempo medio')}</span><b className="mono">{tot.avgMs ? `${Math.round(tot.avgMs / 1000)} s` : '—'}</b><span className="muted">{t('los acertados')}</span></div>
        <div className="card"><span className="caption">{t('Puzle del día')}</span><b className="mono">{data.dailyStreak}</b><span className="muted">{t('días seguidos')}</span></div>
      </div>

      <div className="card card-pad">
        <div className="caption" style={{ marginBottom: 8 }}>{t('Tu rating')}</div>
        <RatingChart history={data.history} />
      </div>

      <div className="card card-pad">
        <div className="caption" style={{ marginBottom: 10 }}>{t('Los días que has jugado')}</div>
        <ActivityCalendar days={data.days} today={data.today} />
      </div>

      <StrongWeak themes={data.themes} />

      <div className="pz-hist-2">
        <div className="card card-pad">
          <div className="caption" style={{ marginBottom: 10 }}>{t('Por tema')}</div>
          <ThemeBars themes={data.themes} />
        </div>
        <div className="card card-pad">
          <div className="caption" style={{ marginBottom: 10 }}>{t('El camino')}</div>
          <div className="pz-worlds-mini">
            {home.path.worlds.map((w) => (
              <div key={w.n} className={`pz-wm${w.open ? '' : ' locked'}`} style={{ '--w': w.color }}>
                <span className="pz-wm-icon"><BiomeIcon slug={w.slug} size={16} /></span>
                <span className="pz-wm-name">{w.n}. {t(w.name)}</span>
                <span className="pz-wm-bar"><span style={{ width: `${(w.stars / w.maxStars) * 100}%` }} /></span>
                <span className="mono pz-wm-v">{w.open ? `${w.stars}/${w.maxStars}` : <Icon name="lock" size={12} />}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><span className="caption">{t('Últimos puzles')}</span><span className="muted" style={{ fontSize: 12 }}>{t('Toca uno para repetirlo (sin rating)')}</span></div>
        <div className="pz-recent">
          {data.recent.map((a) => {
            const st = a.fen && a.moves ? puzzleStart({ fen: a.fen, moves: a.moves }) : null;
            const flip = st?.setup?.color === 'w';
            return (
              <Link key={a.id} href={`/puzles/ver/${a.puzzleId}`} className="pz-recent-row">
                <MiniBoard fen={st?.fen || a.fen} size={52} flip={flip} mark={st?.setup?.to} />
                <span className={`pz-res ${a.clean ? 'ok' : a.solved ? 'meh' : 'ko'}`}>
                  <Icon name={a.solved ? 'check' : 'x'} size={13} strokeWidth={2.4} />
                </span>
                <div className="pz-recent-main">
                  <div className="pz-recent-t">
                    {sortThemes(a.themes).slice(0, 2).map((th) => themeLabel(th)).join(' · ') || t('Puzle')}
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {MODE_LABEL[a.mode]}{a.node ? ` ${a.node}` : ''} · {timeAgo(a.at)} · {a.puzzleRating}
                    {a.mistakes ? ` · ${tp(a.mistakes, '{n} fallo', '{n} fallos')}` : ''}{a.hints ? ` · ${tp(a.hints, '{n} pista', '{n} pistas')}` : ''}
                  </div>
                </div>
                <span className={`pz-delta ${a.delta > 0 ? 'up' : a.delta < 0 ? 'down' : ''}`}>{a.rated ? `${a.delta > 0 ? '+' : ''}${a.delta}` : '—'}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Shell ───────────────────────────────────────────────────────────────────

function Puzles() {
  const params = useSearchParams();
  const router = useRouter();
  const view = VIEWS.some(([k]) => k === params.get('v')) ? params.get('v') : 'camino';
  const { data: home, error, mutate } = useSWR('/puzzles/home', fetcher, {
    // the first boot builds the library: ask again until it's there
    refreshInterval: (d) => (d ? 0 : 5000),
    shouldRetryOnError: true,
    errorRetryInterval: 5000,
  });
  const { data: themeData } = useSWR(home ? '/puzzles/themes' : null, fetcher);
  const [live, setLive] = useState(null); // { rating, delta } after an attempt

  const go = (v) => router.replace(v === 'camino' ? '/puzles' : `/puzles?v=${v}`, { scroll: false });
  const onRating = useCallback((rating, delta) => { if (rating) setLive({ rating, delta }); mutate(); }, [mutate]);

  const rating = live?.rating || home?.rating;

  return (
    <>
      <TrainHead title={t('Puzles')} sub={home ? t('{n} puzles de Lichess, por mundos y a tu nivel.', { n: home.count.toLocaleString(localeOf()) }) : t('Puzles de Lichess, por mundos y a tu nivel.')}>
        <RatingBadge rating={rating} delta={live?.delta ?? null} />
      </TrainHead>
      <div className="tabs pz-tabs">
        {VIEWS.map(([k, label, icon]) => (
          <button key={k} className={view === k ? 'active' : ''} onClick={() => go(k)}>
            <Icon name={icon} size={14} /> {t(label)}
          </button>
        ))}
      </div>

      {error && !home ? (
        <div className="card empty">
          <div className="empty-icon">{error.status === 503 ? <div className="spinner" /> : <Icon name="alert" size={20} />}</div>
          <h3>{error.status === 503 ? t('Preparando los puzles…') : t('No se pudieron cargar los puzles')}</h3>
          <p>{error.status === 503 ? t('El servidor está bajando la biblioteca de Lichess. Tarda un par de minutos, solo la primera vez.') : error.message}</p>
        </div>
      ) : !home ? (
        <div className="center-pad"><div className="spinner" /></div>
      ) : (
        <>
          {view === 'camino' && <Camino home={home} goDaily={() => go('dia')} />}
          {view === 'libre' && <Libre home={{ ...home, themes: themeData?.themes }} onRating={onRating} />}
          {view === 'dia' && <Dia onRating={onRating} />}
          {view === 'historial' && <Historial home={home} />}
        </>
      )}
    </>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <Suspense fallback={<div className="center-pad"><div className="spinner" /></div>}>
          <Puzles />
        </Suspense>
      </div>
    </RequireAuth>
  );
}
