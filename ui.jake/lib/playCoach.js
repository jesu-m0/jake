// What the play coach (/jugar, «Con entrenador») points out on your turn,
// before you move. chess.js only, no engine — the engine judges the move you
// actually play (lib/coach.js explainTry).
//
//   mate    — the opponent would mate in one if it were their move
//   danger  — your pieces the opponent wins material on by starting the
//             exchange there (lib/control.js exchangeOn: the same counting as
//             the # map)
//   chances — their pieces YOU win material on by starting the exchange. The
//             caller only shows the ones the engine agrees with (its best move
//             captures there): a capture into a trap isn't a chance.
//
// A nudge, not a verdict: a counter-threat of yours can make a "danger" fine
// to ignore. That's what the engine's verdict on your move is for.

import { Chess } from 'chess.js';
import { exchangeOn } from './control';
import { PIECE, materialPhrase, toYou } from './coach';
import { t, tmap } from './i18n';

export { toYou };

const other = (c) => (c === 'w' ? 'b' : 'w');

// The opponent's mate in one, as if they had the move. Skipped when you're in
// check (passing the move then isn't a legal position).
function mateThreat(fen, color) {
  const parts = fen.split(' ');
  if (parts[1] !== color) return null;
  try {
    if (new Chess(fen).inCheck()) return null;
    parts[1] = other(color);
    parts[3] = '-';
    const c = new Chess(parts.join(' '));
    for (const mv of c.moves({ verbose: true })) {
      c.move(mv);
      const mate = c.isCheckmate();
      c.undo();
      if (mate) return { from: mv.from, to: mv.to, san: mv.san };
    }
  } catch {
    // a position chess.js won't load with the move passed: nothing to report
  }
  return null;
}

// Pieces of `owner` that whoever attacks them wins material on.
function looseOf(chess, fen, owner) {
  const out = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== owner || cell.type === 'k') continue;
      const x = exchangeOn(fen, cell.square);
      if (!x || x.net <= 0) continue;
      out.push({
        square: cell.square,
        type: cell.type,
        attack: x.count.attack,
        defend: x.count.defend,
        net: x.net,
        // what the attacker nets, impersonal: "gana un alfil"
        phrase: materialPhrase({ gained: x.gained, lost: x.lost }),
      });
    }
  }
  return out.sort((a, b) => b.net - a.net);
}

// `color` = the side to move (you).
export function boardAlerts(fen, color) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { mate: null, danger: [], chances: [] };
  }
  return {
    mate: mateThreat(fen, color),
    danger: looseOf(chess, fen, color),
    chances: looseOf(chess, fen, other(color)),
  };
}

// ── words ────────────────────────────────────────────────────────────────────

const FEM = { r: true, q: true };
const WORD = tmap(['nadie', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho']);
const num = (k) => WORD[k] || String(k);

// "Tu alfil de c4", "Su torre de a8".
export const whose = (mine, type, sq) =>
  mine ? t('Tu {piece} de {sq}', { piece: PIECE[type].name, sq }) : t('Su {piece} de {sq}', { piece: PIECE[type].name, sq });

// "lo" / "la" for the piece.
export const itFor = (type) => (FEM[type] ? t('la') : t('lo'));

// The # map's numbers in words, from your side:
//   yours  — "lo atacan dos piezas y lo defiendes con una" / "… y no lo defiende nadie"
//   theirs — "lo atacas con dos piezas y lo defiende una" / "… y no lo defiende nadie"
export function tally({ type, attack, defend }, mine) {
  const it = itFor(type);
  const nobody = t('no {it} defiende nadie', { it });
  if (mine) {
    const att = attack === 1 ? t('{it} ataca una pieza', { it }) : t('{it} atacan {n} piezas', { it, n: num(attack) });
    return t('{a} y {b}', { a: att, b: defend ? t('{it} defiendes con {n}', { it, n: num(defend) }) : nobody });
  }
  const att = attack === 1 ? t('{it} atacas con una pieza', { it }) : t('{it} atacas con {n} piezas', { it, n: num(attack) });
  const def = defend === 1 ? t('{it} defiende una', { it }) : t('{it} defienden {n}', { it, n: num(defend) });
  return t('{a} y {b}', { a: att, b: defend ? def : nobody });
}
