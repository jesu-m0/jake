import { useSyncExternalStore } from 'react';
import { Chess } from 'chess.js';
import { bearersDetail, bearersOn } from './control';
import { inspectSquare } from './threats';
import { tmap } from './i18n';

// The board aids behind the # button: which of them are on (the panel under the
// board, components/AidsPanel.js) and what a tapped square draws. One choice for
// every screen, remembered on the device like the piece set.
//
//   counts — the white | black numbers on every square
//   tint   — who owns each square (Board.js), drawn as `tintStyle`:
//            'fill' (blue / red / mixed squares) or 'border' (nested frames, one
//            per piece that reaches, the sides interleaved, and in a corner
//            the cheapest enemy piece that would take there)
//   danger — red rings on loose pieces (review only)
//   lines  — when a square is tapped: 'off' · 'direct' (a line from each piece
//            that bears on it) · 'next' (also, thinner and in a fainter shade of
//            the same colour, where each of them would reach from there)
//   own    — when a square with a piece is tapped, also what that piece does:
//            where it reaches, what it could take, what it guards (yellow)
//   whatif — «¿Y si…?»: picking up a piece colours its moves by what they'd do,
//            and looking at one says why (lib/whatIf.js, Board.js)
//   routine — Jugar: «Antes de mover», the four questions to ask every move,
//            answered for the position (lib/routine.js, components/Routine.js)
//   coords — 'edges' (react-chessboard's own, on the rim) · 'all' (every square
//            carries its name, to learn the board and read the coach's moves)
//   eval   — the eval bar beside the board, on every screen (in Jugar only
//            while the # panel is open: during a game it gives too much away)
//
// PREVIEW ONLY, one of each gets picked and the rest go:
//   ringUi  — how «Bordes» looks: 'frames' (one frame per piece + the one that
//             would take first in a corner) · 'icons' (each frame carries its
//             piece) · 'rows' (no frames: the pieces themselves, small, the
//             bottom side's along the bottom edge and the top side's along the
//             top) · 'tap' (frames + pieces only on the tapped square)
//   whatifUi — 'dots' (only the coloured moves) · 'preview' (+ the note and
//             rings for the move looked at) · 'map' (+ the numbers / colours /
//             frames as they'd be after it)
//   routineUi — 'ask' (the questions, each answer one tap away: the habit is
//             asking them) · 'tell' (answered at once)
//   fillUi  — how «Colores» looks (2026-11-22: the tints were too faint
//             on a coloured board): 'pieces' (the board turns grey, the pieces
//             blue and red, the squares in the same blue and red, stronger) ·
//             'board' (grey board and strong tints, pieces as they are) ·
//             'soft' (the old faint tints over the chosen board)
//   reachUi — how `own` looks: 'rays' (yellow lines out of the piece) ·
//             'squares' (no lines: a dot on each square it reaches, a ring on
//             what it could take, a dashed one on what it guards)

const KEY = 'jake.aids';
export const DEFAULT_AIDS = { counts: true, tint: true, danger: true, lines: 'direct', coords: 'edges', eval: true, tintStyle: 'fill', own: true, whatif: true, routine: true, fillUi: 'pieces', ringUi: 'icons', reachUi: 'rays', whatifUi: 'preview', routineUi: 'ask' };

