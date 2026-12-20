// Lichess puzzle themes in Spanish: a short name for chips and a sentence a
// beginner understands, said by the coach after a puzzle. Ids are Lichess'
// (https://lichess.org/training/themes). The ones that describe length or
// result (short, crushing…) have no entry: they aren't tactics.

import { tmap } from './i18n';

export const THEMES = tmap({
  // the basics
  mateIn1: { label: 'Mate en una', desc: 'Hay una jugada que da mate. Antes de nada, mira los jaques.' },
  mateIn2: { label: 'Mate en dos', desc: 'Una jugada que obliga y otra que remata: en los mates en dos la primera casi siempre es un jaque o una amenaza que no deja respirar.' },
  mateIn3: { label: 'Mate en tres', desc: 'Tres jugadas forzadas hasta el mate: cada una deja al rival una sola respuesta.' },
  mateIn4: { label: 'Mate en cuatro', desc: 'Una cadena larga de jugadas forzadas que termina en mate.' },
  mateIn5: { label: 'Mate largo', desc: 'Cinco o más jugadas forzadas hasta el mate.' },
  hangingPiece: { label: 'Pieza suelta', desc: 'Una pieza que nadie defiende se puede comer gratis. Antes de mover, mira qué está sin proteger.' },
  fork: { label: 'Doble ataque', desc: 'Una pieza que ataca dos a la vez: el rival solo puede salvar una.' },
  pin: { label: 'Clavada', desc: 'La pieza clavada no se puede mover sin dejar detrás algo que vale más (o al rey).' },
  skewer: { label: 'Enfilada', desc: 'Atacas una pieza valiosa; al apartarse, queda a tiro la de detrás.' },
  discoveredAttack: { label: 'Descubierta', desc: 'Mueves una pieza y la que estaba detrás ataca: dos amenazas con una jugada.' },
  discoveredCheck: { label: 'Jaque descubierto', desc: 'Al mover una pieza, otra de detrás da jaque: la que mueves queda libre para hacer daño.' },
  doubleCheck: { label: 'Jaque doble', desc: 'Dos piezas dan jaque a la vez: no se puede tapar ni comer, el rey tiene que moverse.' },
  backRankMate: { label: 'Mate del pasillo', desc: 'El rey está encerrado en su última fila por sus propios peones: una torre o la dama le dan mate.' },
  // removing defenders
  deflection: { label: 'Desviación', desc: 'Obligas a una pieza defensora a irse de donde hacía falta.' },
  attraction: { label: 'Atracción', desc: 'Atraes una pieza (a menudo el rey) a una casilla donde le espera algo peor.' },
  capturingDefender: { label: 'Comer al defensor', desc: 'Te comes la pieza que defendía, y lo que protegía se queda sin protección.' },
  trappedPiece: { label: 'Pieza atrapada', desc: 'Una pieza sin casillas a las que huir: se la gana atacándola.' },
  interference: { label: 'Interferencia', desc: 'Pones una pieza en medio y cortas la defensa entre dos piezas del rival.' },
  clearance: { label: 'Despeje', desc: 'Apartas una pieza propia para dejar libre una casilla o una línea.' },
  xRayAttack: { label: 'Rayos X', desc: 'Una pieza ataca o defiende a través de otra.' },
  // attacking
  sacrifice: { label: 'Sacrificio', desc: 'Das material a propósito, porque lo que viene después vale más.' },
  kingsideAttack: { label: 'Ataque al flanco de rey', desc: 'El ataque va contra el rey enrocado corto.' },
  queensideAttack: { label: 'Ataque al flanco de dama', desc: 'El ataque va contra el rey enrocado largo.' },
  exposedKing: { label: 'Rey al descubierto', desc: 'Al rey le faltan peones delante: los jaques llegan solos.' },
  attackingF2F7: { label: 'Ataque a f2/f7', desc: 'La casilla junto al rey que al principio solo defiende él: el punto débil de la apertura.' },
  // subtle
  quietMove: { label: 'Jugada tranquila', desc: 'Ni jaque ni captura: una jugada que prepara una amenaza imparable.' },
  intermezzo: { label: 'Jugada intermedia', desc: 'Antes de lo «obvio» (recapturar), una jugada que el rival tiene que atender primero.' },
  zugzwang: { label: 'Zugzwang', desc: 'El rival está obligado a mover y cualquier jugada le empeora.' },
  defensiveMove: { label: 'Jugada defensiva', desc: 'La buena es defender: parar la amenaza sin perder nada.' },
  collinearMove: { label: 'En la misma línea', desc: 'La jugada buena se mueve por la misma línea que la amenaza.' },
  // endgames
  endgame: { label: 'Final', desc: 'Quedan pocas piezas: el rey se vuelve una pieza más y los peones valen oro.' },
  pawnEndgame: { label: 'Final de peones', desc: 'Solo reyes y peones: cuenta las jugadas hasta coronar.' },
  rookEndgame: { label: 'Final de torres', desc: 'Torres y peones, el final más común de todos.' },
  bishopEndgame: { label: 'Final de alfiles', desc: 'Alfiles y peones.' },
  knightEndgame: { label: 'Final de caballos', desc: 'Caballos y peones.' },
  queenEndgame: { label: 'Final de damas', desc: 'Damas y peones: cuidado con los jaques perpetuos.' },
  queenRookEndgame: { label: 'Final de dama y torre', desc: 'Dama y torre contra dama y torre.' },
  promotion: { label: 'Coronación', desc: 'Un peón llega al final y se convierte en dama (o en lo que haga falta).' },
  underPromotion: { label: 'Subcoronación', desc: 'Coronar en algo que no es dama: a veces el caballo da mate o la dama ahogaría.' },
  advancedPawn: { label: 'Peón avanzado', desc: 'Un peón cerca de coronar decide la partida.' },
  // special moves
  enPassant: { label: 'Al paso', desc: 'La captura al paso: un peón come al que acaba de avanzar dos casillas a su lado.' },
  castling: { label: 'Enroque', desc: 'La jugada buena es enrocar.' },
  // named mates
  smotheredMate: { label: 'Mate de la coz', desc: 'El caballo da mate a un rey ahogado por sus propias piezas.' },
  anastasiaMate: { label: 'Mate de Anastasia', desc: 'Caballo y torre (o dama) atrapan al rey contra el borde.' },
  arabianMate: { label: 'Mate árabe', desc: 'Torre y caballo dan mate al rey en una esquina.' },
  bodenMate: { label: 'Mate de Boden', desc: 'Dos alfiles cruzados dan mate al rey enrocado largo.' },
  hookMate: { label: 'Mate del gancho', desc: 'Torre, caballo y peón se apoyan para dar mate.' },
  doubleBishopMate: { label: 'Mate de los dos alfiles', desc: 'Dos alfiles en diagonales vecinas dan mate.' },
  dovetailMate: { label: 'Mate de la cola de golondrina', desc: 'La dama da mate pegada al rey, que tiene cerradas sus casillas de huida.' },
  swallowstailMate: { label: 'Mate de Guéridon', desc: 'La dama da mate de frente al rey, con sus propias piezas a los lados.' },
  epauletteMate: { label: 'Mate de las hombreras', desc: 'El rey tiene a sus propias piezas a los lados y no puede huir.' },
  pillsburysMate: { label: 'Mate de Pillsbury', desc: 'Torre y alfil dan mate al rey enrocado.' },
  operaMate: { label: 'Mate de la ópera', desc: 'Torre y alfil dan mate en la última fila.' },
  morphysMate: { label: 'Mate de Morphy', desc: 'Alfil y torre dan mate al rey en la esquina.' },
  cornerMate: { label: 'Mate en la esquina', desc: 'El rey en la esquina, sin salida.' },
  triangleMate: { label: 'Mate del triángulo', desc: 'Dama y torre forman un triángulo alrededor del rey.' },
  killBoxMate: { label: 'Mate de la caja', desc: 'Dama y torre encierran al rey en un cuadrado.' },
  blindSwineMate: { label: 'Mate de los cerdos ciegos', desc: 'Dos torres en la séptima fila dan mate.' },
  vukovicMate: { label: 'Mate de Vuković', desc: 'Torre y caballo con apoyo dan mate en el borde.' },
  balestraMate: { label: 'Mate de la ballesta', desc: 'Alfil y dama dan mate de lejos.' },
});

