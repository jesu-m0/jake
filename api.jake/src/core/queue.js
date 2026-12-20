// Serial analysis queue, backed by the `analyses` table (so a restart loses
// nothing: 'running' rows are reset to 'pending' on boot and picked up again).
// One worker, one Stockfish — an analysis takes ~20-40s at the default movetime,
// and this is a friends-scale service; a queue position is fine. Jobs someone
// is waiting for (priority 1) jump the background backlog (priority 0).

const { analyzeGame } = require('./analyze');

function createQueue({ db, engine, config }) {
  let working = false;
  // Progress of the CURRENT job is kept in memory and only flushed to SQLite
  // occasionally — the UI polls once a second and doesn't need durable progress.
  let current = null; // { gameId, progress }

  const stmts = {
    // A finished/failed row starts over; a queued one only gets its priority
    // raised (someone opened it), never lowered by a background re-queue.
    // SET expressions see the OLD row, so every CASE reads the previous status.
    upsert: db.prepare(`
      INSERT INTO analyses (game_id, status, progress, requested_at, priority)
      VALUES (@id, 'pending', 0, unixepoch(), @priority)
      ON CONFLICT (game_id) DO UPDATE SET
        status       = CASE WHEN analyses.status IN ('error', 'done') THEN 'pending' ELSE analyses.status END,
        progress     = CASE WHEN analyses.status IN ('error', 'done') THEN 0 ELSE analyses.progress END,
        error        = CASE WHEN analyses.status IN ('error', 'done') THEN NULL ELSE analyses.error END,
        requested_at = CASE WHEN analyses.status IN ('error', 'done') THEN unixepoch() ELSE analyses.requested_at END,
        priority     = CASE WHEN analyses.status IN ('error', 'done') THEN excluded.priority
                            ELSE MAX(analyses.priority, excluded.priority) END
    `),
    // Someone waiting (an import, a game just opened) goes before the backlog.
    next: db.prepare(`
      SELECT a.game_id, g.pgn, g.rules FROM analyses a JOIN games g ON g.id = a.game_id
      WHERE a.status = 'pending' ORDER BY a.priority DESC, a.requested_at LIMIT 1
    `),
    // Imported PGNs often carry no opening name; the review's book finds one.
    fillOpening: db.prepare("UPDATE games SET opening = ? WHERE id = ? AND (opening IS NULL OR opening = 'Undefined')"),
    markRunning: db.prepare(
      "UPDATE analyses SET status = 'running', started_at = unixepoch(), progress = 0 WHERE game_id = ?"
    ),
    flushProgress: db.prepare('UPDATE analyses SET progress = ? WHERE game_id = ?'),
    markDone: db.prepare(`
      UPDATE analyses SET status = 'done', progress = 1, engine = ?, movetime_ms = ?,
        result_json = ?, error = NULL, finished_at = unixepoch() WHERE game_id = ?
    `),
    markError: db.prepare(
      "UPDATE analyses SET status = 'error', error = ?, finished_at = unixepoch() WHERE game_id = ?"
    ),
  };

  // Recover from a restart mid-analysis.
  db.prepare("UPDATE analyses SET status = 'pending', progress = 0 WHERE status = 'running'").run();

  // Queue a game (new, or retry after error/done). While pending/running it
  // only raises the priority. priority 1 = a person is waiting for it (the
  // default), 0 = background work (scheduler backlog, re-analysis).
  function enqueue(gameId, { priority = 1 } = {}) {
    stmts.upsert.run({ id: gameId, priority });
    setImmediate(work);
  }

  async function work() {
    if (working) return;
    working = true;
    try {
      let row;
      while ((row = stmts.next.get())) {
        stmts.markRunning.run(row.game_id);
        current = { gameId: row.game_id, progress: 0 };
        try {
          if (row.rules && row.rules !== 'chess') {
            throw new Error(`variante no soportada (${row.rules})`);
          }
          let lastFlush = 0;
          const result = await analyzeGame(row.pgn, engine, {
            movetimeMs: config.movetimeMs,
            onProgress: (p) => {
              current = { gameId: row.game_id, progress: p };
              const now = Date.now();
              if (now - lastFlush > 3000) {
                lastFlush = now;
                stmts.flushProgress.run(p, row.game_id);
              }
            },
          });
          stmts.markDone.run(engine.engineName(), config.movetimeMs, JSON.stringify(result), row.game_id);
          const named = result.openings?.[result.openings.length - 1];
          if (named) stmts.fillOpening.run(named.name, row.game_id);
          console.log(`[queue] analizada ${row.game_id} (${result.moves.length} jugadas)`);
        } catch (err) {
          console.error(`[queue] error analizando ${row.game_id}:`, err.message);
          stmts.markError.run(err.message, row.game_id);
        }
        current = null;
      }
    } finally {
      working = false;
      current = null;
    }
  }

  // Live progress for a game: memory for the running one, DB for the rest.
  function progressOf(gameId) {
    if (current && current.gameId === gameId) return current.progress;
    return null;
  }

  // Resume anything pending from before the restart.
  setImmediate(work);

  return { enqueue, progressOf };
}

module.exports = { createQueue };
