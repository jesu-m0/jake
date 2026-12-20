// Checks the diagrams of the opening trainer (lib/openingLessons.js): every
// line is legal from the opening's moves, every `aim` / `hit` arrow starts on
// a piece of the right side that really reaches its square, every `go` arrow
// starts on one of yours, and the rings sit where they say. No host node:
//
//   docker run --rm -v "$PWD":/app -w /app node:22-bookworm-slim node tools/check-openings.mjs
//
// (from ui.jake/, with node_modules installed). Exits 1 on any problem.

import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Chess } from 'chess.js';

// The lesson file imports the coach for piece names; the checker doesn't need it.
const src = readFileSync(new URL('../lib/openingLessons.js', import.meta.url), 'utf8')
  .replace("import { PIECE } from './coach';", 'const PIECE = {};')
  .replace("from 'chess.js'", `from '${import.meta.resolve('chess.js')}'`);
const tmp = join(tmpdir(), `openings-${process.pid}.mjs`);
writeFileSync(tmp, src);
const { LESSONS, lessonSteps } = await import(pathToFileURL(tmp).href);
rmSync(tmp);

const other = (c) => (c === 'w' ? 'b' : 'w');
let bad = 0;
const fail = (where, msg) => { bad++; console.log(`✗ ${where}: ${msg}`); };

for (const lesson of LESSONS) {
  for (const color of lesson.color ? [lesson.color] : ['w', 'b']) {
    for (const step of lessonSteps(lesson, color)) {
      const where = `${lesson.id}/${color} ${step.kind}${step.n || ''}`;
      if (!step.text) fail(where, 'sin texto');
      const c = new Chess();
      let ok = true;
      for (const san of step.full) {
        try { c.move(san); } catch { fail(where, `jugada ilegal ${san} (tras ${c.history().join(' ')})`); ok = false; break; }
      }
      if (!ok) continue;
      const check = (list, side, reach) => {
        for (const a of list) {
          const [from, to] = a.split('-');
          const p = c.get(from);
          if (!p || p.color !== side) { fail(where, `${a}: en ${from} no hay pieza de ${side}`); continue; }
          if (reach && !c.attackers(to, side).includes(from)) fail(where, `${a}: ${p.type}${from} no llega a ${to}`);
        }
      };
      check(step.go, color, false);
      check(step.aim, color, true);
      check(step.hit, other(color), true);
      for (const sq of step.danger) if (!c.get(sq)) fail(where, `danger ${sq} vacía`);
      const all = [...step.go, ...step.aim, ...step.hit].flatMap((a) => a.split('-'));
      for (const sq of [...all, ...step.target, ...step.danger, ...step.good]) {
        if (!/^[a-h][1-8]$/.test(sq)) fail(where, `casilla rara ${sq}`);
      }
      const last = c.history({ verbose: true }).at(-1);
      console.log(`✓ ${where.padEnd(26)} ${step.full.length} medias · última ${last ? last.san : '—'}`);
    }
  }
}
console.log(bad ? `\n${bad} problema(s)` : '\nTodo bien');
process.exit(bad ? 1 : 0);