export const themeLabel = (id) => THEMES[id]?.label || null;

// Most specific first: what the coach names when a puzzle has several tags.
const PRIORITY = [
  'smotheredMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'hookMate', 'doubleBishopMate', 'dovetailMate',
  'swallowstailMate', 'epauletteMate', 'pillsburysMate', 'operaMate', 'morphysMate', 'cornerMate', 'triangleMate',
  'killBoxMate', 'blindSwineMate', 'vukovicMate', 'balestraMate', 'backRankMate', 'mateIn1',
  'doubleCheck', 'discoveredCheck', 'discoveredAttack', 'fork', 'skewer', 'pin', 'xRayAttack',
  'deflection', 'attraction', 'capturingDefender', 'interference', 'clearance', 'trappedPiece',
  'intermezzo', 'zugzwang', 'quietMove', 'underPromotion', 'promotion', 'enPassant', 'castling',
  'hangingPiece', 'sacrifice', 'defensiveMove', 'attackingF2F7', 'exposedKing',
  'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5',
  'advancedPawn', 'pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame', 'queenRookEndgame',
  'kingsideAttack', 'queensideAttack', 'endgame',
];

// The tactic themes of a puzzle, most telling first.
export function sortThemes(themes = []) {
  const known = themes.filter((th) => THEMES[th]);
  return known.sort((a, b) => {
    const ia = PRIORITY.indexOf(a);
    const ib = PRIORITY.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
}

// Free-mode filter: the families a beginner recognises, in learning order.
export const FREE_THEMES = [
  'mateIn1', 'hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'mateIn2', 'backRankMate',
  'deflection', 'attraction', 'sacrifice', 'promotion', 'pawnEndgame', 'rookEndgame', 'quietMove', 'intermezzo',
];