// «Niveles», the other way to drive the same switches (components/AidsPanel.js,
// variant 'levels'): five steps, each one adds a layer on top of the last — the
// order a beginner learns to look at a position. Picking a level writes these
// keys; anything else the panel shows as «A tu medida».
export const LEVELS = tmap([
  { id: 1, label: 'Casillas', hint: 'El nombre de cada casilla y quién va ganando', aids: { coords: 'all', eval: true, tint: false, counts: false, danger: false, lines: 'off' } },
  { id: 2, label: 'Dominio', hint: 'De qué color es cada casilla: tuya, suya o en disputa', aids: { coords: 'all', eval: true, tint: true, counts: false, danger: false, lines: 'off' } },
  { id: 3, label: 'Conteo', hint: 'Cuántas piezas llegan y cuáles se pueden perder', aids: { coords: 'all', eval: true, tint: true, counts: true, danger: true, lines: 'off' } },
  { id: 4, label: 'Quién llega', hint: 'Al tocar una casilla, una línea desde cada pieza', aids: { coords: 'all', eval: true, tint: true, counts: true, danger: true, lines: 'direct' } },
  { id: 5, label: 'Y después', hint: 'Y adónde llegaría cada una desde allí', aids: { coords: 'all', eval: true, tint: true, counts: true, danger: true, lines: 'next' } },
]);
// ignore — keys this screen doesn't offer (danger in Jugar)
export function levelOf(aids, ignore = []) {
  const hit = LEVELS.find((l) => Object.entries(l.aids).every(([k, v]) => ignore.includes(k) || aids[k] === v));
  return hit ? hit.id : null;
}

let current = null;
const listeners = new Set();

function read() {
  if (current === null) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* private mode / junk */ }
    current = { ...DEFAULT_AIDS, ...(saved && typeof saved === 'object' ? saved : {}) };
  }
  return current;
}

