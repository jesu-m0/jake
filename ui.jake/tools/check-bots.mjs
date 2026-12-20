// Checks the opening books of Jugar's bots (lib/bots.js): every line without
// wildcards is legal from the start, and each bot, fed random answers, still
// finds its next book move where its lines say (the `*` lines). No host node:
//
//   docker run --rm -v "$PWD":/app -w /app node:22-bookworm-slim node tools/check-bots.mjs
//
// (from ui.jake/, with node_modules installed). Exits 1 on any illegal line.

import { loadBots } from './load-bots.mjs';
import { Chess } from 'chess.js';

const { BOTS, bookMove } = await loadBots();
let bad = 0;
for (const b of BOTS) {
  for (const color of ['w', 'b']) {
    for (const line of b.book?.[color] || []) {
      const mv = line.split(' ');
      if (mv.includes('*')) continue;
      const c = new Chess();
      for (const [i, san] of mv.entries()) {
        try {
          c.move(san.replace(/[+#]$/, ''));
        } catch {
          console.log(`ILEGAL  ${b.id} (${color}) «${line}», jugada ${i + 1}: ${san}`);
          bad++;
          break;
        }
      }
    }
  }
}
// How far each book gets against random answers (two tries per colour).
for (const b of BOTS) {
  for (const color of ['w', 'b']) {
    for (let k = 0; k < 2; k++) {
      const c = new Chess();
      const hist = [];
      for (let ply = 0; ply < 18 && !c.isGameOver(); ply++) {
        let uci;
        if ((ply % 2 === 0) === (color === 'w')) {
          uci = bookMove(b, hist, color);
          if (!uci) break;
        } else {
          const ms = c.moves({ verbose: true });
          uci = ms[Math.floor(Math.random() * ms.length)].lan;
        }
        hist.push(c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }).san);
      }
      console.log(`${b.id.padEnd(7)} ${color}  ${hist.join(' ') || '(sin libro aquí)'}`);
    }
  }
}
console.log(bad ? `\n${bad} líneas ilegales` : '\nLibros OK');
process.exit(bad ? 1 : 0);
