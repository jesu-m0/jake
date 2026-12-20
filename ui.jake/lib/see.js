// Static exchange evaluation on chess.js — the "who wins the trade on this
// square" arithmetic. Same algorithm as api.jake core/analyze.js: both sides
// recapture with their cheapest attacker and may stop when going on loses.
// Attackers are read off the board (chess.attackers), so pins and x-rays are
// ignored: a heuristic, always paired with the engine's verdict by callers.

import { Chess } from 'chess.js';

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function cheapestAttacker(chess, square, color) {
  let best = null;
  for (const sq of chess.attackers(square, color)) {
    const p = chess.get(sq);
    if (p && (!best || VALUE[p.type] < VALUE[best.piece.type])) best = { sq, piece: p };
  }
  return best;
}

// Material `side` nets by starting captures on `square` (0 if it can't or
// shouldn't). `fen` can be any position; whose turn it is doesn't matter.
export function staticExchange(fen, square, side) {
  let c;
  try {
    c = new Chess(fen);
  } catch {
    return 0;
  }
  const target = c.get(square);
  if (!target) return 0;
  const gain = [];
  let onSquare = VALUE[target.type];
  let mover = side;
  for (let d = 0; d < 32; d++) {
    const att = cheapestAttacker(c, square, mover);
    if (!att) break;
    gain.push(d === 0 ? onSquare : onSquare - gain[d - 1]);
    onSquare = VALUE[att.piece.type];
    c.remove(att.sq);
    c.put(att.piece, square);
    mover = mover === 'w' ? 'b' : 'w';
  }
  if (gain.length === 0) return 0;
  for (let d = gain.length - 1; d > 0; d--) gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
  return gain[0];
}

// Is the piece on `square` en prise — can its enemy win material there?
export function isHanging(fen, square) {
  let c;
  try {
    c = new Chess(fen);
  } catch {
    return false;
  }
  const p = c.get(square);
  if (!p || p.type === 'k') return false;
  return staticExchange(fen, square, p.color === 'w' ? 'b' : 'w') > 0;
}

// The mover's pieces (knight or bigger) the opponent can win right after a
// move, [{ square, type, points }] biggest first, net of `took` (what the move
// captured) and ≥ 2. Only LEGAL captures count. Same as api.jake analyze.js.
function offered(fenAfter, color, took = 0) {
  const opp = color === 'w' ? 'b' : 'w';
  const c = new Chess(fenAfter);
  const squares = new Set(c.moves({ verbose: true }).filter((m) => m.captured && m.captured !== 'p').map((m) => m.to));
  const out = [];
  for (const sq of squares) {
    const p = c.get(sq);
    if (!p || p.type === 'k') continue;
    const points = staticExchange(fenAfter, sq, opp) - took;
    if (points >= 2) out.push({ square: sq, type: p.type, points });
  }
  return out.sort((a, b) => b.points - a.points);
}

// A real piece sacrifice by the move `uci` from `fen`: { square, type, points }
// or null — api.jake core/analyze.js `sacrificeOf`, rule for rule: something
// goes for ≥ 2, some other move kept everything safe (a fork isn't a choice),
// and a piece LEFT BEHIND (not the one moved) also needs a new threat — not
// en prise already in `prevFen`, the position before their last move (skipped
// without it) — and taking it mustn't simply hang a piece worth as much back
// (a counter-threat isn't a sacrifice).
export function sacrificeOf(fen, uci, prevFen = null) {
  let before;
  try {
    before = new Chess(fen);
  } catch {
    return null;
  }
  const moves = before.moves({ verbose: true });
  const mv = moves.find((m) => m.lan === uci);
  if (!mv) return null;
  const opp = mv.color === 'w' ? 'b' : 'w';
  const offers = offered(mv.after, mv.color, mv.captured ? VALUE[mv.captured] : 0);
  if (!offers.length) return null;
  const kept = moves.some((alt) => alt.lan !== mv.lan && !offered(alt.after, mv.color, alt.captured ? VALUE[alt.captured] : 0).length);
  if (!kept) return null;
  const after = new Chess(mv.after);
  return offers.find((offer) => {
    if (offer.square === mv.to) return true;
    if (prevFen) {
      const was = new Chess(prevFen).get(offer.square);
      if (was && was.color === mv.color && was.type === offer.type &&
          staticExchange(prevFen, offer.square, opp) >= 2) return false;
    }
    return after.moves({ verbose: true }).filter((m) => m.to === offer.square).some((take) => {
      const c = new Chess(take.after);
      return !c.board().flat().some((p) => p && p.color === take.color && p.type !== 'k' &&
        p.square !== offer.square && staticExchange(take.after, p.square, mv.color) >= VALUE[offer.type]);
    });
  }) || null;
}
