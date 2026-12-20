// What the coach (the pawn) says in Puzles. Plain lines, chosen
// deterministically from a seed (the puzzle id) so the same moment always reads
// the same and a reload doesn't change the wording. No LLM: every line is
// here. ⟦SAN⟧ marks moves (components/San.js), **x** is bold.

import { THEMES, sortThemes } from './puzzleThemes';
import { t } from './i18n';

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
// Picks in Spanish (the keys) and translates: the seed chooses the same line
// in both languages.
const pick = (lines, seed, vars) => t(lines[hash(String(seed)) % lines.length], vars);

// The nudge at the start of a path puzzle: what to look for, by theme. Rated
// (free) and daily puzzles don't get one — knowing the theme is half the
// answer, which is exactly why the path tells you.
const LOOK_FOR = {
  mateIn1: ['Hay un mate en una. ¿Lo ves?', 'Una jugada y se acabó. Busca el jaque que no tiene respuesta.', 'Mate en una: revisa todos tus jaques.'],
  mateIn2: ['Mate en dos. La primera tiene que obligar.', 'Dos jugadas hasta el mate: empieza por un jaque o una amenaza que no deje respirar.'],
  mateIn3: ['Mate en tres. Cada jugada tiene que dejarle una sola respuesta.'],
  hangingPiece: ['Algo del rival está sin defender. ¿Qué es?', 'Hay una pieza gratis en el tablero. Encuéntrala.', 'Mira qué piezas del rival no defiende nadie.'],
  fork: ['Busca una pieza que pueda atacar dos cosas a la vez.', '¿Qué pieza tuya puede amenazar dos a la vez? El caballo es el sospechoso habitual.', 'Hay un doble ataque escondido.'],
  pin: ['Hay una pieza que no se puede mover sin dejar algo peor detrás.', 'Busca la clavada: una pieza del rival delante de otra más valiosa.'],
  skewer: ['Ataca a la grande: cuando se aparte, la de detrás es tuya.', 'Hay dos piezas en la misma línea. Aprovéchalo.'],
  discoveredAttack: ['Mueve una pieza y deja que ataque la de detrás.', 'Una pieza tuya tapa a otra. ¿Qué pasa si la apartas?'],
  doubleCheck: ['Dos jaques a la vez: el rey no podrá taparse.', 'Busca un jaque que destape otro jaque.'],
  backRankMate: ['Mira la última fila del rival: ¿tiene salida el rey?', 'El rey está encerrado detrás de sus peones.'],
  smotheredMate: ['El rey está rodeado de sus propias piezas. ¿Quién llega?'],
  deflection: ['Una pieza del rival hace dos trabajos. Oblígala a elegir.', 'Aparta al defensor de donde hace falta.'],
  attraction: ['Atrae una pieza a la casilla donde le espera la trampa.'],
  capturingDefender: ['Cómete a quien defiende y lo de detrás caerá.'],
  trappedPiece: ['Una pieza del rival no tiene adónde huir.'],
  pawnEndgame: ['Final de peones: cuenta las jugadas hasta coronar.', 'Aquí el rey también juega. Cuenta bien.'],
  rookEndgame: ['Final de torres: la torre activa manda.'],
  promotion: ['Ese peón quiere ser dama. Ayúdale.', 'Busca cómo coronar.'],
  advancedPawn: ['Un peón muy avanzado: ¿cómo lo haces llegar?'],
  sacrifice: ['A veces hay que dar algo para ganar más. No tengas miedo.', 'Un sacrificio abre el camino.'],
  kingsideAttack: ['El rey enrocado está más solo de lo que parece.'],
  exposedKing: ['El rey del rival está al descubierto. Ve a por él.'],
  quietMove: ['La buena no es un jaque ni una captura. Piensa más tranquilo.'],
  intermezzo: ['Antes de lo obvio, ¿hay algo que el rival tenga que atender primero?'],
  zugzwang: ['A veces lo mejor es dejar que el rival se ahogue solo.'],
  clearance: ['Una de tus piezas estorba. Apártala con amenaza.'],
  interference: ['Corta la línea entre dos piezas del rival.'],
  xRayAttack: ['Mira a través de las piezas.'],
  defensiveMove: ['Primero, para la amenaza del rival.'],
};

export function turnLine(puzzle, color, { mode = 'free', themes = null } = {}) {
  const who = color === 'w' ? t('Juegas con las blancas.') : t('Juegas con las negras.');
  if (mode === 'path') {
    // The lesson's theme first, then the puzzle's own most telling one.
    const pool = [...(themes || []), ...sortThemes(puzzle.themes)].filter((th) => LOOK_FOR[th] && puzzle.themes.includes(th));
    if (pool.length) return `${who} ${pick(LOOK_FOR[pool[0]], puzzle.id)}`;
  }
  return `${who} ${pick(['Encuentra la mejor jugada.', 'Busca la jugada ganadora.', '¿Qué jugarías aquí?', 'Hay algo muy bueno. Encuéntralo.'], puzzle.id)}`;
}

