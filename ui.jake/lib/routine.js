// «Antes de mover» (Jugar, aids.routine): the questions a coach drills into a
// beginner before every move, in the order they're asked, answered for the
// position. chess.js and the # map's exchange counting, no engine. More
// information doesn't make the decision easier; asking the same few things
// every move does.
//
//   threat  — ¿Qué quiere su jugada? Check, a mate in one, what the piece that
//             just moved now attacks.
//   loose   — ¿Tienes algo colgando? Your pieces the opponent wins material on.
//   forcing — ¿Tienes jaques, capturas o mate? Checks, captures that win by the
//             count, a mate in one.
//   safe    — ¿Es segura la tuya? Answered when you pick up a piece («¿Y si…?»).
//
// Each: { id, q, ok, says: [text with ⟦SAN⟧ / **bold**], marks: { sq: 'bad' | 'good' } }

import { Chess } from 'chess.js';
import { exchangeOn } from './control';
import { boardAlerts, tally, whose } from './playCoach';
import { PIECE, toYou } from './coach';
import { t, tp } from './i18n';

const other = (c) => (c === 'w' ? 'b' : 'w');
const low = (s) => s[0].toLowerCase() + s.slice(1);

// last — the opponent's move that led here: { uci, san } or null
export function routine(fen, me, last, { whatif = true } = {}) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }
  const them = other(me);
  const alerts = boardAlerts(fen, me);
  const items = [];

  // 1 · Their move.
  {
    const says = [];
    const marks = {};
    if (chess.inCheck()) says.push(t('**Te da jaque:** lo primero es salir de él.'));
    if (alerts.mate) {
      says.push(t('**Amenaza mate:** si no haces nada, {san}.', { san: `⟦${alerts.mate.san}⟧` }));
      marks[alerts.mate.to] = 'bad';
    }
    if (last) {
      const to = last.uci.slice(2, 4);
      const p = chess.get(to);
      if (p && p.color === them) {
        marks[to] = marks[to] || 'bad';
        for (const row of chess.board()) {
          for (const cell of row) {
            if (!cell || cell.color !== me || cell.type === 'k') continue;
            if (!chess.attackers(cell.square, them).includes(to)) continue;
            const x = exchangeOn(fen, cell.square);
            const lost = x && x.net > 0;
            marks[cell.square] = lost ? 'bad' : marks[cell.square] || 'bad';
            const v = { piece: PIECE[p.type].name, target: low(whose(true, cell.type, cell.square)) };
            says.push(lost ? t('Su {piece} ataca {target} **y lo pierdes si no haces algo**.', v) : t('Su {piece} ataca {target}, pero está bien defendido.', v));
          }
        }
      }
    }
    items.push({
      id: 'threat',
      q: t('¿Qué quiere su jugada?'),
      ok: !says.length,
      says: says.length ? says : [last ? t('{san} no ataca nada tuyo directamente. Mira qué casilla ha dejado de vigilar.', { san: `⟦${last.san}⟧` }) : t('Empiezas tú: desarrolla una pieza hacia el centro.')],
      marks,
    });
  }

  // 2 · Your loose pieces.
  {
    const marks = {};
    const says = alerts.danger.slice(0, 3).map((x) => {
      marks[x.square] = 'bad';
      return `**${whose(true, x.type, x.square)}:** ${tally(x, true)}.`;
    });
    items.push({ id: 'loose', q: t('¿Tienes algo colgando?'), ok: !says.length, says: says.length ? says : [t('No: todo lo tuyo aguanta el cambio.')], marks });
  }

  // 3 · Your forcing moves.
  {
    const marks = {};
    const says = [];
    const moves = chess.moves({ verbose: true });
    const mate = moves.find((m) => m.san.endsWith('#'));
    if (mate) {
      says.push(t('**¡Tienes mate!** {san}.', { san: `⟦${mate.san}⟧` }));
      marks[mate.to] = 'good';
    }
    // Captures that win material by the count: their loose pieces, taken
    // with your cheapest piece.
    for (const x of alerts.chances.slice(0, 2)) {
      const take = moves.filter((m) => m.to === x.square && m.captured).sort((a, b) => VAL[a.piece] - VAL[b.piece])[0];
      if (!take) continue;
      marks[x.square] = 'good';
      const what = x.phrase ? toYou(x.phrase) : t('ganas material');
      says.push(`⟦${take.san}⟧: ${what} (${low(tally(x, false))}).`);
    }
    const checks = moves.filter((m) => m.san.endsWith('+'));
    if (checks.length) says.push(tp(checks.length, 'Un jaque: {list}. Un jaque solo vale si gana algo.', '{n} jaques: {list}. Un jaque solo vale si gana algo.', { list: checks.slice(0, 3).map((m) => `⟦${m.san}⟧`).join(', ') }));
    items.push({
      id: 'forcing',
      q: t('¿Tienes jaques, capturas o mate?'),
      ok: !says.length,
      good: !!(mate || alerts.chances.length),
      says: says.length ? says : [t('Nada que gane ya: mejora la pieza peor colocada.')],
      marks,
    });
  }

  // 4 · Your move.
  items.push({
    id: 'safe',
    q: t('¿Es segura la tuya?'),
    ok: true,
    says: [whatif
      ? t('Coge la pieza: **verde** va bien, **rojo** la pierdes, **naranja** deja otra colgando. Pasa por encima (o toca una vez) para ver por qué.')
      : t('Antes de soltarla: ¿quién puede comerla ahí, y qué dejas sin defender?')],
    marks: {},
  });
  return items;
}

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
