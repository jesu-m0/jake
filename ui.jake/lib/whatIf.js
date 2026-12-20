// «¿Y si…?» (the # aids, `whatif`): what a move of yours would change, worked
// out before you play it. chess.js and the # map's exchange counting
// (lib/control.js exchangeOn), no engine — the same nudges the play coach gives
// on your turn (lib/playCoach.js), asked of the position after the move.
//
//   verdict — 'mate'   it mates
//             'loses'  the piece is lost there for less than it took
//             'leaves' it leaves another piece of yours loose, or (full) lets
//                      them mate in one
//             'wins'   it takes something for free, or now wins material on a
//                      piece of theirs that wasn't loose before (a threat)
//             'ok'     none of that
//   notes   — what to say, one short sentence each, worst first (⟦SAN⟧ and
//             **bold** as in the coach's text, components/San.js Prose)
//   marks   — squares to ring: { [sq]: 'bad' | 'good' }
//   fenAfter
//
// A nudge, not a verdict: a counter-threat can make a «loses» fine, and the
// engine still judges the move you play.

import { Chess } from 'chess.js';
import { exchangeOn } from './control';
import { VALUE } from './see';
import { PIECE, materialPhrase } from './coach';
import { t } from './i18n';

const other = (c) => (c === 'w' ? 'b' : 'w');
const RANK = { mate: 4, loses: 3, leaves: 2, wins: 1, ok: 0 };

// Pieces of `owner` that whoever attacks them wins material on: sq -> exchange.
function loose(chess, fen, owner) {
  const out = new Map();
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== owner || cell.type === 'k') continue;
      const x = exchangeOn(fen, cell.square);
      if (x && x.net > 0) out.set(cell.square, x);
    }
  }
  return out;
}

const yours = (type, sq) => t('tu {piece} de {sq}', { piece: PIECE[type].name, sq });
const theirs = (type, sq) => t('su {piece} de {sq}', { piece: PIECE[type].name, sq });

// The position before, worked out once for all the moves of one piece.
function prepare(fen) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const me = chess.turn();
  return { fen, me, mine: loose(chess, fen, me), theirs: loose(chess, fen, other(me)) };
}

function judge(base, from, to, full) {
  const chess = new Chess(base.fen);
  const { me } = base;
  let mv;
  try {
    mv = chess.move({ from, to, promotion: 'q' });
  } catch {
    return null;
  }
  const fenAfter = chess.fen();
  const notes = [];
  const marks = {};
  let verdict = 'ok';
  const raise = (v) => { if (RANK[v] > RANK[verdict]) verdict = v; };
  const took = mv.captured ? VALUE[mv.captured] : 0;

  if (chess.isCheckmate()) {
    return { verdict: 'mate', san: mv.san, fenAfter, notes: [t('**Jaque mate.**')], marks: { [to]: 'good' } };
  }

  // The piece itself, on its new square.
  const x = mv.piece === 'k' ? null : exchangeOn(fenAfter, to);
  const lose = x && x.net > 0 ? x.net : 0;
  if (lose && took - lose < 0) {
    raise('loses');
    marks[to] = 'bad';
    const it = PIECE[mv.piece].el;
    const pro = mv.piece === 'r' || mv.piece === 'q' ? t('la') : t('lo');
    const { attack, defend } = x.count;
    // More of theirs than yours: say the count. Otherwise it's the price: a
    // cheaper piece takes it first.
    const come = attack === 1 ? t('llega una pieza suya') : t('llegan {n} suyas', { n: attack });
    const guard = !defend ? t('no {it} defiende nada', { it: pro })
      : defend === 1 ? t('solo {it} defiende una tuya', { it: pro }) : t('solo {it} defienden {n} tuyas', { it: pro, n: defend });
    const why = attack > defend
      ? t('{a} y {b}', { a: come, b: guard })
      : t('{it} ataca {piece}, que vale menos', { it: pro, piece: PIECE[x.steps[0].piece].un });
    notes.push(t('**Ahí te comen {piece}:** {why}.', { piece: it, why }));
  } else if (took) {
    if (lose) notes.push(t('Cambio: comes {a} y te comen {b}.', { a: PIECE[mv.captured].un, b: PIECE[mv.piece].el }));
    else {
      raise('wins');
      marks[to] = 'good';
      notes.push(t('**Comes {piece} gratis.**', { piece: PIECE[mv.captured].un }));
    }
  }

  // The rest of your pieces: newly loose (it was guarding them, or it opened a
  // line) and newly safe.
  const mineAfter = loose(chess, fenAfter, me);
  mineAfter.delete(to);
  for (const [sq, e] of mineAfter) {
    if (base.mine.has(sq)) continue;
    raise('leaves');
    marks[sq] = 'bad';
    const what = materialPhrase({ gained: e.gained, lost: e.lost });
    notes.push(what ? t('**Deja colgando {piece}**: el rival {what}.', { piece: yours(e.piece.type, sq), what }) : t('**Deja colgando {piece}**.', { piece: yours(e.piece.type, sq) }));
  }
  const saved = [...base.mine.keys()].filter((sq) => sq !== from && !mineAfter.has(sq) && chess.get(sq)?.color === me);
  if (base.mine.has(from) && !lose) saved.push(to);
  for (const sq of saved) {
    marks[sq] = marks[sq] || 'good';
    notes.push(t('Pone a salvo {piece}.', { piece: yours(chess.get(sq).type, sq) }));
  }

  // Theirs: pieces you now win material on that you didn't before.
  const theirsAfter = loose(chess, fenAfter, other(me));
  for (const [sq, e] of theirsAfter) {
    if (base.theirs.has(sq)) continue;
    raise('wins');
    marks[sq] = marks[sq] || 'good';
    notes.push(t('Amenaza {piece}.', { piece: theirs(e.piece.type, sq) }));
  }
  if (chess.inCheck()) notes.push(t('Da jaque.'));

  // Their mate in one after it (only for the move being looked at: it's the
  // costly part).
  if (full) {
    for (const r of chess.moves({ verbose: true })) {
      chess.move(r);
      const mate = chess.isCheckmate();
      chess.undo();
      if (mate) {
        raise('leaves');
        marks[r.to] = 'bad';
        notes.unshift(t('**¡Cuidado! Te dan mate con {san}.**', { san: `⟦${r.san}⟧` }));
        break;
      }
    }
  }

  if (!notes.length) notes.push(t('No cambia nada peligroso: casilla segura.'));
  // Worst first: the bad news (bold, «Deja», «Ahí») before the good.
  notes.sort((a, b) => bad(b) - bad(a));
  return { verdict, san: mv.san, fenAfter, notes, marks };
}
const bad = (n) => (/^\*\*(¡Cuidado|Ahí|Deja)/.test(n) ? 1 : 0);

// Every legal move of the piece on `from`: { [to]: verdict }, for the dots.
export function verdictsFrom(fen, from) {
  const base = prepare(fen);
  if (!base) return {};
  let moves;
  try {
    moves = new Chess(fen).moves({ square: from, verbose: true });
  } catch {
    return {};
  }
  const out = {};
  for (const m of moves) {
    if (out[m.to]) continue; // promotions: one per square (queen)
    const r = judge(base, from, m.to, false);
    if (r) out[m.to] = r.verdict;
  }
  return out;
}

// One move in full: verdict, notes, marks, fenAfter.
export function moveOutcome(fen, from, to) {
  const base = prepare(fen);
  return base ? judge(base, from, to, true) : null;
}