export const stepLine = (reply, seed) =>
  pick(['Bien. El rival responde ⟦{reply}⟧. Sigue, que hay más.', '¡Eso es! Contesta ⟦{reply}⟧. ¿Y ahora?', 'Correcto. Tras ⟦{reply}⟧, remata.', 'Muy bien. ⟦{reply}⟧ es lo que tenía. Continúa.'], seed, { reply });

export const solvedTitle = (clean, seed) =>
  clean
    ? pick(['¡Eso es!', '¡Muy bien visto!', '¡Perfecto!', '¡Exacto!', '¡Lo tienes!', '¡Qué buena!'], seed)
    : pick(['Ahora sí.', 'Resuelto.', 'Ahí estaba.', 'Bien, lo has encontrado.'], seed);

export const solvedNote = (clean, seed) =>
  clean ? null : pick(['A la primera no salió, pero lo importante es que ahora lo has visto.', 'Con un tropiezo por el camino. La próxima vez, a la primera.'], seed);

export const wrongTitle = (san, n, seed) =>
  n <= 1
    ? pick(['⟦{san}⟧ no es la buena.', 'Esa no. ⟦{san}⟧ deja escapar algo.', 'Casi. ⟦{san}⟧ no funciona.'], seed, { san })
    : pick(['Tampoco: ⟦{san}⟧.', '⟦{san}⟧ tampoco es.'], seed + n, { san });

export const wrongPrompt = (n, seed) =>
  n <= 1
    ? pick(['Vuelve a intentarlo.', 'Prueba otra vez.', 'Piénsalo otra vez.'], seed)
    : t('¿Quieres una pista?');

export const PIECE_NAME = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' };
export const hintPieceLine = (piece, square) => t('Pista: mira tu {piece} de {sq}.', { piece: t(PIECE_NAME[piece]), sq: square });
// Functions, not constants: a constant would be translated once, at import.
export const hintArrowLine = () => t('Te enseño la jugada. Ahora hazla tú.');
export const revealTitle = () => t('Esta era la solución.');
export const revealNote = (seed) => pick(['Fíjate bien en la idea: la próxima vez la verás tú.', 'Guárdala: este dibujo se repite mucho.'], seed);

// The theme sentence closing a puzzle.
export function themeLine(themes) {
  const th = sortThemes(themes)[0];
  return th ? { id: th, label: THEMES[th].label, text: THEMES[th].desc } : null;
}

// ── level / boss / world ──────────────────────────────────────────────────

export function levelTitle({ passed, stars, kind, seed }) {
  if (kind === 'boss') {
    return passed
      ? pick(['¡Jefe derrotado!', '¡Lo has tumbado!', '¡Victoria!'], seed)
      : pick(['El jefe gana esta vez.', 'Se te ha escapado el jefe.', 'Uf, casi.'], seed);
  }
  if (!passed) return pick(['Casi. Necesitas 3 de 5.', 'Esta vez no ha salido.', 'Por poco.'], seed);
  if (stars === 3) return pick(['¡Perfecto! Tres estrellas.', '¡Impecable!', '¡Ni un fallo!'], seed);
  if (stars === 2) return pick(['¡Muy bien!', '¡Nivel superado!', '¡Bien jugado!'], seed);
  return pick(['¡Superado!', 'Pasas al siguiente.', 'Conseguido.'], seed);
}

export function levelNote({ passed, stars, kind, clean, size }) {
  if (kind === 'boss') {
    return passed
      ? t('Se abre el siguiente mundo. Los niveles de este siguen ahí para sacar las tres estrellas.')
      : t('Cada fallo cuesta una vida. Vuelve cuando quieras: los puzles cambian cada vez.');
  }
  if (!passed) return t('Los puzles cambian cada vez que repites, así que no hay que memorizar nada: vuelve a intentarlo.');
  if (stars === 3) return t('Todos a la primera y sin pistas.');
  return t('{clean} de {size} a la primera. Las tres estrellas son para quien los saca todos sin fallar ni pedir pistas.', { clean, size });
}

export const bossIntro = (lives) =>
  t('El jefe del mundo: seis puzles más difíciles seguidos y {lives} vidas. Cada fallo o pista cuesta una. Si ya dominas el tema, puedes retarlo sin pasar los niveles.', { lives });

export function lifeLost(left) {
  if (left <= 0) return t('Sin vidas.');
  return left === 1 ? t('¡Cuidado! Te queda una vida.') : t('Te quedan {left} vidas.', { left });
}

export function ratingLine(delta) {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return '±0';
}
