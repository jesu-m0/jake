// Bot against bot with the real Stockfish, to check the ELO order of Jugar's
// bots (lib/bots.js): each pair of neighbours plays N games, colours
// alternating; the stronger one should take most of the points. Games longer
// than 160 plies are adjudicated by the engine (±3 pawns, else a draw).
// Runs in the api's image, which has Stockfish and engine.js:
//
//   docker run --rm -v "$PWD":/ui -w /ui apijake-api node tools/bot-tourney.mjs 6 [first-bot-id]
//
// (from ui.jake/, with node_modules installed). Each bot thinks half its
// usual time; a pair of neighbours × 6 games takes three or four minutes.
// A third argument stops after that many pairs.

import { createRequire } from 'node:module';
import { Chess } from 'chess.js';
import { loadBots } from './load-bots.mjs';

const require = createRequire(import.meta.url);
const { createEngine } = require('/app/src/core/engine.js');
const engine = createEngine({ stockfishPath: '/usr/games/stockfish', threads: 1, hashMb: 32 });
const { BOTS, bookMove, botMove } = await loadBots();
const N = +(process.argv[2] || 4);
const only = process.argv[3] || null;
const pairs = +(process.argv[4] || 0);
let done = 0;

async function move(bot, c, hist, prev) {
  const fen = c.fen();
  const color = c.turn();
  if (bot.skill != null) return (await engine.search(fen, { movetimeMs: 250, multipv: 1, skill: bot.skill })).bestmove;
  const book = bookMove(bot, hist, color);
  if (book) return book;
  const { lines } = await engine.search(fen, { movetimeMs: Math.round((bot.ms || 300) / 2), multipv: 5, skill: 20 });
  // The engine answers from the side to move; the bots read White's view.
  const sign = color === 'w' ? 1 : -1;
  return botMove(bot, fen, lines.map((l) => ({ cp: l.cp == null ? null : sign * l.cp, mate: l.mate == null ? null : sign * l.mate, uci: l.pv[0] })), Math.random, { prev });
}

async function game(white, black) {
  const c = new Chess();
  const hist = [];
  let prev = null;
  while (!c.isGameOver() && hist.length < 160) {
    const uci = await move(c.turn() === 'w' ? white : black, c, hist, prev);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    hist.push(m.san);
    prev = m.lan;
  }
  if (c.isCheckmate()) return { r: c.turn() === 'w' ? 0 : 1, why: 'mate', n: hist.length };
  if (c.isGameOver()) return { r: 0.5, why: 'tablas', n: hist.length };
  const l = (await engine.search(c.fen(), { movetimeMs: 300, multipv: 1, skill: 20 })).lines[0];
  const cp = (l.mate != null ? Math.sign(l.mate) * 10000 : l.cp) * (c.turn() === 'w' ? 1 : -1);
  return { r: cp > 300 ? 1 : cp < -300 ? 0 : 0.5, why: `adj ${cp}`, n: hist.length };
}

for (let i = 0; i + 1 < BOTS.length; i++) {
  const lo = BOTS[i];
  const hi = BOTS[i + 1];
  if (only && lo.id !== only && !done) continue;
  if (pairs && done >= pairs) break;
  done++;
  let score = 0;
  const notes = [];
  for (let g = 0; g < N; g++) {
    const hiWhite = g % 2 === 0;
    const res = await game(hiWhite ? hi : lo, hiWhite ? lo : hi);
    const s = hiWhite ? res.r : 1 - res.r;
    score += s;
    notes.push(`${s}(${res.why},${res.n})`);
  }
  console.log(`${hi.id} contra ${lo.id}: ${score}/${N}   ${notes.join(' ')}`);
}
process.exit(0);
