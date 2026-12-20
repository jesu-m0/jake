// The control map: for every square, how many pieces of each side can take part
// in a capture there — the numbers you count before an exchange — and, for one
// square, the exchange itself step by step. chess.js only, no engine.
//
// It counts the way you count by hand, which is not chess.attackers():
//  - batteries count: two rooks on a file, a queen behind a bishop, a bishop
//    behind a pawn. The one behind joins once the one in front has captured.
//  - a piece pinned to its own king doesn't count (it can't legally capture),
//    unless the capture keeps it on the pin line.
// Still a counting aid, not a verdict: checks, overloaded defenders and
// in-between moves are ignored. lib/see.js (the coach's) stays the plain
// version, in step with api.jake.

import { Chess } from 'chess.js';
import { VALUE } from './see';

const FILES = 'abcdefgh';
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? FILES[f] + (r + 1) : null);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const other = (c) => (c === 'w' ? 'b' : 'w');

// Pinned pieces → the squares they may still capture on (the pin line, pinner
// included), walking out from each king.
function pinLines(chess) {
  const out = {};
  for (const color of ['w', 'b']) {
    const king = chess.findPiece({ type: 'k', color })[0];
    if (!king) continue;
    const kf = FILES.indexOf(king[0]);
    const kr = +king[1] - 1;
    for (const [df, dr] of DIRS) {
      const slider = df && dr ? 'b' : 'r';
      const line = [];
      let own = null;
      for (let i = 1; ; i++) {
        const sq = at(kf + df * i, kr + dr * i);
        if (!sq) break;
        line.push(sq);
        const p = chess.get(sq);
        if (!p) continue;
        if (p.color === color) {
          if (own) break;
          own = sq;
          continue;
        }
        if (own && (p.type === 'q' || p.type === slider)) out[own] = new Set(line);
        break;
      }
    }
  }
  return out;
}

const free = (pins, from, to) => !pins[from] || pins[from].has(to);

// Squares of the pieces of each side that bear on `sq`, layer by layer
// (batteries), lifted off the board as they're found and put back at the end.
function bearers(chess, sq, pins) {
  const out = { w: [], b: [] };
  const lifted = [];
  for (let layer = 0; layer < 8; layer++) {
    const now = [];
    for (const color of ['w', 'b']) {
      for (const from of chess.attackers(sq, color)) if (free(pins, from, sq)) now.push(from);
    }
    if (!now.length) break;
    for (const from of now) {
      const p = chess.get(from);
      out[p.color].push(from);
      lifted.push([from, p]);
      chess.remove(from);
    }
  }
  for (const [from, p] of lifted) chess.put(p, from);
  return out;
}

// The same pieces with where they stand in the queue: layer 0 hits `sq` now;
// a higher layer is behind another piece on the same line (a battery, «rayos
// X») and joins once that one has gone — `front` is the piece in its way.
export function bearersDetail(fen, sq) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }
  const pins = pinLines(chess);
  const out = [];
  const lifted = [];
  const tf = FILES.indexOf(sq[0]);
  const tr = +sq[1] - 1;
  for (let layer = 0; layer < 8; layer++) {
    const now = [];
    for (const color of ['w', 'b']) {
      for (const from of chess.attackers(sq, color)) if (free(pins, from, sq)) now.push(from);
    }
    if (!now.length) break;
    for (const from of now) {
      const p = chess.get(from);
      out.push({ from, color: p.color, type: p.type, layer, front: null });
      lifted.push([from, p]);
      chess.remove(from);
    }
  }
  for (const [from, p] of lifted) chess.put(p, from);
  // The piece in front: the first one met walking from the bearer to `sq`.
  for (const b of out) {
    if (!b.layer) continue;
    const ff = FILES.indexOf(b.from[0]);
    const fr = +b.from[1] - 1;
    const df = Math.sign(tf - ff);
    const dr = Math.sign(tr - fr);
    for (let i = 1; i < 8; i++) {
      const s2 = at(ff + df * i, fr + dr * i);
      if (!s2 || s2 === sq) break;
      if (chess.get(s2)) { b.front = s2; break; }
    }
  }
  return out;
}

const countOn = (chess, sq, pins) => {
  const b = bearers(chess, sq, pins);
  return { w: b.w.length, b: b.b.length };
};

// { w: [squares], b: [squares] } bearing on one square — the pieces behind the
// map's numbers, to ring them on the board.
export function bearersOn(fen, sq) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { w: [], b: [] };
  }
  return bearers(chess, sq, pinLines(chess));
}

