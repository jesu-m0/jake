'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Chess } from 'chess.js';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Icon } from '@/components/Icon';
import { IdeaBoard, IdeaSteps } from '@/components/OpeningIdea';
import { PlayBoard } from '@/components/PlayBoard';
import { Prose, San } from '@/components/San';
import { TrainHead } from '@/components/TrainHead';
import { GameBar } from '@/components/GameBar';
import { COACH, MascotAvatar } from '@/components/mascots';
import { Confetti } from '@/components/PuzzleFx';
import { LEVELS, eloText } from '@/lib/levels';
import { PIECE } from '@/lib/coach';
import { joinAnd, t, tmap, tp } from '@/lib/i18n';
import { LESSONS, STOP_PLY, WHY, lessonSteps, loadStars, openingGoals, pieceName, saveStars, starsFor, undefendedNow } from '@/lib/openingLessons';

// The opening trainer: pick an opening, play its first 12 moves against a
// beginner bot with the play coach on, and watch the goals of the opening tick
// off as you go — develop, castle, connect the rooks, the queen without hurry,
// nothing left undefended, no material lost. At move 12 the game stops and
// the goals become stars (best per opening, on this device). The goals are
// lib/openingLessons.js; the game is PlayBoard with `prefix` + `stopAtPly`.
//
// The goal most needed is «No dejes nada sin defensa»: right after a move
// of yours that takes the defence away from something, the panel says what
// («Al jugar ♘g5, el peón de e4 se queda sin defensa») — before the rival
// takes it, which is where the coach's verdict comes in.

const LEVEL_IDS = ['novato', 'aprendiz', 'aficionado', 'club', 'fuerte'];
const RIVALS = LEVELS.filter((l) => LEVEL_IDS.includes(l.id));
const LEVEL_KEY = 'jake.op.level';
const AMBER = 'rgba(242, 201, 76, 1)';
const ring = (rgb) => ({ boxShadow: `inset 0 0 0 3.5px ${rgb}, inset 0 0 0 5px rgba(0, 0, 0, 0.35)` });

const colorOf = (lesson, choice) => lesson.color || choice;
const sideName = (c) => (c === 'w' ? t('blancas') : t('negras'));

// The opening's moves, numbered: «1. e4 e5 2. ♘f3 ♘c6 3. ♗c4».
function Line({ moves }) {
  if (!moves.length) return <span className="muted">{t('Posición inicial')}</span>;
  return (
    <span className="op-line">
      {moves.map((m, i) => (
        <span key={i}>
          {i % 2 === 0 && <span className="mono muted">{i / 2 + 1}.</span>}
          <San san={m} />
        </span>
      ))}
    </span>
  );
}

function Stars({ n, size = 14, animate = false }) {
  return (
    <span className={`op-stars${animate ? ' animate' : ''}`} aria-label={t('{n} de 3 estrellas', { n })}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? 'on' : ''} style={{ '--d': `${0.35 + i * 0.28}s` }}>
          <Icon name="star" size={size} />
        </span>
      ))}
    </span>
  );
}

// ── the setup ──────────────────────────────────────────────────────────────

