// The bots below Stockfish's weakest setting. Skill Level 0 still plays like a
// club player: against it a beginner (~350 on chess.com) has no game. These
// play like people at that level instead — they hang pieces, miss captures,
// and still take what's left hanging most of the time:
//
//   - with probability `slip`, a PLAUSIBLE move with no look at its safety:
//     captures, checks, development, central pawns are likelier than shuffling
//     a rook or walking the king (a random legal move is too random: no one
//     plays a3-a4-Ra3 at any level);
//   - otherwise one of the engine's top lines (MultiPV), the worse ones less
//     likely the more they lose (softmax over centipawns at temperature `temp`).
//
// Pure: the caller asks the engine (/analysis/position) and passes the lines.

import { Chess } from 'chess.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function weightedPick(items, weights, rand) {
  const total = weights.reduce((a, w) => a + w, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

// A move a beginner might play from `fen`, as UCI. Legal, plausible, unchecked.
export function plausibleMove(fen, rand = Math.random) {
  const c = new Chess(fen);
  const moves = c.moves({ verbose: true });
  if (!moves.length) return null;
  const fullmove = +fen.split(' ')[5] || 1;
  const early = fullmove <= 10;
  const back = c.turn() === 'w' ? '1' : '8';
  const weights = moves.map((m) => {
    let w = 1;
    if (m.captured) w += 3 + VAL[m.captured];
    if (m.san.endsWith('#')) w += 8;
    else if (m.san.endsWith('+')) w += 2;
    if (m.promotion) w += m.promotion === 'q' ? 6 : -0.5;
    if (m.san.startsWith('O-O')) w += 3;
    else if (m.piece === 'k') w *= 0.3;
    if (early && (m.piece === 'n' || m.piece === 'b') && m.from[1] === back) w += 3;
    if (early && m.piece === 'p' && 'cdef'.includes(m.to[0])) w += 1.5;
    if (m.piece === 'r' && early && !m.captured) w *= 0.4;
    return Math.max(0.05, w);
  });
  return weightedPick(moves, weights, rand).lan;
}

// Engine lines (White-perspective { cp, mate, uci }) → the move to play.
function pickLine(lines, color, temp, rand) {
  const score = (l) => {
    const s = l.mate != null ? Math.sign(l.mate) * (100000 - Math.abs(l.mate) * 100) : l.cp ?? 0;
    return color === 'w' ? s : -s;
  };
  const usable = lines.filter((l) => l.uci);
  if (!usable.length) return null;
  const best = Math.max(...usable.map(score));
  const weights = usable.map((l) => Math.exp(-Math.min(3000, best - score(l)) / temp));
  return weightedPick(usable, weights, rand).uci;
}

// cfg = { slip, temp }; lines = the engine's MultiPV answer for `fen`.
export function weakMove(fen, lines, cfg, rand = Math.random) {
  const color = fen.split(' ')[1];
  if (rand() < cfg.slip || !lines?.length) return plausibleMove(fen, rand);
  return pickLine(lines, color, cfg.temp, rand) || plausibleMove(fen, rand);
}
