import { clockText } from '@/lib/format';
import { t } from '@/lib/i18n';

// The row above and below the board: who plays that side, the material they
// have taken ("♘♙ +2"), and a clock (the review) or a note (Jugar: «piensa…»).
// `avatar` (Jugar's bots: their mascot) takes the colour dot's place; the dot
// then sits on its corner.

const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const PTS = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const FIG = { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕' };

function countPieces(fen) {
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(' ')[0]) {
    const p = ch.toLowerCase();
    if (!(p in START_COUNT)) continue;
    count[ch === p ? 'b' : 'w'][p] += 1;
  }
  return count;
}

// Captured material per side from a FEN: what each side has taken, and the
// point balance. `baseFen` is where the game started (a position from the
// analysis board, an endgame drill); without it, the usual starting position.
export function material(fen, baseFen = null) {
  const count = countPieces(fen);
  const base = baseFen ? countPieces(baseFen) : { w: START_COUNT, b: START_COUNT };
  const took = { w: '', b: '' };
  const pts = { w: 0, b: 0 };
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    took.w += FIG[t].repeat(Math.max(0, base.b[t] - count.b[t])); // black pieces White took
    took.b += FIG[t].repeat(Math.max(0, base.w[t] - count.w[t]));
    pts.w += PTS[t] * count.w[t];
    pts.b += PTS[t] * count.b[t];
  }
  return { took, diff: pts.w - pts.b };
}

export function PlayerStrip({ name, rating, clock, active, color, took, adv, note = null, avatar = null }) {
  return (
    <div className={`player-strip${avatar ? ' with-avatar' : ''}`}>
      {avatar ? (
        <span className="strip-avatar">
          {avatar}
          <span className={`piece-dot ${color}`} />
        </span>
      ) : (
        <span className={`piece-dot ${color}`} style={{ width: 12, height: 12 }} />
      )}
      <span className="name">{name}</span>
      {rating != null && <span className="rating">{rating}</span>}
      {took && <span className="material" aria-label={t('material capturado')}>{took}</span>}
      {adv > 0 && <span className="mono muted" style={{ fontSize: 12 }}>+{adv}</span>}
      {clock != null && <span className={`clock ${active ? 'active' : ''}`}>{clockText(clock)}</span>}
      {note && <span className="strip-note">{note}</span>}
    </div>
  );
}
