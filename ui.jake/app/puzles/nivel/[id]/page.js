'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Icon } from '@/components/Icon';
import { CoachBubble, Mascot } from '@/components/Mascot';
import { PuzzleBoard } from '@/components/PuzzleBoard';
import { BiomeIcon, Stars } from '@/components/PuzzleMap';
import { MiniBoard } from '@/components/PuzzleCharts';
import { THEMES, themeLabel } from '@/lib/puzzleThemes';
import { bossIntro, levelNote, levelTitle } from '@/lib/puzzleTalk';
import { puzzleStart } from '@/lib/puzzleExplain';
import { Confetti, leaveTravel, useCountUp } from '@/components/PuzzleFx';
import { t } from '@/lib/i18n';

// One sitting of the path: a level (5 puzzles) or a boss (6, with lives). The
// server deals the puzzles (POST /puzzles/runs) and scores the sitting at the
// end (…/finish); every puzzle is recorded as it's played, so the rating moves
// puzzle by puzzle. Entering a world for the first time — or facing its boss —
// starts with the pawn introducing it.

function Pips({ size, results, at }) {
  return (
    <div className="pz-pips" aria-label={t('Puzle {n} de {total}', { n: at + 1, total: size })}>
      {Array.from({ length: size }, (_, i) => {
        const r = results[i];
        const cls = r ? (r.clean ? 'ok' : r.solved ? 'meh' : 'ko') : i === at ? 'now' : '';
        return <span key={i} className={`pz-pip ${cls}`}>{r ? <Icon name={r.solved ? 'check' : 'x'} size={10} strokeWidth={3} /> : null}</span>;
      })}
    </div>
  );
}

function Lives({ left, max }) {
  return (
    <span className="pz-lives" aria-label={`${left} vidas`}>
      {Array.from({ length: max }, (_, i) => (
        <Icon key={`${i}-${i < left}`} name="heart" size={16} className={`pz-heart${i < left ? '' : ' lost'}`} />
      ))}
    </span>
  );
}

function Intro({ data, onStart }) {
  const { world, run } = data;
  const boss = run.kind === 'boss';
  const lesson = run.themes?.length === 1 ? THEMES[run.themes[0]] : null;
  return (
    <div className="pz-intro" style={{ '--w': world.color }}>
      <div className="pz-intro-art">
        <BiomeIcon slug={world.slug} size={120} style={{ color: world.color, opacity: 0.25 }} />
        <Mascot size={92} mood={boss ? 'wow' : 'happy'} color={world.color} bob />
      </div>
      <div className="caption">{boss ? t('Mundo {n} · Jefe', { n: world.n }) : t('Mundo {n}', { n: world.n })}</div>
      <h1 className="pz-intro-title">{boss ? t('El jefe de {world}', { world: t(world.name) }) : t(world.name)}</h1>
      <div className="pz-intro-focus">{t(world.focus)}</div>
      <CoachBubble
        mood="idle"
        color={world.color}
        title={boss ? t('¿Preparado?') : t('¡Bienvenido!')}
        lines={[boss ? bossIntro(run.lives) : t(world.intro), !boss && lesson ? t('Primera lección, **{theme}**: {desc}', { theme: lesson.label.toLowerCase(), desc: lesson.desc }) : null]}
        actions={[{ label: boss ? t('Al jefe') : t('Empezar'), icon: <Icon name="play" size={13} />, primary: true, onClick: onStart, kbd: '↵' }]}
      />
    </div>
  );
}

