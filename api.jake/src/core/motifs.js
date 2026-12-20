// Tactical-motif tagging for training puzzles. Deterministic and engine-free:
// given the position before the user's mistake and the move Stockfish wanted
// instead, name WHAT the best move achieves — mate, fork, discovered attack,
// pin, skewer, winning a hanging piece, or a plain tactical capture.
//
// Same philosophy as ui.jake/lib/coach.js: chess.js facts only, no guessing.
// The heuristics deliberately ignore deep tactics (sacrifices, overloading);
// anything unrecognized stays null and the trainer files it under "Otros".
// The verdict that the move IS best already came from Stockfish.

const { Chess } = require('chess.js');

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

const MOTIFS = ['mate', 'fork', 'discovered', 'pin', 'skewer', 'hanging', 'capture'];

// ── square math (0..7 files a..h, 0..7 ranks 1..8) ─────────────────────────
const fileOf = (sq) => sq.charCodeAt(0) - 97;
const rankOf = (sq) => sq.charCodeAt(1) - 49;
const sqName = (f, r) => String.fromCharCode(97 + f) + String.fromCharCode(49 + r);
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;

const DIRS = {
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
};
DIRS.q = [...DIRS.r, ...DIRS.b];

// Is `mid` strictly between `a` and `b` on one straight line (rank/file/diag)?
function between(a, b, mid) {
  const df = Math.sign(fileOf(b) - fileOf(a));
  const dr = Math.sign(rankOf(b) - rankOf(a));
  if (df === 0 && dr === 0) return false;
  const stepsF = Math.abs(fileOf(b) - fileOf(a));
  const stepsR = Math.abs(rankOf(b) - rankOf(a));
  if (df !== 0 && dr !== 0 && stepsF !== stepsR) return false; // not a line
  let f = fileOf(a) + df;
  let r = rankOf(a) + dr;
  while (onBoard(f, r) && !(f === fileOf(b) && r === rankOf(b))) {
    if (sqName(f, r) === mid) return true;
    f += df;
    r += dr;
  }
  return false;
}

// All pieces of `color` on the board as [{ square, type }].
function piecesOf(chess, color) {
  const out = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color) out.push({ square: cell.square, type: cell.type });
    }
  }
  return out;
}

// Fork: from its new square the moved piece attacks 2+ enemy pieces that are
// each worth taking (more valuable than the forker, undefended, or the king).
function isFork(after, dest, moverColor, enemyColor) {
  const moved = after.get(dest);
  if (!moved) return false;
  let targets = 0;
  for (const e of piecesOf(after, enemyColor)) {
    if (!after.attackers(e.square, moverColor).includes(dest)) continue;
    const worthIt =
      e.type === 'k' ||
      VALUE[e.type] > VALUE[moved.type] ||
      after.attackers(e.square, enemyColor).length === 0;
    if (worthIt) targets += 1;
  }
  return targets >= 2;
}

// Pin / skewer: the moved piece is a slider and its ray now runs through two
// enemy pieces. King or bigger piece BEHIND -> pin; bigger in FRONT -> skewer.
function pinOrSkewer(after, dest, enemyColor) {
  const moved = after.get(dest);
  if (!moved || !DIRS[moved.type]) return null;
  for (const [df, dr] of DIRS[moved.type]) {
    let f = fileOf(dest) + df;
    let r = rankOf(dest) + dr;
    let first = null;
    while (onBoard(f, r)) {
      const p = after.get(sqName(f, r));
      if (p) {
        if (p.color !== enemyColor) break; // own piece blocks the ray
        if (!first) {
          first = p;
        } else {
          if (p.type === 'k' || VALUE[p.type] > VALUE[first.type]) return 'pin';
          if (VALUE[first.type] > VALUE[p.type]) return 'skewer';
          break;
        }
      }
      f += df;
      r += dr;
    }
  }
  return null;
}

// Discovered attack: vacating `from` opens one of our sliders onto a valuable
// enemy piece it could not see before (the from-square sat on the ray).
function isDiscovered(before, after, from, dest, moverColor, enemyColor) {
  for (const e of piecesOf(after, enemyColor)) {
    if (e.type !== 'k' && VALUE[e.type] < 3) continue;
    const now = after.attackers(e.square, moverColor);
    if (now.length === 0) continue;
    const prev = new Set(before.attackers(e.square, moverColor));
    for (const s of now) {
      if (s === dest || prev.has(s)) continue;
      const t = after.get(s)?.type;
      if ((t === 'q' || t === 'r' || t === 'b') && between(s, e.square, from)) return true;
    }
  }
  return false;
}

// Tag the motif of `bestUci` in `fenBefore`. `evalBefore` is the stored eval of
// the position (White's perspective) — a forced mate for the mover tags 'mate'
// even when the mate is several moves deep. Returns one of MOTIFS or null.
function detectMotif({ fenBefore, bestUci, evalBefore, color }) {
  if (!bestUci) return null;
  let before;
  try {
    before = new Chess(fenBefore);
  } catch {
    return null;
  }
  const after = new Chess(fenBefore);
  let mv;
  try {
    mv = after.move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] });
  } catch {
    return null; // stored best move doesn't apply — don't guess
  }

  const moverColor = color;
  const enemyColor = moverColor === 'w' ? 'b' : 'w';
  const dest = mv.to;

  // Mate: delivered on the spot, or the position held a forced mate the best
  // move keeps on track (eval is White-perspective; positive favors White).
  if (after.isCheckmate()) return 'mate';
  const mateFor = evalBefore?.mate;
  if (mateFor !== null && mateFor !== undefined && Math.abs(mateFor) >= 1) {
    if ((mateFor > 0) === (moverColor === 'w')) return 'mate';
  }

  if (isFork(after, dest, moverColor, enemyColor)) return 'fork';
  if (isDiscovered(before, after, mv.from, dest, moverColor, enemyColor)) return 'discovered';

  const ps = pinOrSkewer(after, dest, enemyColor);
  if (ps) return ps;

  if (mv.captured) {
    const defenders = before.attackers(mv.to, enemyColor).length;
    if (defenders === 0 || VALUE[mv.captured] > VALUE[mv.piece]) return 'hanging';
    return 'capture';
  }

  return null;
}

module.exports = { detectMotif, MOTIFS };
