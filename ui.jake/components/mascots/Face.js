// The face every mascot shares (app/mascotas). One set of rules for the five
// moods, so 50 different bodies react the same way:
//   idle · happy · think · sad · wow
// Coordinates are in the mascot's 100×100 viewBox. `x, y` is the point between
// the eyes, `gap` the distance between them, `s` the eye scale, `ms` the mouth
// scale (defaults to s) and `mouthY` how far below the eyes the mouth sits.

export const INK = '#17171c';

const r1 = (n) => Math.round(n * 100) / 100;

// Eye radius per style, used to place brows, cheeks and tears.
const ER = { oval: 4.1, dot: 2.7, sleepy: 3.6, big: 6.6, pixel: 3.8, cat: 6 };

function eye(style, cx, cy, s, mood, c) {
  const { eyeInk, arcInk, sclera, iris, lid, side, pupilInk, pupil: pk, keepSclera } = c;
  const hl = (x, y, r = 1.15) => <circle cx={r1(x)} cy={r1(y)} r={r1(r * s)} fill="#fff" />;
  const arc = (w, h, sw) => (
    <path
      d={`M${r1(cx - w * s)} ${r1(cy + 1.2 * s)}Q${r1(cx)} ${r1(cy - h * s)} ${r1(cx + w * s)} ${r1(cy + 1.2 * s)}`}
      stroke={arcInk}
      strokeWidth={r1(sw * s)}
      fill="none"
      strokeLinecap="round"
    />
  );

  if (style === 'pixel') {
    const px = (x, y, w, h) => <rect x={r1(x)} y={r1(y)} width={r1(w)} height={r1(h)} fill={eyeInk} />;
    if (mood === 'happy') {
      return (
        <path
          d={`M${r1(cx - 3.4 * s)} ${r1(cy + 1.8 * s)}L${r1(cx)} ${r1(cy - 1.8 * s)}L${r1(cx + 3.4 * s)} ${r1(cy + 1.8 * s)}`}
          stroke={arcInk}
          strokeWidth={r1(2.6 * s)}
          fill="none"
          strokeLinecap="square"
        />
      );
    }
    if (mood === 'think') return px(cx - 0.6 * s, cy - 5.4 * s, 4.4 * s, 7.6 * s);
    if (mood === 'sad') return px(cx - 2.2 * s, cy - 0.4 * s, 4.4 * s, 4.4 * s);
    if (mood === 'wow') return px(cx - 3.2 * s, cy - 4.8 * s, 6.4 * s, 9.6 * s);
    return px(cx - 2.2 * s, cy - 3.8 * s, 4.4 * s, 7.6 * s);
  }

  if (style === 'big' || style === 'cat') {
    const cat = style === 'cat';
    const R = (cat ? 6 : 6.6) * s;
    const white = cat ? (
      <ellipse cx={r1(cx)} cy={r1(cy)} rx={r1(5.2 * s)} ry={r1(R)} fill={sclera} />
    ) : (
      <circle cx={r1(cx)} cy={r1(cy)} r={r1(R)} fill={sclera} />
    );
    if (mood === 'happy') return keepSclera ? <>{white}{arc(cat ? 3.8 : 4.4, cat ? 3.4 : 3.8, 2.4)}</> : arc(cat ? 4.4 : 5, cat ? 4.8 : 5.4, 2.6);
    let dx = 0;
    let dy = 0.6 * s;
    if (mood === 'think') { dx = 2 * s; dy = -2 * s; }
    if (mood === 'sad') dy = 2.2 * s;
    if (side) dx += side * s;
    const px = cx + dx;
    const py = cy + dy;
    const wow = mood === 'wow';
    let pupil;
    if (cat) {
      pupil = wow
        ? <circle cx={r1(px)} cy={r1(py)} r={r1(3 * s)} fill={eyeInk} />
        : <ellipse cx={r1(px)} cy={r1(py)} rx={r1(1.4 * s)} ry={r1(4.4 * s)} fill={eyeInk} />;
    } else if (iris) {
      pupil = (
        <>
          <circle cx={r1(px)} cy={r1(py)} r={r1((wow ? 3 : 4) * s)} fill={iris} />
          <circle cx={r1(px)} cy={r1(py)} r={r1((wow ? 1.4 : 2) * s)} fill={eyeInk} />
        </>
      );
    } else {
      pupil = <circle cx={r1(px)} cy={r1(py)} r={r1((wow ? 2.2 : 3.4) * s * pk)} fill={eyeInk} />;
    }
    return (
      <>
        {white}
        {pupil}
        {hl(px + 1.2 * s, py - 1.4 * s, 1.1)}
        {mood === 'sad' && lid && (
          <path
            d={`M${r1(cx - R - 0.3)} ${r1(cy - 1.2 * s)}A${r1(R + 0.3)} ${r1(R + 0.3)} 0 0 1 ${r1(cx + R + 0.3)} ${r1(cy - 1.2 * s)}Z`}
            fill={lid}
          />
        )}
      </>
    );
  }

  // oval · dot · sleepy
  const dot = style === 'dot';
  if (mood === 'happy') return dot ? arc(2.8, 3.4, 2) : arc(3.6, 4.4, 2.4);
  if (mood === 'wow') {
    return (
      <>
        <circle cx={r1(cx)} cy={r1(cy)} r={r1((dot ? 3.6 : 4.6) * s)} fill="#fff" stroke={eyeInk} strokeWidth={r1(1.3 * s)} />
        <circle cx={r1(cx)} cy={r1(cy + 0.3 * s)} r={r1((dot ? 1.6 : 2.2) * s)} fill={pupilInk || eyeInk} />
      </>
    );
  }
  let ox = 0;
  let oy = 0;
  if (mood === 'think') { ox = 1.3 * s; oy = -1.4 * s; }
  if (mood === 'sad') oy = 1.4 * s;
  if (side) ox += side * 0.6 * s;
  const ex = cx + ox;
  const ey = cy + oy;
  if (dot) return <circle cx={r1(ex)} cy={r1(ey)} r={r1(2.6 * s)} fill={eyeInk} />;
  if (style === 'sleepy' && (mood === 'idle' || mood === 'think')) {
    const r = 3.6 * s;
    return (
      <>
        <path d={`M${r1(ex - r)} ${r1(ey)}A${r1(r)} ${r1(r)} 0 0 0 ${r1(ex + r)} ${r1(ey)}Z`} fill={eyeInk} />
        <path d={`M${r1(ex - r - 0.8 * s)} ${r1(ey)}H${r1(ex + r + 0.8 * s)}`} stroke={eyeInk} strokeWidth={r1(1.4 * s)} strokeLinecap="round" />
      </>
    );
  }
  const sad = mood === 'sad';
  return (
    <>
      <ellipse cx={r1(ex)} cy={r1(ey)} rx={r1((sad ? 3 : 3.3) * s)} ry={r1((sad ? 3.5 : 4.1) * s)} fill={eyeInk} />
      {hl(ex + 1.1 * s, ey - 1.5 * s)}
    </>
  );
}