function Results({ data, out, results, onAgain }) {
  const { world, run } = data;
  const router = useRouter();
  const delta = out.ratingBefore != null ? out.ratingAfter - out.ratingBefore : 0;
  const nextIsNew = out.next && out.next !== run.node;
  const shownRating = useCountUp(out.ratingAfter, { from: out.ratingBefore ?? out.ratingAfter, ms: 1200, delay: 500 });
  const shownDelta = useCountUp(delta, { from: 0, ms: 1200, delay: 500 });
  // Back on the map, the pawn walks to what this opened (PuzzleMap plays it).
  const toMap = useCallback(() => {
    if (out.passed && nextIsNew) leaveTravel({ from: run.node, to: out.next, unlocked: out.unlocked });
    router.push('/puzles');
  }, [out, nextIsNew, run.node, router]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (out.passed && nextIsNew) toMap(); else onAgain(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [out, nextIsNew, toMap, onAgain]);
  return (
    <div className={`pz-result${out.passed ? ' passed' : ''}`} style={{ '--w': world.color }}>
      {out.passed && <Confetti color={world.color} power={out.stars === 3 || run.kind === 'boss' ? 2 : 1} />}
      <Mascot size={84} mood={out.passed ? (out.stars === 3 ? 'wow' : 'happy') : 'sad'} color={world.color} className={out.passed ? 'celebrate' : ''} />
      <div className="caption">{run.kind === 'boss' ? t('Jefe · {world}', { world: t(world.name) }) : t('Nivel {id} · {world}', { id: run.node, world: t(world.name) })}</div>
      <h1 className="pz-result-title" key={`t${run.id}`}>{levelTitle({ passed: out.passed, stars: out.stars, kind: run.kind, seed: `${run.id}` })}</h1>
      <Stars n={out.stars} size={40} className="big" />
      <p className="secondary pz-result-note">{levelNote({ passed: out.passed, stars: out.stars, kind: run.kind, clean: out.clean, size: out.size })}</p>

      <div className="pz-result-facts">
        <div><span className="caption">{t('Resueltos')}</span><b className="mono">{out.solved}/{out.size}</b></div>
        <div><span className="caption">{t('A la primera')}</span><b className="mono">{out.clean}</b></div>
        <div>
          <span className="caption">{t('Rating')}</span>
          <b className="mono">{shownRating} <span className={`pz-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`}>{shownDelta > 0 ? '+' : ''}{shownDelta}</span></b>
        </div>
      </div>

      {out.worldDone && (() => {
        const nw = out.path.worlds.find((w) => w.n === world.n + 1);
        return nw ? (
          <div className="pz-unlock" style={{ '--w': nw.color }}>
            <span className="pz-world-badge"><BiomeIcon slug={nw.slug} size={22} /></span>
            <div>
              <div className="caption">{t('Nuevo mundo')}</div>
              <div style={{ fontWeight: 650 }}>{t(nw.name)}</div>
              <div className="muted" style={{ fontSize: 12.5 }}>{t(nw.focus)}</div>
            </div>
          </div>
        ) : (
          <div className="pz-unlock"><Icon name="trophy" size={22} /> <b>{t('Has completado el camino entero.')}</b></div>
        );
      })()}

      <div className="pz-result-boards">
        {data.puzzles.map((p, i) => {
          const r = results[i];
          const st = puzzleStart(p);
          return (
            <Link key={p.id} href={`/puzles/ver/${p.id}`} className={`pz-result-board ${r ? (r.clean ? 'ok' : r.solved ? 'meh' : 'ko') : 'skip'}`} title={themeLabel(p.themes.find((th) => THEMES[th])) || ''}>
              <MiniBoard fen={st?.fen || p.fen} size={68} flip={st?.setup?.color === 'w'} mark={st?.setup?.to} />
              <span className="pz-res-dot"><Icon name={r ? (r.solved ? 'check' : 'x') : 'more'} size={11} strokeWidth={3} /></span>
            </Link>
          );
        })}
      </div>

      <div className="pz-result-actions">
        {out.passed && nextIsNew ? (
          <button className="btn btn-primary btn-lg pz-go" onClick={toMap}>
            {out.worldDone ? t('Al nuevo mundo') : t('Continuar')} <Icon name="arrow-right" size={15} />
          </button>
        ) : (
          <button className="btn btn-primary btn-lg" onClick={onAgain}><Icon name="retry" size={15} /> {t('Otra vez')}</button>
        )}
        {out.passed && nextIsNew && <button className="btn btn-lg" onClick={onAgain}><Icon name="retry" size={15} /> {t('Repetir')}</button>}
        {!(out.passed && nextIsNew) && <button className="btn btn-lg btn-ghost" onClick={toMap}><Icon name="map" size={15} /> {t('Mapa')}</button>}
      </div>
    </div>
  );
}

function Nivel() {
  const { id } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [stage, setStage] = useState('loading'); // loading | intro | play | finishing | done
  const [i, setI] = useState(0);
  const [results, setResults] = useState([]);
  const [lives, setLives] = useState(null);
  const [delta, setDelta] = useState(null);
  const [out, setOut] = useState(null);
  const livesRef = useRef(null);
  const started = useRef(null);

  const start = useCallback(async () => {
    setStage('loading');
    setError(null);
    setI(0);
    setResults([]);
    setOut(null);
    setDelta(null);
    try {
      const d = await api('/puzzles/runs', { method: 'POST', body: { node: id } });
      setData(d);
      livesRef.current = d.run.lives;
      setLives(d.run.lives);
      setStage((d.firstTime && d.run.index === 0) || d.run.kind === 'boss' ? 'intro' : 'play');
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  // One run per visit (strict mode would deal two).
  useEffect(() => {
    if (started.current === id) return;
    started.current = id;
    start();
  }, [id, start]);

  const finish = useCallback(async () => {
    setStage('finishing');
    try {
      const r = await api(`/puzzles/runs/${data.run.id}/finish`, { method: 'POST' });
      setOut(r);
      setStage('done');
    } catch (e) {
      setError(e.message);
    }
  }, [data]);

  const onSlip = useCallback(() => {
    livesRef.current = Math.max(0, (livesRef.current ?? 0) - 1);
    setLives(livesRef.current);
    return livesRef.current;
  }, []);

  async function onResult(r) {
    const puzzle = data.puzzles[i];
    const clean = r.solved && !r.mistakes && !r.hints;
    setResults((rs) => { const n = [...rs]; n[i] = { solved: r.solved, clean }; return n; });
    try {
      const a = await api('/puzzles/attempts', { method: 'POST', body: { puzzleId: puzzle.id, runId: data.run.id, mode: 'path', ...r } });
      setDelta(a.delta);
    } catch { /* the finish recounts what the server has */ }
  }

  const isLast = data && i >= data.puzzles.length - 1;
  const bossOut = data?.run.kind === 'boss' && lives === 0;
  const answered = data && results[i] != null;

  function next() {
    if (!answered) return;
    if (isLast || bossOut) return finish();
    setDelta(null);
    setI((x) => x + 1);
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter' && e.key !== 'ArrowRight') return;
      if (stage === 'intro' && e.key === 'Enter') { e.preventDefault(); setStage('play'); }
      else if (stage === 'play' && answered) { e.preventDefault(); next(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (error) {
    return (
      <Frame>
      <div className="card empty">
        <div className="empty-icon"><Icon name="alert" size={20} /></div>
        <h3>{error}</h3>
        <p><Link className="btn btn-sm" href="/puzles"><Icon name="map" size={14} /> {t('Volver al mapa')}</Link></p>
      </div>
      </Frame>
    );
  }
  if (!data || stage === 'loading') return <Frame><div className="center-pad"><div className="spinner" /></div></Frame>;

  const { world, run } = data;
  if (stage === 'intro') return <Frame><Intro data={data} onStart={() => setStage('play')} /></Frame>;
  if (stage === 'done' && out) return <Frame><Results data={data} out={out} results={results} onAgain={() => { started.current = null; start(); }} /></Frame>;

  const puzzle = data.puzzles[i];
  return (
    <Frame game>
      <div className="pz-runbar" style={{ '--w': world.color }}>
        <button className="btn btn-ghost btn-sm btn-icon" onClick={() => router.push('/puzles')} aria-label={t('Volver al mapa')}><Icon name="chevron-left" /></button>
        <span className="pz-world-badge sm"><BiomeIcon slug={world.slug} size={15} /></span>
        <div style={{ minWidth: 0 }}>
          <div className="pz-runbar-t">{run.kind === 'boss' ? t('Jefe · {world}', { world: t(world.name) }) : `${run.node} · ${t(world.name)}`}</div>
          <div className="muted" style={{ fontSize: 12 }}>{run.themes?.length ? run.themes.map((th) => themeLabel(th)).join(' · ') : t(world.focus)}</div>
        </div>
        <div className="pz-runbar-right">
          {run.kind === 'boss' && <Lives left={lives} max={run.lives} />}
          <Pips size={data.puzzles.length} results={results} at={i} />
        </div>
      </div>
      <PuzzleBoard
        key={puzzle.id}
        puzzle={puzzle}
        mode="path"
        lesson={run.themes}
        boss={run.kind === 'boss'}
        onSlip={onSlip}
        onResult={onResult}
        color={world.color}
        side={
          <div className="card pz-lesson" style={{ '--w': world.color }}>
            <span className="pz-world-badge sm"><BiomeIcon slug={world.slug} size={15} /></span>
            <div style={{ minWidth: 0 }}>
              <div className="caption">{run.kind === 'boss' ? t('El jefe · puzle {n} de {total}', { n: i + 1, total: data.puzzles.length }) : t('La lección · puzle {n} de {total}', { n: i + 1, total: data.puzzles.length })}</div>
              <div className="pz-lesson-text">
                {run.themes?.length === 1 && THEMES[run.themes[0]] ? THEMES[run.themes[0]].desc : run.kind === 'boss' ? t('Todo lo del mundo, más difícil. Cada fallo o pista cuesta una vida.') : t(world.intro)}
              </div>
            </div>
          </div>
        }
        after={
          answered && (
            <div className="pz-after">
              {delta != null && <span className={`pz-delta big ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`}>{delta === 0 ? '±0' : `${delta > 0 ? '+' : ''}${delta}`}</span>}
              <span className="muted">{i + 1} de {data.puzzles.length}</span>
              <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} onClick={next} disabled={stage === 'finishing'}>
                {isLast || bossOut ? t('Ver resultado') : t('Siguiente')} <Icon name="arrow-right" size={14} />
              </button>
            </div>
          )
        }
      />
    </Frame>
  );
}

// The intro and the result keep the app's header; solving the puzzles is a
// game screen (no header, no tab bar: the run bar has the way back).
function Frame({ game = false, children }) {
  if (game) {
    return (
      <div className="game-screen">
        <div className="shell">{children}</div>
      </div>
    );
  }
  return (
    <>
      <AppHeader />
      <div className="shell">{children}</div>
    </>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <Nivel />
    </RequireAuth>
  );
}
