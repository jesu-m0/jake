import { Chess } from 'chess.js';

// Client-side threat helpers built on chess.js. No engine involved: these are
// exact facts about which pieces attack/defend a square, plus a lightweight
// "hanging piece" heuristic. The heuristic intentionally ignores pins,
// discovered attacks, overloaded defenders and in-between checks — it's a visual
// aid, not a verdict. The real verdicts come from Stockfish (the badges/coach).

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

// Who controls `square`, split by colour, plus the piece sitting on it (if any).
// A same-colour attacker of an occupied square is really a *defender* of it;
// callers decide how to label that based on point of view.
export function inspectSquare(fen, square) {
  const chess = new Chess(fen);
  const piece = chess.get(square) || null; // { type, color } | null
  return {
    piece,
    whiteAttackers: chess.attackers(square, 'w'),
    blackAttackers: chess.attackers(square, 'b'),
  };
}

// True when the inspected square is worth pinning a highlight on: it holds a
// piece, or at least one side hits it (useful on empty squares too).
export function worthInspecting(info) {
  return !!(info.piece || info.whiteAttackers.length || info.blackAttackers.length);
}

// Loose pieces on the board (both colours), by the simple exchange rule:
//   - attacked by the enemy AND
//   - undefended, OR takeable by a cheaper piece, OR piled on (more attackers
//     than defenders and the cheapest attacker isn't more valuable).
// Kings are skipped (they can't be "won"). Returns [{ square, color }].
export function hangingPieces(fen) {
  const chess = new Chess(fen);
  const out = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      const { square, type, color } = cell;
      const enemy = color === 'w' ? 'b' : 'w';
      const attackers = chess.attackers(square, enemy);
      if (attackers.length === 0) continue;
      const defenders = chess.attackers(square, color);
      const value = VALUE[type];
      const cheapestAttacker = Math.min(...attackers.map((sq) => VALUE[chess.get(sq).type]));
      if (
        defenders.length === 0 ||
        cheapestAttacker < value ||
        (attackers.length > defenders.length && cheapestAttacker <= value)
      ) {
        out.push({ square, color });
      }
    }
  }
  return out;
}