function mouthShape(mood, x, my, ms, w, color, haloW = 0) {
  const sw = 2 * ms + haloW;
  const stroke = { stroke: color, strokeWidth: r1(sw), fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };
  if (mood === 'happy') {
    const d = `M${r1(x - 5 * ms * w)} ${r1(my - ms)}Q${r1(x)} ${r1(my + 7.5 * ms)} ${r1(x + 5 * ms * w)} ${r1(my - ms)}Z`;
    if (haloW) return <path d={d} fill={color} stroke={color} strokeWidth={haloW} strokeLinejoin="round" />;
    return (
      <>
        <path d={d} fill={color} />
        <ellipse cx={r1(x)} cy={r1(my + 2 * ms)} rx={r1(2.3 * ms * w)} ry={r1(1.05 * ms)} fill="#ff7b8a" />
      </>
    );
  }
  if (mood === 'wow') {
    return <ellipse cx={r1(x)} cy={r1(my + ms)} rx={r1(2.3 * ms + haloW / 2)} ry={r1(2.9 * ms + haloW / 2)} fill={color} />;
  }
  if (mood === 'think') return <path d={`M${r1(x - 1.2 * ms)} ${r1(my + 1.2 * ms)}L${r1(x + 4 * ms)} ${r1(my + 0.2 * ms)}`} {...stroke} />;
  if (mood === 'sad') {
    return <path d={`M${r1(x - 3.6 * ms * w)} ${r1(my + 2.4 * ms)}Q${r1(x)} ${r1(my - 1.4 * ms)} ${r1(x + 3.6 * ms * w)} ${r1(my + 2.4 * ms)}`} {...stroke} />;
  }
  return <path d={`M${r1(x - 3.6 * ms * w)} ${r1(my)}Q${r1(x)} ${r1(my + 3.6 * ms)} ${r1(x + 3.6 * ms * w)} ${r1(my)}`} {...stroke} />;
}

