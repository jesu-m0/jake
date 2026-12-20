// Canonical endgame drills, played out against the live engine at full
// strength (the technique only counts if it works against best defense).
// Each drill: the user's side, the goal (win = mate it; draw = hold it),
// and a one-line hint of the technique being trained.

const ENDGAMES = [
  {
    id: 'mate-dama',
    name: 'Mate de dama',
    description: 'Rey y dama contra rey. Encierra al rey con la dama a salto de caballo y remata con tu rey.',
    hint: 'La dama sola no da mate: acércala sin ahogar y trae a tu rey.',
    fen: '8/8/8/4k3/8/8/4Q3/4K3 w - - 0 1',
    userColor: 'w',
    goal: 'win',
  },
  {
    id: 'mate-torre',
    name: 'Mate de torre',
    description: 'Rey y torre contra rey. Corta el tablero con la torre y empuja al rey al borde.',
    hint: 'La torre corta una fila; tu rey hace el trabajo de empujar.',
    fen: '8/8/8/4k3/8/8/4R3/4K3 w - - 0 1',
    userColor: 'w',
    goal: 'win',
  },
  {
    id: 'peon-oposicion',
    name: 'Rey y peón: la oposición',
    description: 'Con tu rey DELANTE del peón y la oposición, esto es victoria. Demuéstralo.',
    hint: 'El rey va delante; el peón solo corona cuando el camino está ganado.',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    userColor: 'w',
    goal: 'win',
  },
  {
    id: 'lucena',
    name: 'Posición de Lucena',
    description: 'El final de torre ganado por excelencia: construye el puente y corona.',
    hint: 'Torre a la cuarta fila (¡el puente!), luego saca el rey de la columna.',
    fen: '1K6/1P1k4/8/8/8/8/r7/4R3 w - - 0 1',
    userColor: 'w',
    goal: 'win',
  },
  {
    id: 'philidor',
    name: 'Defensa Philidor',
    description: 'El final de torre que se DEFIENDE: mantén la torre en tu tercera fila y el rey delante del peón. Objetivo: tablas.',
    hint: 'Torre en la tercera fila hasta que el peón avance; entonces, jaques desde atrás.',
    fen: '7r/8/8/4kp2/8/R7/8/4K3 w - - 0 1',
    userColor: 'w',
    goal: 'draw',
  },
];

module.exports = { ENDGAMES };
