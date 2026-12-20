'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { Mascot } from './Mascot';
import { reducedMotion, takeTravel } from './PuzzleFx';
import { t } from '@/lib/i18n';

// «El camino»: the worlds one under another, each a winding track of seven
// stops (six levels and the boss) like the map of a platform game. Passed
// stops are filled with the world's colour and show their stars; the one you
// are on carries the pawn; closed ones are grey with a lock. A few line
// drawings of the world's landscape sit beside the track (houses in the
// village, pines in the forest…), faint, so the colour stays a detail.

// Track width: 320 fits a 360 px phone with the page padding; wider screens
// get a wider swing. STEP = vertical distance between stops.
const NARROW = 320;
const WIDE = 460;
const STEP = 96;
const TOP = 56;

function useTrackWidth() {
  const [w, setW] = useState(NARROW);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 720px)');
    const on = () => setW(mq.matches ? WIDE : NARROW);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return w;
}

// Landscape glyphs, 24×24 stroke drawings.
const BIOME = {
  aldea: <><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></>,
  bosque: <><path d="M12 3 6 12h3l-4 6h14l-4-6h3z" /><path d="M12 18v3" /></>,
  rio: <><path d="M2 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0" /><path d="M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" /></>,
  cuevas: <><path d="M6 3h12l4 6-10 12L2 9z" /><path d="M2 9h20" /><path d="M12 21 8 9l4-6 4 6z" /></>,
  castillo: <><path d="M5 21V8h2V5h2v3h2V5h2v3h2V5h2v3h2v13z" /><path d="M10 21v-4a2 2 0 0 1 4 0v4" /></>,
  montana: <><path d="M2 20 9 8l4 6 3-4 6 10z" /><path d="M7.4 11.4 9 8l1.8 3" /></>,
  llanura: <><circle cx="12" cy="9" r="4" /><path d="M2 19h20" /><path d="M5 15.5h14" /></>,
  volcan: <><path d="M3 21 9 10h6l6 11z" /><path d="M12 7c0-2 2-2 2-4" /><path d="M9.5 7c0-1.5-1.5-2-1.5-3.5" /></>,
  nubes: <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />,
  cumbre: <><path d="M3 21 12 7l9 14z" /><path d="M12 7V2l5 2-5 2" /></>,
  estrellas: <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />,
  trono: <><path d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.29l4.28-3.66a.5.5 0 0 1 .8.52l-2.84 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.28 3.66a1 1 0 0 0 1.52-.29z" /><path d="M5 21h14" /></>,
};

export function BiomeIcon({ slug, size = 22, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={style}>
      {BIOME[slug] || null}
    </svg>
  );
}

export function Stars({ n, max = 3, size = 12, className = '' }) {
  return (
    <span className={`pz-stars ${className}`} aria-label={t('{n} de {total} estrellas', { n, total: max })}>
      {Array.from({ length: max }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden className={i < n ? 'on' : ''}>
          <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
        </svg>
      ))}
    </span>
  );
}

// Stop positions along the track. Each world starts its swing on the side
// the previous one ended, so the worlds read as one long road.
function layout(count, worldIndex, W) {
  const phase = worldIndex % 2 === 0 ? 0 : Math.PI;
  const amp = W * 0.29;
  return Array.from({ length: count }, (_, i) => ({
    x: W / 2 + amp * Math.sin(i * 1.05 + phase),
    y: TOP + i * STEP,
  }));
}

function trackPath(pts) {
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    d += ` C ${a.x} ${a.y + STEP * 0.55}, ${b.x} ${b.y - STEP * 0.55}, ${b.x} ${b.y}`;
  }
  return d;
}

