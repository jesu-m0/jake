// The rivals of /jugar (and of the opening trainer in /entrenar/aperturas).
//
// The bottom three are the beginner bots (lib/weakBot.js): Stockfish's weakest
// Skill Level still plays like a club player, which is where «Club» starts.
// Ordered by strength, checked bot against bot. `elo` is a rough guide on the
// chess.com scale, not a measured rating: the beginner bots are judged by how
// often they hang a piece, the Stockfish ones from its Skill Level calibration
// (CCRL scale, pulled down because Jake gives it 400 ms a move).
import { tmap } from './i18n';

export const LEVELS = tmap([
  { id: 'novato', label: 'Novato', elo: '250', hint: 'Deja piezas colgando a menudo', weak: { slip: 0.5, temp: 250 } },
  { id: 'aprendiz', label: 'Aprendiz', elo: '500', hint: 'Se despista y regala material', weak: { slip: 0.3, temp: 150 } },
  { id: 'aficionado', label: 'Aficionado', elo: '800', hint: 'Ve lo evidente, pero a veces falla', weak: { slip: 0.15, temp: 80 } },
  { id: 'club', label: 'Club', elo: '1200', skill: 0, hint: 'Castiga casi todos los errores' },
  { id: 'fuerte', label: 'Fuerte', elo: '1600', skill: 5, hint: 'Pocas concesiones' },
  { id: 'experto', label: 'Experto', elo: '2000', skill: 10, hint: 'Táctica muy afinada' },
  { id: 'maestro', label: 'Maestro', elo: '2400', skill: 15, hint: 'Casi imposible de ganar' },
  { id: 'maximo', label: 'Máximo', elo: '3000+', skill: 20, hint: 'Stockfish a tope' },
]);
export const DEFAULT_LEVEL = 'aprendiz';
export const eloText = (l) => (l.elo.endsWith('+') ? l.elo : `≈${l.elo}`);
