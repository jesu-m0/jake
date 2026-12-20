// Small shared bits for the mascots: colors used by several, a four-point
// sparkle, a pointed star and a tiny chess piece that some of them carry.

export const GOLD = '#f2c94c';
export const GOLD_D = '#d9a93a';
export const WHITE = '#f4f4f6';

// Moving parts rotate or scale around a point given in viewBox units.
export const at = (x, y, extra) => ({ transformOrigin: `${x}px ${y}px`, ...extra });

export function Spark({ x, y, r = 4, fill = '#fff', delay = 0, className = 'mz-twinkle' }) {
  return (
    <path
      className={className}
      style={at(x, y, { animationDelay: `${delay}s` })}
      d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`}
      fill={fill}
    />
  );
}

export function starPoints(cx, cy, R, r, n = 5) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rr = i % 2 ? r : R;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

// A pawn about 12 units tall whose base sits on (x, y).
export function TinyPawn({ x, y, fill = WHITE, k = 1 }) {
  return (
    <g fill={fill} transform={`translate(${x} ${y}) scale(${k})`}>
      <circle cx="0" cy="-9" r="3.2" />
      <path d="M-2.4 -6h4.8l1.8 4.6h-8.4z" />
      <rect x="-5" y="-2" width="10" height="2.6" rx="1.3" />
    </g>
  );
}