export function Face({
  x = 50,
  y = 45,
  gap = 16,
  s = 1,
  ms,
  mood = 'idle',
  eyes = 'oval',
  mouth = true,
  mouthY = 9,
  mw = 1,
  ink = INK,
  eyeInk,
  arcInk,
  mouthInk,
  sclera = '#fff',
  iris = null,
  lid = null,
  pupil = 1,
  pupilInk = null,
  keepSclera = false,
  side = 0,
  cheeks = true,
  cheekColor = '#ff8a9a',
  brows = null,
  browInk,
  lashes = false,
  tilt = 0,
  single = false,
  halo = null,
  think = [80, 16],
  tear = true,
}) {
  const m = ms ?? s;
  const eI = eyeInk || ink;
  const c = { eyeInk: eI, arcInk: arcInk || eI, sclera, iris, lid, side, pupilInk, pupil, keepSclera };
  const er = (ER[eyes] || 4) * s;
  const lx = single ? x : x - gap / 2;
  const rx = single ? x : x + gap / 2;
  const my = y + mouthY;
  const mI = mouthInk || ink;
  const bI = browInk || eI;

  // Brows: worried on sad (inner ends up); `brows="grumpy"` frowns when calm.
  let browEls = null;
  const by = y - er - 2.2 * s;
  const bw = Math.max(3.2, er * 0.85);
  const browPath = (d) => <path d={d} stroke={bI} strokeWidth={r1(1.8 * s)} fill="none" strokeLinecap="round" />;
  if (mood === 'sad') {
    browEls = (
      <>
        {browPath(`M${r1(lx - bw)} ${r1(by + 1.2 * s)}L${r1(lx + bw * 0.8)} ${r1(by - 1.4 * s)}`)}
        {!single && browPath(`M${r1(rx + bw)} ${r1(by + 1.2 * s)}L${r1(rx - bw * 0.8)} ${r1(by - 1.4 * s)}`)}
      </>
    );
  } else if (brows === 'grumpy' && mood !== 'happy') {
    browEls = (
      <>
        {browPath(`M${r1(lx - bw)} ${r1(by - 1.2 * s)}L${r1(lx + bw * 0.8)} ${r1(by + 1 * s)}`)}
        {!single && browPath(`M${r1(rx + bw)} ${r1(by - 1.2 * s)}L${r1(rx - bw * 0.8)} ${r1(by + 1 * s)}`)}
      </>
    );
  }

  const lash = (ex, dir) => (
    <path
      d={`M${r1(ex + dir * er * 0.7)} ${r1(y - er * 0.65)}l${r1(dir * 2 * s)} ${r1(-1.7 * s)}M${r1(ex + dir * er * 0.2)} ${r1(y - er * 0.98)}l${r1(dir * 1.1 * s)} ${r1(-2 * s)}`}
      stroke={eI}
      strokeWidth={r1(1.2 * s)}
      strokeLinecap="round"
    />
  );

  const showCheeks = cheeks && (mood === 'happy' || mood === 'wow' || cheeks === 'always');
  const cheekY = y + er + 1.6 * s;

  return (
    <g transform={tilt ? `rotate(${tilt} ${x} ${y})` : undefined}>
      {showCheeks && (
        <g fill={cheekColor} opacity={mood === 'idle' || mood === 'think' || mood === 'sad' ? 0.35 : 0.6}>
          <ellipse cx={r1(single ? x - er - 1 : lx - er * 0.55)} cy={r1(single ? y + er * 0.5 : cheekY)} rx={r1((single ? 1.6 : 1) * 3 * Math.min(s, 1))} ry={r1(1.8 * Math.min(s, 1))} />
          <ellipse cx={r1(single ? x + er + 1 : rx + er * 0.55)} cy={r1(single ? y + er * 0.5 : cheekY)} rx={r1((single ? 1.6 : 1) * 3 * Math.min(s, 1))} ry={r1(1.8 * Math.min(s, 1))} />
        </g>
      )}
      <g className={mood === 'happy' ? undefined : 'm-eyes'}>
        {eye(eyes, lx, y, s, mood, c)}
        {!single && eye(eyes, rx, y, s, mood, c)}
      </g>
      {lashes && mood !== 'happy' && (
        <>
          {lash(lx, -1)}
          {!single && lash(rx, 1)}
        </>
      )}
      {browEls}
      {mouth && (
        <>
          {halo && mouthShape(mood, x, my, m, mw, halo, 2.6)}
          {mouthShape(mood, x, my, m, mw, mI)}
        </>
      )}
      {mood === 'think' && think && (
        <g fill="#a1a1aa">
          <circle className="mz-pop" cx={think[0] - 5} cy={think[1] + 7} r="1.8" />
          <circle className="mz-pop mz-pop-2" cx={think[0]} cy={think[1]} r="2.9" />
        </g>
      )}
      {mood === 'sad' && tear && (
        <path
          className="mz-tear"
          d={`M${r1(lx - er * 0.5)} ${r1(cheekY - 1.6 * s)}q${r1(2 * s)} ${r1(2.8 * s)} 0 ${r1(4 * s)}q${r1(-2 * s)} ${r1(-1.2 * s)} 0 ${r1(-4 * s)}z`}
          fill="#7cc4ff"
        />
      )}
    </g>
  );
}
