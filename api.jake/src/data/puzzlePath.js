// «El camino» — the puzzle path, like the worlds of a platform game. Each world
// teaches one family of tactics inside a rating band; its six levels walk up
// the band (5 puzzles each) and a boss closes it (6 harder puzzles, 3 lives).
// Passing the boss opens the next world; the boss is open from the moment you
// enter a world, so someone who already knows the theme can skip ahead.
//
// Themes are Lichess theme ids (any-of). Bands were set on the imported sample
// (core/puzzleImport.js): every world has hundreds of puzzles per level.
// The texts are what the coach says when you enter the world.

const LEVELS = 6;
const LEVEL_SIZE = 5;
const BOSS_SIZE = 6;
const BOSS_LIVES = 3;

const WORLDS = [
  {
    slug: 'aldea', name: 'La aldea', focus: 'Mate en una y piezas sueltas', color: '#7fb85a',
    themes: ['mateIn1', 'hangingPiece'], band: [350, 750],
    intro: 'Empezamos por lo que más partidas decide: un mate que está a una jugada y una pieza que nadie defiende. Antes de mover, pregúntate siempre dos cosas: ¿puedo dar mate? ¿Hay algo gratis?',
  },
  {
    slug: 'bosque', name: 'El bosque', focus: 'El doble ataque', color: '#26c2a3',
    themes: ['fork'], band: [600, 950],
    intro: 'Una pieza que amenaza dos cosas a la vez: el rival solo puede salvar una. El caballo es el rey de los dobles, pero la dama y hasta los peones también saben hacerlo.',
  },
  {
    slug: 'rio', name: 'El río', focus: 'Clavadas y enfiladas', color: '#5b9bd5',
    themes: ['pin', 'skewer'], band: [700, 1050],
    intro: 'Una pieza clavada no se puede mover sin dejar algo peor detrás. La enfilada es al revés: atacas la pieza grande, se aparta y te comes la de detrás.',
  },
  {
    slug: 'cuevas', name: 'Las cuevas', focus: 'Descubiertas y jaque doble', color: '#8476ba',
    themes: ['discoveredAttack', 'doubleCheck'], band: [700, 1050],
    intro: 'Mueves una pieza y la que estaba detrás ataca: dos amenazas con una sola jugada. Si encima las dos dan jaque, es un jaque doble y el rey tiene que moverse sí o sí.',
  },
  {
    slug: 'castillo', name: 'El castillo', focus: 'Mates', color: '#f2c94c',
    themes: ['backRankMate', 'mateIn2', 'smotheredMate'], band: [750, 1100],
    intro: 'Aquí se aprende a rematar. El mate del pasillo (el rey encerrado por sus propios peones), el de la coz, y los mates en dos: primero obligas, luego rematas.',
  },
  {
    slug: 'montana', name: 'La montaña', focus: 'Quitar al defensor', color: '#f2994a',
    themes: ['deflection', 'attraction', 'capturingDefender', 'trappedPiece'], band: [850, 1200],
    intro: 'Si una pieza sostiene la defensa, la quitas de en medio: la desvías, la atraes a una casilla mala o te la comes. Sin defensor, lo que protegía cae.',
  },
  {
    slug: 'llanura', name: 'La llanura', focus: 'Finales', color: '#c9b48a',
    themes: ['pawnEndgame', 'rookEndgame', 'promotion', 'advancedPawn'], band: [850, 1250],
    intro: 'Quedan pocas piezas y cada peón vale oro: coronar, empujar el peón pasado, el final de torres. Aquí gana quien cuenta bien las jugadas.',
  },
  {
    slug: 'volcan', name: 'El volcán', focus: 'Sacrificios y ataque al rey', color: '#eb5757',
    themes: ['sacrifice', 'kingsideAttack', 'exposedKing', 'mateIn3'], band: [1000, 1400],
    intro: 'A veces hay que dar material para llegar al rey. Si lo que viene después vale más, no es regalar: es invertir.',
  },
  {
    slug: 'nubes', name: 'Las nubes', focus: 'Jugadas sutiles', color: '#8ecae6',
    themes: ['quietMove', 'intermezzo', 'zugzwang', 'clearance', 'interference', 'xRayAttack', 'defensiveMove'], band: [1100, 1500],
    intro: 'No todo es jaque y captura. Una jugada tranquila, una intermedia antes de recapturar, dejar al rival sin nada bueno que hacer. Aquí hay que pensar una jugada más.',
  },
  {
    slug: 'cumbre', name: 'La cumbre', focus: 'Todo vale', color: '#e4e4e7',
    themes: [], band: [1300, 1750],
    intro: 'A partir de aquí ya no te digo qué buscar. Como en una partida de verdad: puede ser cualquier cosa.',
  },
  {
    slug: 'estrellas', name: 'Las estrellas', focus: 'Nivel experto', color: '#a78bfa',
    themes: [], band: [1700, 2150],
    intro: 'Puzles que fallan muchos jugadores de club. Tómate tu tiempo: aquí nadie mira el reloj.',
  },
  {
    slug: 'trono', name: 'El trono', focus: 'Maestría', color: '#fbbf24',
    themes: [], band: [2100, 2600],
    intro: 'El último mundo. Lo que resuelvas aquí lo resuelve un maestro.',
  },
];

// Six lessons per world: each theme on its own first, then mixed — a world
// with two themes goes a, b, a, b, mix, mix.
function lessonsFor(themes) {
  if (themes.length === 0) return Array.from({ length: LEVELS }, () => []);
  const out = [];
  for (let i = 0; out.length < LEVELS - 2; i++) out.push([themes[i % themes.length]]);
  while (out.length < LEVELS) out.push(themes);
  return out;
}

function buildPath() {
  const nodes = [];
  const worlds = WORLDS.map((w, wi) => {
    const n = wi + 1;
    const [lo, hi] = w.band;
    const lessons = lessonsFor(w.themes);
    const ids = [];
    for (let li = 0; li < LEVELS; li++) {
      const id = `${n}-${li + 1}`;
      ids.push(id);
      nodes.push({
        id, world: n, index: li, kind: 'level', size: LEVEL_SIZE,
        themes: lessons[li],
        // the band walked bottom to top, the last level just under the boss
        rating: Math.round(lo + ((hi - lo) * li) / LEVELS),
      });
    }
    const bossId = `${n}-J`;
    ids.push(bossId);
    nodes.push({ id: bossId, world: n, index: LEVELS, kind: 'boss', size: BOSS_SIZE, lives: BOSS_LIVES, themes: w.themes, rating: hi });
    return { n, ...w, nodes: ids };
  });
  return { worlds, nodes, byId: new Map(nodes.map((x) => [x.id, x])) };
}

module.exports = { PATH: buildPath(), LEVEL_SIZE, BOSS_SIZE, BOSS_LIVES };
