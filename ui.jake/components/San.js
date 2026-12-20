// SAN with figurines: "Nf3" -> ♘f3, "exd8=Q+" -> exd8=♕+. The white-piece
// glyphs (U+2654–2658) never get an emoji presentation, and the U+FE0E selector
// pins them to text anyway; they render from the system symbol font
// (--font-figurine), the letters stay in Geist.

import { sanTarget, spotProps } from '@/lib/spot';

const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
const VS = '︎';

// live — point at it to light its square on the board (lib/spot.js)
export function San({ san, className = '', style, live = false }) {
  if (!san) return null;
  const lead = /^[KQRBN]/.test(san) ? san[0] : null;
  let rest = lead ? san.slice(1) : san;
  const promo = rest.match(/=([QRBN])/);
  let tail = null;
  if (promo) {
    tail = rest.slice(promo.index + 2);
    rest = rest.slice(0, promo.index + 1);
  }
  return (
    <span className={`san ${live ? 'spot-ref ' : ''}${className}`} style={style} {...(live ? spotProps(sanTarget(san)) : {})}>
      {lead && <span className="fig">{FIG[lead] + VS}</span>}
      {rest}
      {promo && <span className="fig">{FIG[promo[1]] + VS}</span>}
      {tail}
    </span>
  );
}

// "12. ♘f3" (White's move) / "12… ♘f6" (Black's), from a 1-based ply.
export function MoveLabel({ ply, san, className = '' }) {
  return (
    <span className={className} style={{ whiteSpace: 'nowrap' }}>
      <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.92em' }}>
        {Math.ceil(ply / 2)}{ply % 2 ? '.' : '…'}
      </span>{' '}
      <San san={san} />
    </span>
  );
}

// Text from lib/coach.js marks moves as ⟦Nf3⟧ — render those as SAN, the rest
// as plain text (and **bold** for the few words that carry the point). Moves and
// bare square names («en e5») are live: pointing at them lights the square.
function Plain({ text }) {
  const bits = text.split(/\b([a-h][1-8])\b/);
  if (bits.length === 1) return <span>{text}</span>;
  return (
    <span>
      {bits.map((b, i) => (i % 2 ? <span key={i} className="spot-ref" {...spotProps(b)}>{b}</span> : b))}
    </span>
  );
}

export function Prose({ text }) {
  if (!text) return null;
  const parts = String(text).split(/(⟦[^⟧]+⟧|\*\*[^*]+\*\*)/);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('⟦')) return <San key={i} san={p.slice(1, -1)} live />;
        if (p.startsWith('**')) return <b key={i}><Plain text={p.slice(2, -2)} /></b>;
        return <Plain key={i} text={p} />;
      })}
    </>
  );
}
