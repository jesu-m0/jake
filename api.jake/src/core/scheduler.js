// Background analysis. Every ANALYZE_POLL_MS it syncs each linked chess.com
// account and queues analysis for the WHOLE backlog — every stored standard
// game without an analysis row, not just the AUTO_ANALYZE_MAX newest that the
// dashboard sync grabs. So training positions and progress stats build up on
// their own: play on chess.com, and the server reviews it eventually whether
// or not anyone opens the app.
//
// Deliberately only games with NO analysis row, plus finished reviews made by
// an older analyzer version: rows in 'error' are left for a manual retry
// (re-queueing them every tick would loop on a bad PGN forever).

const { VERSION } = require('./analyze');

function createScheduler({ db, sync, queue, clocks, config }) {
  const listProfiles = db.prepare('SELECT DISTINCT chess_username FROM profiles');
  const listUnanalyzed = db.prepare(`
    SELECT g.id FROM games g LEFT JOIN analyses a ON a.game_id = g.id
    WHERE g.username = ? AND g.rules = 'chess' AND a.game_id IS NULL
    ORDER BY g.end_time DESC
  `);
  // Reviews made by an older core/analyze.js (no engine lines, no book…):
  // redone in the background so every game gets the current review. The old
  // result stays readable meanwhile (GET /games/:id serves it while upgrading).
  const listOutdated = db.prepare(`
    SELECT a.game_id AS id FROM analyses a JOIN games g ON g.id = a.game_id
    WHERE g.username = ? AND a.status = 'done'
      AND COALESCE(json_extract(a.result_json, '$.version'), 1) < ?
    ORDER BY g.end_time DESC
  `);

  let running = false;

  async function tick() {
    if (running) return; // a slow tick (big backlog sync) must not overlap the next
    running = true;
    try {
      for (const { chess_username: username } of listProfiles.all()) {
        try {
          await sync.syncUser(username); // per-username throttle applies; fine at this cadence
        } catch (err) {
          console.error(`[scheduler] sync de ${username} falló:`, err.message);
        }
        const backlog = listUnanalyzed.all(username);
        for (const { id } of backlog) queue.enqueue(id, { priority: 0 });
        if (backlog.length > 0) {
          console.log(`[scheduler] ${username}: ${backlog.length} partida(s) encoladas para análisis`);
        }
        const outdated = listOutdated.all(username, VERSION);
        for (const { id } of outdated) queue.enqueue(id, { priority: 0 });
        if (outdated.length > 0) {
          console.log(`[scheduler] ${username}: ${outdated.length} revisión(es) antiguas encoladas para rehacer`);
        }
      }
      // Imported chess.com games pasted without their clock (core/clocks.js).
      try {
        await clocks.backfill();
      } catch (err) {
        console.error('[scheduler] relojes de importadas:', err.message);
      }
    } finally {
      running = false;
    }
  }

  function start() {
    if (!config.analyzePollMs) {
      console.log('[scheduler] análisis de fondo desactivado (ANALYZE_POLL_MS=0)');
      return;
    }
    // First pass shortly after boot (drains anything accumulated while down),
    // then steady cadence.
    setTimeout(tick, 15 * 1000);
    setInterval(tick, config.analyzePollMs);
    console.log(`[scheduler] análisis de fondo cada ${Math.round(config.analyzePollMs / 60000)} min`);
  }

  return { start, tick };
}

module.exports = { createScheduler };