function World({ w, wi, prev, current, onPick, W, travel }) {
  const pts = layout(w.nodes.length, wi, W);
  const height = TOP + (w.nodes.length - 1) * STEP + 64;
  const ref = useRef(null);
  // Drawn when it scrolls into view: the stops pop in one after another and the
  // walked road paints itself.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: '0px 0px -12% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The coloured stretch: the road already walked, up to the stop you're on
  // (or the last one passed).
  const passed = w.nodes.reduce((k, n, i) => (n.passed ? i : k), -1);
  const here = w.nodes.findIndex((n) => n.id === current);
  const reached = Math.max(passed, here);

  // The trip after a level (PuzzleMap): within this world the pawn walks from
  // the level just played to the next one while that stretch of road paints
  // itself; coming from the previous world it drops onto the first stop.
  const tv = travel && (travel.toW === wi || travel.fromW === wi) ? travel : null;
  const walking = tv && tv.fromW === wi && tv.toW === wi && tv.phase !== 'done';
  const arriving = tv && tv.toW === wi && tv.fromW !== wi;
  const leaving = tv && tv.fromW === wi && tv.toW !== wi && tv.phase !== 'done';
  const doneTo = walking ? tv.fromI : reached;
  const doneD = doneTo > 0 ? trackPath(pts.slice(0, doneTo + 1)) : null;
  const segD = walking && tv.toI > tv.fromI ? trackPath(pts.slice(tv.fromI, tv.toI + 1)) : null;
  const travelerAt = walking ? pts[tv.phase === 'start' ? tv.fromI : tv.toI] : null;

  const cls = ['pz-world', w.open ? '' : 'locked', w.done ? 'done' : '', seen ? 'seen' : '', arriving && tv.phase !== 'start' ? 'just-opened' : ''].filter(Boolean).join(' ');

  return (
    <section ref={ref} className={cls} style={{ '--w': w.color }} id={`mundo-${w.n}`}>
      <header className="pz-world-head">
        <span className="pz-world-badge"><BiomeIcon slug={w.slug} size={20} /></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="caption">{t('Mundo {n}', { n: w.n })}</div>
          <div className="pz-world-name">{t(w.name)}</div>
          <div className="pz-world-focus">{t(w.focus)} <span className="mono">· {w.band[0]}–{w.band[1]}</span></div>
        </div>
        <div className="pz-world-score">
          {w.open ? (
            <>
              <span className="mono"><Icon name="star" size={12} /> {w.stars}/{w.maxStars}</span>
              {w.done && <span className="pz-done"><Icon name="check" size={12} /> {t('Superado')}</span>}
            </>
          ) : (
            <span className="pz-lock"><Icon name="lock" size={13} /> {t('Cerrado')}</span>
          )}
        </div>
        {w.open && <span className="pz-world-bar"><span style={{ width: seen ? `${(w.stars / w.maxStars) * 100}%` : 0 }} /></span>}
      </header>
      {!w.open && prev && <p className="pz-world-gate">{t('Derrota al jefe de {world} para entrar.', { world: t(prev.name) })}</p>}

      <div className="pz-track" style={{ width: W, height }}>
        <svg className="pz-track-svg" width={W} height={height} aria-hidden>
          {/* landscape, on the side the track isn'tv */}
          {pts.map((p, i) => {
            const k = [1.7, 1.2, 1.45, 1.05][i % 4];
            const left = p.x > W / 2;
            const x = left ? p.x - 64 - 24 * k - (i % 3) * 18 : p.x + 52 + (i % 3) * 18;
            return (
              <g key={`b${i}`} className="pz-biome" style={{ '--i': i }} transform={`translate(${x} ${p.y - 12 * k + (i % 2 ? 18 : -8)}) scale(${k})`}>
                <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">{BIOME[w.slug]}</g>
              </g>
            );
          })}
          <path d={trackPath(pts)} className="pz-road" />
          {doneD && <path d={doneD} pathLength="1" className="pz-road-done" />}
          {segD && <path d={segD} pathLength="1" className={`pz-road-done draw${tv.phase === 'go' ? ' go' : ''}`} />}
        </svg>
        {w.nodes.map((n, i) => {
          const p = pts[i];
          const isCurrent = n.id === current;
          const boss = n.kind === 'boss';
          // A stop opened by this trip keeps its lock until the pawn gets there.
          const fresh = tv && tv.toW === wi && tv.unlocked?.includes(n.id);
          const shut = !n.unlocked || (fresh && tv.phase !== 'done');
          const justPassed = tv && tv.fromW === wi && i === tv.fromI && tv.phase !== 'start';
          const nodeCls = [
            'pz-node', boss ? 'boss' : '', n.passed ? 'passed' : '', shut ? 'closed' : 'open',
            isCurrent && !tv ? 'current' : '', isCurrent && tv?.phase === 'done' ? 'current' : '',
            fresh && tv.phase === 'done' ? 'just-unlocked' : '', justPassed ? 'just-passed' : '',
          ].filter(Boolean).join(' ');
          const showHere = isCurrent && (!tv || (tv.phase === 'done' && !arriving));
          return (
            <div key={n.id} className="pz-stop" style={{ left: p.x, top: p.y, '--i': i }}>
              {showHere && <Mascot size={38} mood="idle" bob color={w.color} className="pz-here" />}
              {arriving && isCurrent && tv.phase !== 'start' && <Mascot size={38} mood="happy" color={w.color} className="pz-here drop" />}
              {leaving && i === tv.fromI && <Mascot size={38} mood="happy" color={w.color} className={`pz-here${tv.phase === 'go' ? ' leave' : ''}`} />}
              <button className={nodeCls} onClick={() => onPick(n, w)} aria-label={boss ? t('Jefe del mundo {n}', { n: w.n }) : t('Nivel {id}', { id: n.id })}>
                {shut ? <Icon name="lock" size={16} /> : boss ? <Icon name="crown" size={24} /> : <span className="num">{n.index + 1}</span>}
              </button>
              {!shut && (n.passed || n.plays > 0) && <Stars n={n.stars} size={boss ? 13 : 11} className={justPassed ? 'pop' : ''} />}
              {boss && <span className="pz-stop-label">{t('Jefe')}</span>}
            </div>
          );
        })}
        {travelerAt && (
          <span className={`pz-traveler${tv.phase === 'go' ? ' go' : ''}`} style={{ left: travelerAt.x, top: travelerAt.y }}>
            <Mascot size={38} mood="happy" color={w.color} />
          </span>
        )}
      </div>
    </section>
  );
}

