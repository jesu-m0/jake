// The opening trainer (/entrenar/aperturas): a handful of beginner openings to
// start from, and the goals of the first 12 moves, measured with chess.js on
// the game as it goes. No engine here — the engine judges each move through
// the play coach (PlayBoard `coach`); this file only says how the opening is
// going against the classic principles, and what you leave undefended.
//
// Why this exists (2026-11-22): in 16 of 21 analysed games the first
// serious error came before move 10, and most of them left something the rival
// took on the next move. Puzzles train tactics; this trains the habit of
// developing without leaving pieces behind.

import { Chess } from 'chess.js';
import { PIECE } from './coach';
import { t, tmap } from './i18n';

// `moves` are played on their own before you take over (SAN, from the start).
// `idea`, each step of `plan` and `watch` (the trap of that opening a beginner
// falls into) are what the setup screen explains, each one with its diagram
// (components/OpeningIdea.js): `text` is read on a phone before the game, so
// short; `line` is an example continuation from `moves` (SAN, the whole line
// from there, rival moves included) that the board plays before drawing;
// arrows are 'from-to' — `go` a move of yours still to make (green), `aim`
// what your pieces hit or hold (blue), `hit` the rival's (red); rings on
// squares: `target` (amber, what the idea is about), `danger` (red), `good`
// (green). `byColor` overrides any of it for the side you play (the free
// lesson). Every line is checked with chess.js (tools/check-openings.mjs).
export const LESSONS = tmap([
  {
    id: 'italiana',
    name: 'Italiana',
    color: 'w',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
    idea: {
      text: 'Caballo y alfil apuntan al centro y a f7, la casilla más floja de las negras: al principio solo la defiende el rey.',
      aim: ['c4-f7', 'f3-e5'], target: ['f7'],
    },
    plan: [
      { text: 'Enroca corto pronto: el caballo y el alfil ya han dejado el camino libre.', line: ['Bc5', 'O-O'], good: ['g1'] },
      { text: 'c3 y d4: el centro es tuyo, y d4 ataca a la vez al alfil y al peón de e5. Si prefieres ir tranquilo, d3.', line: ['Bc5', 'O-O', 'Nf6', 'c3', 'd6', 'd4'], aim: ['c3-d4', 'd4-c5', 'd4-e5'] },
      { text: 'El otro caballo, a c3 (o a d2 si el peón sigue en c3): desde allí defiende e4, que el Cf6 ataca.', line: ['Bc5', 'O-O', 'Nf6', 'c3', 'd6', 'd4', 'exd4', 'cxd4', 'Bb6', 'Nc3'], aim: ['c3-e4', 'c3-d5'], hit: ['f6-e4'] },
    ],
    watch: {
      text: 'Tu alfil de c4 no lo defiende nadie. El truco clásico: …Cxe4 y, si comes, …d5 ataca alfil y caballo a la vez.',
      line: ['Nf6', 'Nc3', 'Nxe4', 'Nxe4', 'd5'], hit: ['d5-c4', 'd5-e4'], danger: ['c4', 'e4'],
    },
  },
  {
    id: 'londres',
    name: 'Londres',
    color: 'w',
    moves: ['d4', 'd5', 'Bf4'],
    idea: {
      text: 'El mismo esquema contra casi todo: el alfil sale primero a f4 y después vienen e3, Cf3, Ad3, c3 y Cbd2.',
      go: ['e2-e3', 'g1-f3', 'f1-d3', 'c2-c3', 'b1-d2'], good: ['f4'],
    },
    plan: [
      { text: 'e3 sujeta d4 y abre el alfil de f1. El de c1 ya ha salido, así que no se queda encerrado detrás.', line: ['Nf6', 'e3'], aim: ['e3-d4'], go: ['f1-d3'], good: ['f4'] },
      { text: 'c3 es el tercer defensor de d4, con e3 y el Cf3: tres contra dos. El caballo de b1 va a d2 porque c3 ya está ocupado.', line: ['Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2'], aim: ['c3-d4', 'e3-d4', 'f3-d4'], hit: ['c5-d4', 'c6-d4'], target: ['d4'] },
      { text: 'Ad3 y enroque corto. Después, el centro: e4, con el caballo de d2 detrás.', line: ['Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bd3', 'O-O', 'O-O'], go: ['e3-e4'], aim: ['d2-e4'], good: ['g1'] },
    ],
    watch: {
      text: 'Cuidado con …Db6: ataca b2, que se queda sin defensa en cuanto el alfil sale de c1. Dc1 lo defiende.',
      line: ['c5', 'e3', 'Qb6'], hit: ['b6-b2'], go: ['d1-c1'], danger: ['b2'],
    },
  },
  {
    id: 'gambito-dama',
    name: 'Gambito de dama',
    color: 'w',
    moves: ['d4', 'd5', 'c4'],
    idea: {
      text: 'Ofreces el peón de c4 a cambio del centro: si las negras lo comen, su peón de d5 se va y el centro queda para ti.',
      aim: ['c4-d5'], hit: ['d5-c4'], target: ['c4'],
    },
    plan: [
      { text: 'Cc3 y Cf3, apuntando al centro.', line: ['e6', 'Nc3', 'Nf6', 'Nf3'], aim: ['c3-d5', 'c3-e4', 'f3-e5'] },
      { text: 'Si comen en c4: e3 abre el alfil de f1, que lo recupera y queda apuntando a f7.', line: ['dxc4', 'e3', 'Nf6', 'Bxc4'], aim: ['c4-f7'], target: ['f7'] },
      { text: 'Enroca corto antes de abrir nada.', line: ['e6', 'Nc3', 'Nf6', 'Nf3', 'Be7', 'e3', 'O-O', 'Bd3', 'Nbd7', 'O-O'], good: ['g1'] },
    ],
    watch: {
      text: 'No persigas el peón de c4 con la dama: tras Da4+ y Dxc4, las negras la atacan sacando piezas (…Ae6) y ganan tiempo. Con e3 y Axc4 se recupera solo.',
      line: ['dxc4', 'Qa4+', 'c6', 'Qxc4', 'Nf6', 'Nc3', 'Be6'], hit: ['e6-c4'], danger: ['c4'],
    },
  },
  {
    id: 'abierta',
    name: 'Abierta',
    color: 'b',
    moves: ['e4', 'e5', 'Nf3', 'Nc6'],
    idea: {
      text: 'Peón al centro y un caballo que lo defiende: el Cf3 ataca e5 y el Cc6 lo sujeta. La respuesta clásica a 1.e4.',
      hit: ['f3-e5'], aim: ['c6-e5'], target: ['e5'],
    },
    plan: [
      { text: 'El otro caballo a f6 y el alfil de f8 fuera (a c5 o e7). Desde c5 apunta a f2, la casilla floja de las blancas.', line: ['Bc4', 'Bc5', 'd3', 'Nf6'], aim: ['c5-f2', 'f6-e4'], target: ['f2'] },
      { text: 'Enroca corto en cuanto puedas.', line: ['Bc4', 'Bc5', 'd3', 'Nf6', 'Nc3', 'O-O'], good: ['g8'] },
      { text: 'd6 le da a e5 un segundo defensor y abre el alfil de c8 (a g4 o e6).', line: ['Bc4', 'Bc5', 'd3', 'Nf6', 'Nc3', 'O-O', 'O-O', 'd6'], aim: ['d6-e5', 'c6-e5'], go: ['c8-g4'], good: ['e5'] },
    ],
    watch: {
      text: 'Mientras no enroques, f7 solo lo defiende el rey. Tras Ac4 y Cg5, alfil y caballo atacan f7 a la vez: …d5 a tiempo le corta el paso al alfil.',
      line: ['Bc4', 'Nf6', 'Ng5'], hit: ['c4-f7', 'g5-f7'], go: ['d7-d5'], danger: ['f7'],
    },
  },
  {
    id: 'caro-kann',
    name: 'Caro-Kann',
    color: 'b',
    moves: ['e4', 'c6', 'd4', 'd5'],
    idea: {
      text: 'c6 prepara d5 con un peón detrás que lo sujeta: sólida y difícil de romper.',
      hit: ['e4-d5'], aim: ['c6-d5', 'd5-e4'], target: ['d5'],
    },
    plan: [
      { text: 'Saca el alfil de c8 (a f5 o g4) ANTES de jugar e6: si no, se queda encerrado detrás de sus peones.', line: ['Nc3', 'dxe4', 'Nxe4', 'Bf5'], aim: ['f5-e4'], go: ['e7-e6'] },
      { text: 'Luego e6, Cd7, Cf6 y el alfil de f8 fuera. Los peones de c6 y e6 sujetan d5, y el alfil se ha quedado fuera de la cadena.', line: ['Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'Nf3', 'Nd7', 'Bc4', 'e6', 'O-O', 'Ngf6', 'Re1', 'Be7'], aim: ['c6-d5', 'e6-d5'], good: ['g6'] },
      { text: 'Enroca corto.', line: ['Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'Nf3', 'Nd7', 'Bc4', 'e6', 'O-O', 'Ngf6', 'Re1', 'Be7', 'c3', 'O-O'], good: ['g8'] },
    ],
    watch: {
      text: 'Al sacar el alfil de c8, b7 se queda sin defensa: cuidado con Db3. …Db6 tapa la columna.',
      line: ['e5', 'Bf5', 'c3', 'e6', 'Qb3'], hit: ['b3-b7'], go: ['d8-b6'], danger: ['b7'],
    },
  },
  {
    id: 'contra-d4',
    name: 'Contra 1.d4',
    color: 'b',
    moves: ['d4', 'd5'],
    idea: {
      text: 'Peón contra peón en el centro. El plan es fácil: Cf6, e6, Ae7 y enroque.',
      go: ['g8-f6', 'e7-e6', 'f8-e7'], good: ['d5'],
    },
    plan: [
      { text: 'Cf6 antes que nada: defiende d5 y mira a e4.', line: ['Nf3', 'Nf6'], aim: ['f6-d5', 'f6-e4'] },
      { text: 'e6 abre el alfil de f8; Ae7 y enroque corto.', line: ['Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'Be7', 'O-O', 'O-O'], good: ['g8'] },
      { text: 'Si te juegan c4, e6 sujeta d5 (o c6, como en la Caro-Kann).', line: ['c4', 'e6'], hit: ['c4-d5'], aim: ['e6-d5'], target: ['d5'] },
    ],
    watch: {
      text: 'Si d5 se queda con un defensor contra dos atacantes, cae: cuéntalos. Aquí el Cd7 le tapa el paso a la dama y solo queda el Cf6.',
      line: ['c4', 'Nf6', 'Nc3', 'Nbd7'], hit: ['c4-d5', 'c3-d5'], aim: ['f6-d5'], danger: ['d5'], target: ['d7'],
    },
  },
  {
    id: 'libre',
    name: 'Desde el principio',
    color: null, // you choose
    moves: [],
    idea: {
      text: 'Sin apertura fijada: los mismos objetivos, empezando de cero. Todo empieza por las cuatro casillas del centro.',
      target: ['d4', 'e4', 'd5', 'e5'],
    },
    plan: [
      {
        text: 'Un peón al centro (e4 o d4 · e5 o d5).', line: ['e4', 'e5'],
        byColor: { w: { aim: ['e4-d5', 'e4-f5'] }, b: { aim: ['e5-d4', 'e5-f4'] } },
      },
      {
        text: 'Caballos antes que alfiles, hacia el centro.', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'],
        byColor: { w: { aim: ['f3-e5', 'c3-d5'] }, b: { aim: ['f6-e4', 'c6-d4'] } },
      },
      {
        text: 'Después los alfiles, enroca y saca la dama una casilla: cuando no queda nada entre las torres, la apertura ha terminado.',
        line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bc4', 'Bc5', 'O-O', 'O-O', 'd3', 'd6', 'Be3', 'Be6', 'Qd2', 'Qd7'],
        byColor: { w: { aim: ['a1-f1'], good: ['g1'] }, b: { aim: ['a8-f8'], good: ['g8'] } },
      },
    ],
    watch: {
      text: 'La regla de siempre: antes de mover, mira qué deja de defender la pieza que mueves. Aquí el caballo defendía el peón del centro y, al irse, se lo comen.',
      byColor: {
        w: { line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Nb5'], hit: ['f6-e4'], danger: ['e4'] },
        b: { line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd3', 'Nb4'], hit: ['f3-e5'], danger: ['e5'] },
      },
    },
  },
]);

// The steps the setup screen walks through: the idea, each step of the plan
// and the trap, with `byColor` resolved for the side you play and `line` made
// whole from the start position.
export function lessonSteps(lesson, color) {
  const one = (s, kind, n) => {
    const own = (s.byColor && s.byColor[color]) || {};
    const x = { ...s, ...own };
    return {
      kind,
      n,
      text: x.text,
      full: [...lesson.moves, ...(x.line || [])],
      go: x.go || [], aim: x.aim || [], hit: x.hit || [],
      target: x.target || [], danger: x.danger || [], good: x.good || [],
    };
  };
  return [one(lesson.idea, 'idea', 0), ...lesson.plan.map((p, i) => one(p, 'plan', i + 1)), one(lesson.watch, 'watch', 0)];
}

// The game stops here: 12 moves each, the end of the opening.
export const STOP_PLY = 24;

const HOME = {
  w: [['b1', 'n'], ['g1', 'n'], ['c1', 'b'], ['f1', 'b']],
  b: [['b8', 'n'], ['g8', 'n'], ['c8', 'b'], ['f8', 'b']],
};
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const other = (c) => (c === 'w' ? 'b' : 'w');

// Material from `color`'s side: theirs minus the rival's.
function balance(fen, color) {
  let s = 0;
  for (const ch of fen.split(' ')[0]) {
    const p = ch.toLowerCase();
    if (!(p in VALUE)) continue;
    const side = ch === p ? 'b' : 'w';
    s += side === color ? VALUE[p] : -VALUE[p];
  }
  return s;
}

const defended = (chess, sq, color) => chess.attackers(sq, color).length > 0;

// Your pieces that your move left without a defender: defended before it,
// not after it. The piece you moved doesn't count (where it lands is the
// coach's business), and a pawn only counts when the rival already hits it —
// an undefended pawn is normal, an undefended piece is something to know.
export function leftAlone(fenBefore, uci, fenAfter) {
  const before = new Chess(fenBefore);
  const after = new Chess(fenAfter);
  const me = before.turn();
  const moved = uci.slice(2, 4);
  const out = [];
  for (const row of after.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== me || cell.type === 'k' || cell.square === moved) continue;
      if (!defended(before, cell.square, me) || defended(after, cell.square, me)) continue;
      const attacked = after.attackers(cell.square, other(me)).length > 0;
      if (cell.type === 'p' && !attacked) continue;
      out.push({ square: cell.square, type: cell.type, attacked });
    }
  }
  return out;
}

// Your pieces (no pawns, no king) that nothing of yours defends right now.
// One still on its starting square doesn't count: a rook in its corner before
// castling is undefended, and that's how every game starts.
const START = new Chess().board().flat().filter(Boolean).map((p) => `${p.color}${p.type}${p.square}`);
export function undefendedNow(fen, color) {
  const c = new Chess(fen);
  const out = [];
  for (const row of c.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== color || cell.type === 'p' || cell.type === 'k') continue;
      if (START.includes(`${cell.color}${cell.type}${cell.square}`)) continue;
      if (!defended(c, cell.square, color)) out.push({ square: cell.square, type: cell.type, attacked: c.attackers(cell.square, other(color)).length > 0 });
    }
  }
  return out;
}

// The rooks see each other along the back rank: nothing between them.
function rooksConnected(fen, color) {
  const rank = fen.split(' ')[0].split('/')[color === 'w' ? 7 : 0];
  let row = '';
  for (const ch of rank) row += /\d/.test(ch) ? '.'.repeat(+ch) : ch;
  const R = color === 'w' ? 'R' : 'r';
  const at = [...row].flatMap((ch, i) => (ch === R ? [i] : []));
  if (at.length < 2) return false;
  return row.slice(at[0] + 1, at[at.length - 1]).replace(/\./g, '') === '';
}

// Where the opening stands: the goals, each { id, label, state, detail },
// state 'done' | 'todo' | 'fail'. `moves` are PlayBoard's (with fenBefore),
// `from` the first one that's yours to play (the lesson's moves come before).
// `final` = the game stopped: a goal still open is then missed.
export function openingGoals({ moves, fen, color, from, final = false }) {
  const mine = moves.map((m, i) => ({ ...m, i })).filter((m) => m.i >= from && m.color === color);
  const fenAt = (i) => (i + 1 < moves.length ? moves[i + 1].fenBefore : fen);

  // Development: a minor that ever left its home square (or was taken there).
  const now = new Chess(fen);
  const devHome = HOME[color].filter(([sq, type]) => {
    const p = now.get(sq);
    return !(p && p.color === color && p.type === type) || moves.some((m) => m.color === color && m.uci.startsWith(sq));
  });
  const dev = devHome.length;

  const castled = moves.some((m) => m.color === color && m.san.startsWith('O-O'));
  const connected = rooksConnected(fen, color);

  // The queen out early: a quiet queen move (not a capture) while fewer than
  // three minors were out.
  let early = null;
  for (const m of mine) {
    if (!/^Q/.test(m.san) || m.captured) continue;
    const c = new Chess(m.fenBefore);
    const out = HOME[color].filter(([sq, type]) => {
      const p = c.get(sq);
      return !(p && p.color === color && p.type === type);
    }).length;
    if (out < 3) { early = m; break; }
  }

  // Pieces left alone by your moves (taking a move back takes this back too).
  const alone = [];
  for (const m of mine) for (const x of leftAlone(m.fenBefore, m.uci, fenAt(m.i))) alone.push({ ...x, by: m });

  const start = from < moves.length ? balance(moves[from].fenBefore, color) : balance(fen, color);
  const lost = Math.max(0, start - balance(fen, color));

  const open = final ? 'fail' : 'todo';
  const goals = [
    { id: 'dev', label: t('Saca caballos y alfiles'), state: dev === 4 ? 'done' : open, detail: `${dev}/4`, n: dev },
    { id: 'castle', label: t('Enroca'), state: castled ? 'done' : open },
    { id: 'rooks', label: t('Conecta las torres'), state: connected ? 'done' : open },
    { id: 'queen', label: t('La dama, sin prisa'), state: early ? 'fail' : final ? 'done' : 'todo', detail: early ? `${Math.ceil((early.i + 1) / 2)}. ${early.san}` : null },
    { id: 'alone', label: t('No dejes nada sin defensa'), state: alone.length ? 'fail' : final ? 'done' : 'todo', detail: alone.length ? `${alone.length}` : null },
    { id: 'material', label: t('Sin perder material'), state: lost ? (final ? 'fail' : 'todo') : final ? 'done' : 'todo', detail: lost ? `−${lost}` : null, lost },
  ];
  return { goals, alone, lost, dev };
}

// Stars from the goals met at the end: 6 → ★★★, 5 → ★★, 4 → ★.
export function starsFor(goals) {
  const met = goals.filter((g) => g.state === 'done').length;
  return met >= 6 ? 3 : met === 5 ? 2 : met === 4 ? 1 : 0;
}

// Why each goal matters, for the end card (only the missed ones are shown).
export const WHY = tmap({
  dev: 'Cada pieza que sigue en casa es una pieza que no juega. Caballos y alfiles primero: son los que más rápido llegan al centro.',
  castle: 'Con el rey en el centro, en cuanto se abra una columna te llegan los jaques. Enrocar lo esconde y saca la torre.',
  rooks: 'Cuando no queda nada entre tus torres, la apertura ha terminado: ya se defienden una a otra y pueden ir a una columna abierta.',
  queen: 'Si la dama sale pronto, el rival la ataca con piezas menores y gana tiempos sacándolas. Mejor que salga cuando ya hay piezas fuera.',
  alone: 'Una pieza sin defensa no está perdida todavía, pero basta un ataque doble para que caiga. Antes de mover, pregúntate qué defendía esa pieza.',
  material: 'En la apertura casi nunca compensa dar material. Si lo pierdes, mira en la revisión qué jugada lo dejó a tiro.',
});

export const pieceName = (type) => PIECE[type].name;

// Best stars per lesson, on this device.
const KEY = 'jake.openings';
export function loadStars() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
export function saveStars(id, stars) {
  try {
    const all = loadStars();
    if ((all[id] ?? -1) < stars) localStorage.setItem(KEY, JSON.stringify({ ...all, [id]: stars }));
  } catch { /* private mode */ }
}