// The pieces of each side that bear on `sq`, in the order they'd take part:
// the ones hitting it now before the ones behind them, cheapest first within a
// row (the king, if it's there, last). Piece types: { w: ['p', 'n'], b: ['b'] }.
function queueOn(chess, sq, pins) {
  const out = { w: [], b: [] };
  const lifted = [];
  for (let layer = 0; layer < 8; layer++) {
    const now = [];
    for (const color of ['w', 'b']) {
      for (const from of chess.attackers(sq, color)) if (free(pins, from, sq)) now.push(from);
    }
    if (!now.length) break;
    const row = now.map((from) => chess.get(from)).sort((x, y) => VALUE[x.type] - VALUE[y.type]);
    for (const p of row) out[p.color].push(p.type);
    for (const from of now) {
      lifted.push([from, chess.get(from)]);
      chess.remove(from);
    }
  }
  for (const [from, p] of lifted) chess.put(p, from);
  return out;
}

// The control map with, per side, the pieces behind each number in the order
// they'd take part (`pieces`) and so the one that would take first (`first`):
// { [square]: { w, b, first: { w, b }, pieces: { w: [], b: [] } } }, piece
// types. For the «Bordes» aid (Board.js).
export function controlDetail(fen) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return {};
  }
  const pins = pinLines(chess);
  const out = {};
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const sq = at(f, r);
      if (chess.get(sq)?.type === 'k') continue;
      const q = queueOn(chess, sq, pins);
      if (!q.w.length && !q.b.length) continue;
      out[sq] = { w: q.w.length, b: q.b.length, first: { w: q.w[0] || null, b: q.b[0] || null }, pieces: q };
    }
  }
  return out;
}

// { [square]: { w, b } } for every square someone bears on. Squares with a
// king are left out: counting "attackers of the king" is just check.
export function controlMap(fen) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return {};
  }
  const pins = pinLines(chess);
  const out = {};
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const sq = at(f, r);
      if (chess.get(sq)?.type === 'k') continue;
      const n = countOn(chess, sq, pins);
      if (n.w || n.b) out[sq] = n;
    }
  }
  return out;
}

function cheapest(chess, sq, color, pins) {
  let best = null;
  for (const from of chess.attackers(sq, color)) {
    if (!free(pins, from, sq)) continue;
    const p = chess.get(from);
    if (!best || VALUE[p.type] < VALUE[best.p.type]) best = { from, p };
  }
  return best;
}

// The exchange on the piece standing on `sq`: its enemy starts, both sides
// capture with their cheapest piece and either may stop when going on loses.
//   side     — who starts (the piece's enemy); toMove — whether it's their turn
//   count    — { attack, defend } from the control map
//   steps    — every capture available, in order: { san, color, piece, captured }
//   played   — how many of them get played (the rest: going on would lose)
//   net      — what `side` nets if it starts (< 0: starting loses)
//   gained / lost — piece types `side` takes / gives up in the played part
export function exchangeOn(fen, sq) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const target = chess.get(sq);
  if (!target || target.type === 'k') return null;
  const pins = pinLines(chess);
  const side = other(target.color);
  const n = countOn(chess, sq, pins);

  const steps = [];
  let onSquare = target;
  let mover = side;
  for (let d = 0; d < 32; d++) {
    const att = cheapest(chess, sq, mover, pins);
    if (!att) break;
    chess.remove(att.from);
    chess.put(att.p, sq);
    // The king only captures last: never onto a square still covered.
    if (att.p.type === 'k' && cheapest(chess, sq, other(mover), pins)) {
      chess.put(onSquare, sq);
      chess.put(att.p, att.from);
      break;
    }
    steps.push({ from: att.from, color: mover, piece: att.p.type, captured: onSquare.type });
    onSquare = att.p;
    mover = other(mover);
  }

  // best[d]: what the side capturing at step d nets from there on, free to stop.
  const val = steps.map((s) => VALUE[s.captured]);
  const best = new Array(steps.length + 1).fill(0);
  for (let d = steps.length - 1; d >= 1; d--) best[d] = Math.max(0, val[d] - best[d + 1]);
  const net = steps.length ? val[0] - best[1] : 0;
  let played = steps.length ? 1 : 0;
  while (played < steps.length && val[played] - best[played + 1] > 0) played++;

  const gained = [];
  const lost = [];
  steps.slice(0, played).forEach((s) => (s.color === side ? gained : lost).push(s.captured));

  return {
    square: sq,
    piece: target,
    side,
    toMove: fen.split(' ')[1] === side,
    count: { attack: n[side], defend: n[target.color] },
    steps: steps.map((s) => ({ ...s, san: sanOf(s, sq, steps) })),
    played,
    net,
    gained,
    lost,
  };
}

// "Nxe5", "dxe5"; the origin file (or rank) when two pieces of a kind take part.
function sanOf(s, sq, steps) {
  if (s.piece === 'p') return `${s.from[0]}x${sq}`;
  const twin = steps.find((t) => t !== s && t.color === s.color && t.piece === s.piece);
  const dis = !twin ? '' : twin.from[0] !== s.from[0] ? s.from[0] : s.from[1];
  return `${s.piece.toUpperCase()}${dis}x${sq}`;
}
