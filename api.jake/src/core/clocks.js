// The clock of an imported chess.com game. «Compartir → PGN» leaves the
// [%clk] comments out unless «Tiempos» is ticked, and without them the review
// can't show how the time went. A live or daily game sits, clocks and all, in
// both players' public monthly archive: find it there by its link and keep that
// PGN — after checking it's the same moves. Games against chess.com's bots
// (/game/computer/) and from other sites have no archive: they stay as pasted.
//
// Best-effort by design: chess.com down, a closed account or a game not
// archived yet (it can take a minute after the end) just means no clock for
// now. The import tries once; the scheduler's backfill retries for a while.

const { Chess } = require('chess.js');

const GAME_URL = /chess\.com\/(?:analysis\/)?game\/(live|daily)\/(\d+)/;
const RETRY_DAYS = 30; // the backfill gives up on a game this old

const hasClocks = (pgn) => /\[%clk\s/.test(pgn || '');

function movesOf(pgn) {
  const c = new Chess();
  c.loadPgn(pgn);
  return c.history({ verbose: true }).map((m) => m.lan).join(' ');
}

// Archive months worth a look, [year, month]: the PGN's end and start dates
// (a daily game can span months), else the stored end time.
function monthsOf(game) {
  const out = [];
  for (const tag of ['EndDate', 'UTCDate', 'Date']) {
    const m = (game.pgn || '').match(new RegExp(`\\[${tag} "(\\d{4})\\.(\\d{2})\\.\\d{2}"\\]`));
    if (m) out.push([Number(m[1]), Number(m[2])]);
  }
  if (!out.length && game.end_time) {
    const d = new Date(game.end_time * 1000);
    out.push([d.getUTCFullYear(), d.getUTCMonth() + 1]);
  }
  return out.filter(([y, mo], i) => out.findIndex(([y2, mo2]) => y2 === y && mo2 === mo) === i);
}

function createClocks({ db, chesscom, queue }) {
  // The archived PGN (with clocks) of an imported chess.com game, or null.
  async function archivedPgn(game) {
    if (hasClocks(game.pgn)) return null;
    const link = String(game.url || '').match(GAME_URL);
    if (!link) return null;
    let moves;
    try {
      moves = movesOf(game.pgn);
    } catch {
      return null;
    }
    const now = new Date();
    for (const [year, month] of monthsOf(game)) {
      const current = year === now.getUTCFullYear() && month === now.getUTCMonth() + 1;
      for (const name of [game.white_username, game.black_username]) {
        let data;
        try {
          data = await chesscom.monthlyGames(name, year, month, { current });
        } catch {
          continue;
        }
        const hit = (data.games || []).find((g) => String(g.url || '').match(GAME_URL)?.[2] === link[2]);
        if (!hit || !hasClocks(hit.pgn)) continue;
        try {
          if (movesOf(hit.pgn) === moves) return hit.pgn;
        } catch {
          // an archive PGN that doesn't parse is no better than ours
        }
      }
    }
    return null;
  }

  // Imports from chess.com still without clocks, recent enough to retry.
  const listMissing = db.prepare(`
    SELECT id, url, pgn, end_time, white_username, black_username FROM games
    WHERE source = 'import' AND url LIKE '%chess.com/%game/%' AND instr(pgn, '[%clk') = 0
      AND end_time >= unixepoch() - ?
  `);
  const setPgn = db.prepare('UPDATE games SET pgn = ? WHERE id = ?');

  // Fill them in, and redo their review (the per-move clocks feed insights).
  async function backfill() {
    let filled = 0;
    for (const game of listMissing.all(RETRY_DAYS * 86400)) {
      const pgn = await archivedPgn(game);
      if (!pgn) continue;
      setPgn.run(pgn, game.id);
      queue.enqueue(game.id, { priority: 0 });
      filled += 1;
    }
    if (filled) console.log(`[clocks] ${filled} partida(s) importada(s) con su reloj recuperado de chess.com`);
  }

  return { archivedPgn, backfill };
}

module.exports = { createClocks, hasClocks };