// Desktop puts the diagram in the board column; a phone, inside the card,
// right above the steps it acts out. Only one is mounted.
function useWide() {
  const query = '(min-width: 960px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

function Setup({ lesson, onLesson, level, onLevel, colorChoice, onColor, stars, onStart }) {
  const color = colorOf(lesson, colorChoice);
  const orientation = color === 'b' ? 'black' : 'white';
  const steps = useMemo(() => lessonSteps(lesson, color), [lesson, color]);
  const [step, setStep] = useState(0);
  const wide = useWide();
  const explain = useRef(null);
  function pick(l) {
    if (l.id === lesson.id) return;
    onLesson(l);
    setStep(0);
    // On a phone the diagram is below the list: go to it, it's about to play.
    if (!wide) setTimeout(() => explain.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }
  const idea = <IdeaBoard lesson={lesson} steps={steps} step={Math.min(step, steps.length - 1)} onStep={setStep} orientation={orientation} />;
  return (
    <>
      <TrainHead title={t('Aperturas')} sub={t('Las 12 primeras jugadas, con objetivos. Elige con qué abrir.')} />
      <div className="split">
        {wide && <div className="board-col op-board">{idea}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div className="op-lessons">
            {LESSONS.map((l, i) => (
              <button key={l.id} className="op-lesson" aria-pressed={lesson.id === l.id} onClick={() => pick(l)} style={{ '--i': i }}>
                <span className="op-lesson-top">
                  {l.color ? <span className={`piece-dot ${l.color === 'w' ? 'white' : 'black'}`} /> : <Icon name="board" size={13} />}
                  <span className="op-lesson-name">{l.name}</span>
                </span>
                <Line moves={l.moves} />
                <Stars n={stars[l.id] || 0} size={11} />
              </button>
            ))}
          </div>

          <div className="card card-pad play-setup">
            <div ref={explain} className="op-explain">
              <Teacher lesson={lesson} step={steps[Math.min(step, steps.length - 1)]} />
              {!wide && idea}
              <IdeaSteps lesson={lesson} steps={steps} step={Math.min(step, steps.length - 1)} onStep={setStep} />
            </div>
            {!lesson.color && (
              <div>
                <div className="caption" style={{ marginBottom: 8 }}>{t('Juegas con')}</div>
                <div className="tabs tabs-block">
                  {[['w', 'Blancas'], ['b', 'Negras']].map(([k, label]) => (
                    <button key={k} className={colorChoice === k ? 'active' : ''} onClick={() => onColor(k)}>
                      <span className={`piece-dot ${k === 'w' ? 'white' : 'black'}`} />
                      {t(label)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <div className="caption" style={{ marginBottom: 8 }}>{t('Rival')}</div>
              <div className="tabs tabs-block op-rivals">
                {RIVALS.map((l) => (
                  <button key={l.id} className={level.id === l.id ? 'active' : ''} onClick={() => onLevel(l)} title={l.hint}>
                    {l.label} <span className="mono muted" style={{ fontSize: 11 }}>{eloText(l)}</span>
                  </button>
                ))}
              </div>
            </div>
            <p className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
              {t('El entrenador va contigo: comenta cada jugada y, si te equivocas, te deja deshacerla. A la jugada 12 se para y cuentan los objetivos.')}
            </p>
            <button className="btn btn-primary btn-lg btn-block" onClick={onStart}>{t('Empezar')}</button>
          </div>
        </div>
      </div>
    </>
  );
}

// Tic-Tac, the coach, is the one explaining the opening (2026-11-24):
// its face and its line follow the step on the board — pleased with the idea,
// thinking through the plan, alarmed at «Cuidado».
const TEACH = {
  idea: { mood: 'happy', say: () => t('Te explico la idea') },
  plan: { mood: 'think', say: (l, n) => t('El plan, paso {n}', { n }) },
  watch: { mood: 'wow', say: () => t('¡Cuidado con esto!') },
};
function Teacher({ lesson, step }) {
  const teach = TEACH[step?.kind] || TEACH.idea;
  return (
    <div className="op-teacher">
      <MascotAvatar id={COACH} mood={teach.mood} size={44} jumpKey={`${lesson.id}-${step?.kind}-${step?.n}`} />
      <div style={{ minWidth: 0 }}>
        <div className="op-teacher-say" key={`${lesson.id}-${step?.kind}-${step?.n}`}>{teach.say(lesson, step?.n)}</div>
        <div className="caption">{lesson.name} · {lesson.color ? t('con {side}', { side: sideName(lesson.color) }) : t('con el color que elijas')}</div>
      </div>
    </div>
  );
}

// ── the goals, while you play ──────────────────────────────────────────────

function GoalIcon({ state }) {
  // keyed by state: a goal that just ticks remounts and plays its pop
  if (state === 'done') return <span key="d" className="og-mark done"><Icon name="check" size={12} strokeWidth={2.6} /></span>;
  if (state === 'fail') return <span key="f" className="og-mark fail"><Icon name="x" size={12} strokeWidth={2.6} /></span>;
  return <span key="t" className="og-mark" />;
}

function Goals({ goals, ply }) {
  const moveNo = Math.min(12, Math.ceil(ply / 2));
  return (
    <>
      <div className="og-head">
        <span className="caption">{t('Objetivos')}</span>
        <span className="mono muted" style={{ fontSize: 12 }}>{t('jugada {n} de 12', { n: moveNo })}</span>
      </div>
      <div className="og-bar" aria-hidden><i style={{ width: `${Math.min(100, (ply / STOP_PLY) * 100)}%` }} /></div>
      <ul className="og-list">
        {goals.map((g) => (
          <li key={g.id} className={`og-row ${g.state}`}>
            <GoalIcon state={g.state} />
            <span className="og-label">{g.label}</span>
            {g.id === 'dev' ? (
              <span className="og-pips" aria-label={g.detail}>
                {[0, 1, 2, 3].map((k) => <i key={k} className={k < g.n ? 'on' : ''} />)}
              </span>
            ) : (
              g.detail && <span className="og-detail mono">{g.detail}</span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

// The same goals, squeezed under the board for phones (the board sticks to the
// top there and covers the side column): six marks with a word each, and the
// nudge when your last move left something without a defender.
const SHORT = tmap({ dev: 'Piezas', castle: 'Enroque', rooks: 'Torres', queen: 'Dama', alone: 'Defensa', material: 'Material' });

function lastOwn(moves, from, color) {
  for (let i = moves.length - 1; i >= from; i--) if (moves[i].color === color) return i;
  return -1;
}

function Nudge({ moves, at, items }) {
  const v = { san: `⟦${moves[at].san}⟧`, what: joinAnd(items.map((x) => t('{piece} de {sq}', { piece: PIECE[x.type].el, sq: x.square }))) };
  const text = items.some((x) => x.attacked)
    ? tp(items.length, 'Al jugar {san}, {what} se queda sin defensa, y el rival ya apunta ahí.', 'Al jugar {san}, {what} se quedan sin defensa, y el rival ya apunta ahí.', v)
    : tp(items.length, 'Al jugar {san}, {what} se queda sin defensa. Todavía no pasa nada, pero tenlo en cuenta.', 'Al jugar {san}, {what} se quedan sin defensa. Todavía no pasa nada, pero tenlo en cuenta.', v);
  return <span><Prose text={text} /></span>;
}

function GoalsBar({ progress, color }) {
  const { moves, fen, from, end } = progress;
  const status = useMemo(() => openingGoals({ moves, fen, color, from, final: !!end }), [moves, fen, color, from, end]);
  const at = lastOwn(moves, from, color);
  const fresh = end ? [] : status.alone.filter((x) => x.by.i === at);
  return (
    <div className="op-under">
      <div className="op-under-row">
        {status.goals.map((g) => (
          <span key={g.id} className={`op-under-goal ${g.state}`}>
            <GoalIcon state={g.state} />
            {g.id === 'dev' ? `${SHORT.dev} ${g.n}/4` : SHORT[g.id]}
          </span>
        ))}
      </div>
      {fresh.length > 0 && (
        <div className="op-nudge op-nudge-sm" key={`n${at}`}>
          <Icon name="alert" size={14} />
          <Nudge moves={moves} at={at} items={fresh} />
        </div>
      )}
    </div>
  );
}

function GoalsPanel({ lesson, progress, color, reveal, onReveal }) {
  const { moves, fen, from } = progress;
  const status = useMemo(() => openingGoals({ moves, fen, color, from }), [moves, fen, color, from]);
  const loose = useMemo(() => undefendedNow(fen, color), [fen, color]);
  const [planOpen, setPlanOpen] = useState(false);

  // The nudge: what your LAST move left without a defender.
  const lastMine = lastOwn(moves, from, color);
  const fresh = status.alone.filter((x) => x.by.i === lastMine);

  return (
    <div className="card card-pad op-panel">
      <Goals goals={status.goals} ply={moves.length} />

      {fresh.length > 0 && (
        <div className="op-nudge" key={`n${lastMine}`}>
          <Icon name="alert" size={15} />
          <Nudge moves={moves} at={lastMine} items={fresh} />
        </div>
      )}

      <div className="op-loose">
        <span className="muted">{t('Sin defensa ahora:')}</span>
        {loose.length === 0 ? (
          <span className="op-loose-none">{t('nada')}</span>
        ) : (
          <>
            {loose.slice(0, 4).map((x) => (
              <span key={x.square} className={`chip${x.attacked ? ' op-chip-hot' : ''}`}>{pieceName(x.type)} {x.square}</span>
            ))}
            <button className="btn btn-ghost btn-sm" onClick={onReveal} aria-pressed={reveal}>
              <Icon name="eye" size={14} /> {reveal ? t('Ocultar') : t('Ver')}
            </button>
          </>
        )}
      </div>

      <button className="op-plan-toggle" onClick={() => setPlanOpen((o) => !o)} aria-expanded={planOpen}>
        <Icon name="bulb" size={14} /> {lesson.id === 'libre' ? t('El plan de la apertura') : t('El plan de la {name}', { name: lesson.name })}
        <Icon name={planOpen ? 'chevron-up' : 'chevron-down'} size={14} style={{ marginLeft: 'auto' }} />
      </button>
      {planOpen && (
        <ul className="op-plan" style={{ marginTop: 0 }}>
          {lesson.plan.map((p) => <li key={p.text}>{p.text}</li>)}
        </ul>
      )}
    </div>
  );
}

// ── the result, at move 12 ─────────────────────────────────────────────────

const VERDICT = tmap(['Sigue practicando', 'Vas bien', '¡Muy bien!', '¡Apertura de manual!']);

function Result({ lesson, progress, color, level, onAgain, onPick }) {
  const { moves, fen, from, end } = progress;
  const status = useMemo(() => openingGoals({ moves, fen, color, from, final: true }), [moves, fen, color, from]);
  const stars = starsFor(status.goals);
  const saved = useRef(false);
  const box = useRef(null);
  // On a phone the result is under the board: bring it up (the board stops
  // sticking once the game is over, globals.css .op-mode.ended).
  useEffect(() => {
    if (window.innerWidth > 720) return undefined;
    const id = setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    return () => clearTimeout(id);
  }, []);
  const [best] = useState(() => loadStars()[lesson.id] || 0); // before this game
  useEffect(() => {
    if (saved.current) return;
    saved.current = true;
    saveStars(lesson.id, stars);
  }, [lesson.id, stars]);
  const record = stars > best;
  const missed = status.goals.filter((g) => g.state === 'fail');
  const mated = end?.reason === 'checkmate';
  const won = mated && end.winner === color;

  return (
    <div ref={box} className="card card-pad op-panel op-result">
      {stars >= 2 && <Confetti power={stars === 3 ? 2 : 1} />}
      <Stars n={stars} size={30} animate />
      <div className="op-result-title">{mated ? (won ? t('¡Mate antes de la 12!') : t('Te han dado mate')) : VERDICT[stars]}</div>
      <div className="muted" style={{ fontSize: 12.5, textAlign: 'center' }}>
        {t('{n} de 6 objetivos · {name} contra {rival}', { n: status.goals.filter((g) => g.state === 'done').length, name: lesson.name, rival: level.label })}
        {record ? ` · ${t('¡tu mejor marca!')}` : ''}
      </div>

      <ul className="og-list" style={{ marginTop: 6 }}>
        {status.goals.map((g, k) => (
          <li key={g.id} className={`og-row ${g.state} op-in`} style={{ '--i': k }}>
            <GoalIcon state={g.state} />
            <span className="og-label">{g.label}</span>
            {g.detail && <span className="og-detail mono">{g.detail}</span>}
          </li>
        ))}
      </ul>

      {status.alone.length > 0 && (
        <div className="op-alone">
          <div className="caption">{t('Lo que dejaste sin defensa')}</div>
          {status.alone.slice(0, 4).map((x, k) => (
            <div key={k} style={{ fontSize: 13 }}>
              <span className="mono muted">{Math.ceil((x.by.i + 1) / 2)}.</span> <San san={x.by.san} /> → {t('{piece} de {sq}', { piece: pieceName(x.type), sq: x.square })}
              {x.attacked ? <span style={{ color: 'var(--class-mistake)' }}> · {t('atacado')}</span> : null}
            </div>
          ))}
        </div>
      )}

      {missed.slice(0, 2).map((g) => (
        <p key={g.id} className="op-why"><b>{g.label}.</b> {WHY[g.id]}</p>
      ))}

      <div className="op-result-actions">
        <button className="btn btn-primary" onClick={onAgain}><Icon name="retry" /> {t('Otra vez')}</button>
        <Link className="btn" href={`/jugar?fen=${encodeURIComponent(fen)}&color=${color}`}>
          {t('Seguir jugando')} <Icon name="arrow-right" />
        </Link>
        <button className="btn btn-ghost" onClick={onPick}>{t('Otra apertura')}</button>
      </div>
    </div>
  );
}

// ── the page ───────────────────────────────────────────────────────────────

function Openings() {
  const [lesson, setLesson] = useState(LESSONS[0]);
  const [level, setLevel] = useState(RIVALS.find((l) => l.id === 'aprendiz'));
  const [colorChoice, setColorChoice] = useState('w');
  const [stars, setStars] = useState({});
  const [game, setGame] = useState(null); // { n, lesson, color, level }
  const [progress, setProgress] = useState(null);
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    setStars(loadStars());
    try {
      const saved = RIVALS.find((l) => l.id === localStorage.getItem(LEVEL_KEY));
      if (saved) setLevel(saved);
    } catch { /* private mode */ }
  }, []);
  useEffect(() => setReveal(false), [progress?.fen]);

  function pickLevel(l) {
    setLevel(l);
    try { localStorage.setItem(LEVEL_KEY, l.id); } catch { /* private mode */ }
  }
  function start(l = lesson) {
    setProgress(null);
    setGame((g) => ({ n: (g?.n || 0) + 1, lesson: l, color: colorOf(l, colorChoice), level }));
    window.scrollTo(0, 0);
  }
  function back() {
    setGame(null);
    setProgress(null);
    setStars(loadStars());
    window.scrollTo(0, 0);
  }

  if (!game) {
    return (
      <>
        <AppHeader />
        <div className="shell">
          <Setup
            lesson={lesson}
            onLesson={setLesson}
            level={level}
            onLevel={pickLevel}
            colorChoice={colorChoice}
            onColor={setColorChoice}
            stars={stars}
            onStart={() => start()}
          />
        </div>
      </>
    );
  }

  const { color } = game;
  const extraSquares = {};
  if (reveal && progress) for (const x of undefendedNow(progress.fen, color)) extraSquares[x.square] = ring(AMBER);

  const aside = progress && (
    progress.end ? (
      <Result key={`r${game.n}`} lesson={game.lesson} progress={progress} color={color} level={game.level} onAgain={() => start(game.lesson)} onPick={back} />
    ) : (
      <GoalsPanel lesson={game.lesson} progress={progress} color={color} reveal={reveal} onReveal={() => setReveal((v) => !v)} />
    )
  );

  return (
    <div className="game-screen">
      <div className="shell">
        <GameBar onBack={back} backLabel={t('Aperturas')}>
          <span className="chip">{game.lesson.name} · {sideName(color)}</span>
        </GameBar>
        <div className={`op-mode${progress?.end ? ' ended' : ''}`}>
          <PlayBoard
            key={game.n}
            startFen={new Chess().fen()}
            prefix={game.lesson.moves}
            stopAtPly={STOP_PLY}
            userColor={color}
            skill={game.level.skill ?? 0}
            weak={game.level.weak || null}
            levelLabel={game.level.label}
            levelElo={eloText(game.level)}
            reviewable
            coach
            split
            onProgress={setProgress}
            aside={aside}
            under={progress && !progress.end && <GoalsBar progress={progress} color={color} />}
            extraSquares={extraSquares}
          />
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <Openings />
    </RequireAuth>
  );
}
