// lib/bots.js is written for Next (bare `chess.js` import in an ES module that
// node would load as CommonJS): copy it to a temp .mjs with the import resolved
// and load that. Shared by check-bots.mjs and bot-tourney.mjs.

import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadBots() {
  const src = readFileSync(new URL('../lib/bots.js', import.meta.url), 'utf8')
    .replace("from 'chess.js'", `from '${import.meta.resolve('chess.js')}'`);
  const tmp = join(tmpdir(), `bots-${process.pid}.mjs`);
  writeFileSync(tmp, src);
  try {
    return await import(pathToFileURL(tmp).href);
  } finally {
    rmSync(tmp);
  }
}