// Where a node id sits: [world index, node index].
function locate(path, id) {
  for (let wi = 0; wi < path.worlds.length; wi++) {
    const i = path.worlds[wi].nodes.findIndex((n) => n.id === id);
    if (i >= 0) return [wi, i];
  }
  return null;
}

// onArrive(node, world) — after the trip, the next stop (to open its card).
export function PuzzleMap({ path, onPick, onArrive }) {
  const ref = useRef(null);
  const W = useTrackWidth();
  const [travel, setTravel] = useState(null);
  const noteRef = useRef(undefined);

  // Coming back from a passed level: play the trip, then open the next stop.
  // Otherwise just open on the world you're in (only when it's out of sight).
  // The note is read once into a ref: strict mode runs this effect twice and
  // the second run must see the same trip, not an already emptied storage.
  useEffect(() => {
    if (noteRef.current === undefined) noteRef.current = takeTravel();
    const note = noteRef.current;
    const from = note && locate(path, note.from);
    const to = note && locate(path, note.to);
    if (!note || !from || !to || note.from === note.to || reducedMotion()) {
      const el = ref.current?.querySelector('.pz-node.current');
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.8) el.scrollIntoView({ block: 'center' });
      return undefined;
    }
    const tr = { fromW: from[0], fromI: from[1], toW: to[0], toI: to[1], unlocked: note.unlocked || [], phase: 'start' };
    setTravel(tr);
    const timers = [];
    timers.push(setTimeout(() => {
      const el = ref.current?.querySelector(`#mundo-${path.worlds[to[0]].n} .pz-stop:nth-of-type(${to[1] + 1})`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 60));
    timers.push(setTimeout(() => setTravel((x) => x && { ...x, phase: 'go' }), 700));
    timers.push(setTimeout(() => setTravel((x) => x && { ...x, phase: 'done' }), 1900));
    timers.push(setTimeout(() => {
      const w = path.worlds[to[0]];
      onArrive?.(w.nodes[to[1]], w);
    }, 2700));
    timers.push(setTimeout(() => setTravel(null), 3200));
    return () => timers.forEach(clearTimeout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pz-map" ref={ref}>
      {path.worlds.map((w, wi) => (
        <World key={w.n} w={w} wi={wi} W={W} prev={path.worlds[wi - 1]} current={path.current} onPick={onPick} travel={travel} />
      ))}
      <div className="pz-map-end">
        <Icon name="trophy" size={18} /> Doce mundos, {path.maxStars} estrellas. Llevas {path.totalStars}.
      </div>
    </div>
  );
}