function subscribe(onChange) {
  listeners.add(onChange);
  const onStorage = (e) => { if (e.key === KEY) { current = null; onChange(); } };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function setAids(patch) {
  current = { ...read(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function setAid(key, value) {
  current = { ...read(), [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function useBoardAids() {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_AIDS);
}

// PREVIEW ONLY: which of the two panels to show — 'switches' (one toggle per
// aid) or 'levels' (a five-step ladder). One gets picked; the other goes.
const UI_KEY = 'jake.aidsUi';
const uiListeners = new Set();
const readUi = () => {
  try { return localStorage.getItem(UI_KEY) === 'levels' ? 'levels' : 'switches'; } catch { return 'switches'; }
};
export function setAidsUi(v) {
  try { localStorage.setItem(UI_KEY, v); } catch { /* private mode */ }
  uiListeners.forEach((l) => l());
}
export function useAidsUi() {
  return useSyncExternalStore((cb) => { uiListeners.add(cb); return () => uiListeners.delete(cb); }, readUi, () => 'switches');
}

export const RED = 'rgba(235, 87, 87, 1)';
export const BLUE = 'rgba(91, 155, 213, 1)';
export const YELLOW = 'rgba(242, 201, 76, 1)';
// The follow-up lines: the same colour as the piece's own line, fainter.
export const faded = (rgba) => rgba.replace(/, 1\)$/, ', 0.6)');

// The ring every inspection mode uses: a colour band with a dark edge, readable
// on both square colours.
export const band = (rgb) => `inset 0 0 0 3.5px ${rgb}, inset 0 0 0 5px rgba(0, 0, 0, 0.35)`;

const FILES = 'abcdefgh';
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? FILES[f] + (r + 1) : null);
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const RAYS = { b: AROUND.slice(4), r: AROUND.slice(0, 4), q: AROUND };

// Where the piece on `from` would bear once it stood on `sq` (the board otherwise
// as it is): one line per slider ray, up to the first piece it meets, and a short
// one per knight jump, king step or pawn capture.
function reachFrom(chess, from, sq) {
  const p = chess.get(from);
  if (!p) return [];
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1] - 1;
  const blocked = (s) => s !== from && !!chess.get(s);
  const out = [];
  if (p.type === 'n') {
    for (const [df, dr] of KNIGHT) { const s = at(f + df, r + dr); if (s) out.push({ to: s, knight: true }); }
  } else if (p.type === 'k') {
    for (const [df, dr] of AROUND) { const s = at(f + df, r + dr); if (s && s !== from) out.push({ to: s }); }
  } else if (p.type === 'p') {
    const dr = p.color === 'w' ? 1 : -1;
    for (const df of [-1, 1]) { const s = at(f + df, r + dr); if (s) out.push({ to: s }); }
  } else {
    for (const [df, dr] of RAYS[p.type]) {
      let last = null;
      for (let i = 1; ; i++) {
        const s = at(f + df * i, r + dr * i);
        if (!s) break;
        last = s;
        if (blocked(s)) break;
      }
      if (last) out.push({ to: last });
    }
  }
  return out;
}

// What the piece on `sq` does from where it stands, the outward twin of
// bearersDetail: along each of its lines up to the first piece — an enemy it
// could take, or one of its own it guards — and on through that piece to the
// next one (layer 1: second row, like the x-rays coming in; only when it ends on
// a piece, an empty line behind a piece says nothing). Knights, kings and pawns
// one step; a pawn's pushes come apart (`push`: it walks there, doesn't guard).
//   [{ from, to, hit: 'take' | 'guard' | 'king' (its own) | null, layer, passed: [empty squares], push }]
function pieceReach(chess, sq) {
  const p = chess.get(sq);
  if (!p) return [];
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1] - 1;
  // Guarding its own king means nothing (it can't be taken): just the line.
  const hitOf = (s) => { const q = chess.get(s); return !q ? null : q.color !== p.color ? 'take' : q.type === 'k' ? 'king' : 'guard'; };
  const out = [];
  const one = (s) => s && out.push({ from: sq, to: s, hit: hitOf(s), layer: 0, passed: [] });
  if (p.type === 'n') for (const [df, dr] of KNIGHT) one(at(f + df, r + dr));
  else if (p.type === 'k') for (const [df, dr] of AROUND) one(at(f + df, r + dr));
  else if (p.type === 'p') {
    const dr = p.color === 'w' ? 1 : -1;
    for (const df of [-1, 1]) one(at(f + df, r + dr));
    const s1 = at(f, r + dr);
    if (s1 && !chess.get(s1)) {
      out.push({ from: sq, to: s1, hit: null, layer: 0, passed: [], push: true });
      const s2 = at(f, r + 2 * dr);
      if (r === (p.color === 'w' ? 1 : 6) && s2 && !chess.get(s2)) out.push({ from: s1, to: s2, hit: null, layer: 0, passed: [], push: true });
    }
  } else {
    for (const [df, dr] of RAYS[p.type]) {
      let from = sq;
      let layer = 0;
      let passed = [];
      for (let i = 1; ; i++) {
        const s = at(f + df * i, r + dr * i);
        if (!s) {
          if (!layer && passed.length) out.push({ from, to: passed[passed.length - 1], hit: null, layer, passed: passed.slice(0, -1) });
          break;
        }
        if (!chess.get(s)) { passed.push(s); continue; }
        out.push({ from, to: s, hit: hitOf(s), layer, passed });
        if (layer) break;
        layer = 1;
        from = s;
        passed = [];
      }
    }
  }
  return out;
}

// Pawns that can walk onto `sq` (it must be empty): a pawn moves straight but
// takes diagonally, so it gets there without guarding it — tapping e4 in the
// opening should still show the e2 pawn, and say that it doesn't defend e4.
export function pawnPushesTo(fen, sq) {
  let chess;
  try { chess = new Chess(fen); } catch { return []; }
  if (chess.get(sq)) return [];
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1] - 1;
  const out = [];
  for (const [color, dr, home] of [['w', -1, 1], ['b', 1, 6]]) {
    const one = at(f, r + dr);
    const p1 = one && chess.get(one);
    if (p1) {
      if (p1.type === 'p' && p1.color === color) out.push({ from: one, color });
      continue;
    }
    const two = at(f, r + 2 * dr);
    const p2 = two && chess.get(two);
    if (p2 && p2.type === 'p' && p2.color === color && r + 2 * dr === home) out.push({ from: two, color });
  }
  return out;
}

// Whether a tapped square has anything to show.
export function worthLooking(fen, sq) {
  let chess;
  try { chess = new Chess(fen); } catch { return false; }
  if (chess.get(sq)) return true;
  const by = bearersOn(fen, sq);
  return !!(by.w.length || by.b.length || pawnPushesTo(fen, sq).length);
}

// A slimmer ring for the pieces that only take part later (behind another) or
// only walk there (a pawn push).
const thinBand = (rgb) => `inset 0 0 0 2px ${rgb}, inset 0 0 0 3px rgba(0, 0, 0, 0.3)`;

// What tapping `sq` draws: rings on the pieces that bear on it (red attack, blue
// defend, from the point of view of the piece on it — or the side to move on an
// empty square), the yellow ring on the square, and the lines the aids ask for.
// The same pieces the exchange card counts: batteries in, pinned pieces out.
// Line kinds, thickest = most direct (Board.js MoveLines draws them):
//   main — hits the square now: solid, thick, a dot on the piece
//   xray — behind another piece on the line (bishop behind a pawn, doubled
//          rooks): dashed and thinner, and only up to the piece in front — it
//          joins once that one has gone, and the line from there is the front
//          piece's own
//   push — a pawn that can walk there but doesn't guard it: dotted
//   next — 'next' mode: where each direct piece would reach from the square,
//          hairline, the piece's colour but fainter, a knight in its L
export function inspectDecor(fen, sq, aids) {
  const styles = {};
  const add = (s, st) => { styles[s] = { ...(styles[s] || {}), ...st }; };
  const lines = [];
  let chess;
  try { chess = new Chess(fen); } catch { return { styles, lines }; }
  const info = inspectSquare(fen, sq);
  const pov = info.piece ? info.piece.color : fen.split(' ')[1];
  const lineMode = aids?.lines || 'off';
  const role = (c) => (c === pov ? BLUE : RED);
  for (const b of bearersDetail(fen, sq)) {
    const color = role(b.color);
    const xray = b.layer > 0 && b.front;
    add(b.from, { boxShadow: (xray ? thinBand : band)(color) });
    if (lineMode === 'off') continue;
    if (xray) {
      lines.push({ from: b.from, to: b.front, color, kind: 'xray' });
      continue;
    }
    lines.push({ from: b.from, to: sq, color, kind: 'main', knight: b.type === 'n' });
    if (lineMode === 'next') {
      // Attackers' and defenders' follow-ups often share squares: `side` nudges
      // each to its own side of the path so the two colours don't blend.
      for (const x of reachFrom(chess, b.from, sq)) lines.push({ from: sq, to: x.to, color: faded(color), kind: 'next', knight: !!x.knight, side: color === RED ? 1 : -1 });
    }
  }
  for (const p of pawnPushesTo(fen, sq)) {
    const color = role(p.color);
    add(p.from, { boxShadow: thinBand(color) });
    if (lineMode !== 'off') lines.push({ from: p.from, to: sq, color, kind: 'push' });
  }
  // What the tapped piece does, in yellow like its square (aids.own). The second
  // row only in 'next', as for the pieces coming in. The marks ride on the
  // square's style as --reach; Board's Square draws them (and so they also
  // arrive through the review's squareStyles).
  if (aids?.own && info.piece) {
    const rays = aids.reachUi !== 'squares';
    for (const x of pieceReach(chess, sq)) {
      if (x.layer && lineMode !== 'next') continue;
      if (rays) {
        const kind = x.push ? 'opush' : x.layer ? 'oxray' : 'own';
        lines.push({ from: x.from, to: x.to, color: YELLOW, kind, tip: !x.hit && !x.push });
        if (x.hit && x.hit !== 'king' && !x.layer) add(x.to, { '--reach': x.hit });
      } else if (x.push) add(x.to, { '--reach': 'step' });
      else if (x.layer) { if (x.hit !== 'king') add(x.to, { '--reach': 'far' }); }
      else {
        for (const e of x.passed) add(e, { '--reach': 'move' });
        if (x.hit !== 'king') add(x.to, { '--reach': x.hit || 'move' });
      }
    }
  }
  add(sq, { boxShadow: band(YELLOW) });
  // Two pieces of one colour reaching the same squares from `sq` draw one line.
  const seen = new Set();
  return { styles, lines: lines.filter((l) => { const k = `${l.kind}${l.color}${l.from}${l.to}`; if (seen.has(k)) return false; seen.add(k); return true; }) };
}
