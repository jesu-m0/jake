// Games + analysis. The list and sync are scoped to the signed-in user's linked
// chess.com account; a game detail is by id (friends-level service — any signed-in
// user may open any stored game, e.g. via a shared link).

const express = require('express');
const { parseImport } = require('../core/importPgn');
const { VERSION } = require('../core/analyze');

module.exports = function gamesRoutes(ctx) {
  const { db, guards, sync, queue, clocks, config } = ctx;
  const router = express.Router();

  const getLinked = db.prepare('SELECT chess_username FROM profiles WHERE sub = ?');
  const listGames = db.prepare(`
    SELECT g.id, g.url, g.time_class, g.time_control, g.rated, g.end_time,
           g.white_username, g.white_rating, g.black_username, g.black_rating,
           g.user_color, g.user_result, g.end_reason, g.opening, g.rules, g.source,
           a.status AS analysis_status,
           json_extract(a.result_json, '$.accuracy.white') AS acc_white,
           json_extract(a.result_json, '$.accuracy.black') AS acc_black
    FROM games g LEFT JOIN analyses a ON a.game_id = g.id
    WHERE g.username = ? AND (@time_class IS NULL OR g.time_class = @time_class)
      AND (@source IS NULL OR (@source = 'imported') = (g.source IS NOT NULL))
    ORDER BY g.end_time DESC
    LIMIT @limit OFFSET @offset
  `);
  const countGames = db.prepare(`
    SELECT COUNT(*) AS n FROM games WHERE username = ? AND (@time_class IS NULL OR time_class = @time_class)
      AND (@source IS NULL OR (@source = 'imported') = (source IS NOT NULL))
  `);
  const getGame = db.prepare('SELECT * FROM games WHERE id = ?');
  const getAnalysis = db.prepare('SELECT * FROM analyses WHERE game_id = ?');
  const insertGame = db.prepare(`
    INSERT INTO games (
      id, username, url, pgn, rules, time_class, time_control, rated, end_time,
      white_username, white_rating, black_username, black_rating,
      user_color, user_result, end_reason, opening, eco_url, created_at, source
    ) VALUES (
      @id, @username, @url, @pgn, @rules, @time_class, @time_control, @rated, @end_time,
      @white_username, @white_rating, @black_username, @black_rating,
      @user_color, @user_result, @end_reason, @opening, @eco_url, unixepoch(), @source
    )
    ON CONFLICT (id) DO NOTHING
  `);
  const deleteGame = db.prepare('DELETE FROM games WHERE id = ?');

  function linkedOr400(req, res) {
    const row = getLinked.get(req.user.sub);
    if (!row) {
      res.status(400).json({ error: 'primero vincula tu cuenta de chess.com' });
      return null;
    }
    return row.chess_username;
  }

  // Pull fresh games from chess.com (throttled per username), auto-queue analysis
  // for the newest arrivals. The dashboard calls this on load: play, open, done.
  // `reason` (open · resume · button · watch) only feeds the log line, so that
  // "I pressed refresh and nothing came" can be checked afterwards: one line per
  // button press and per sync that brought something.
  const REASONS = new Set(['open', 'resume', 'button', 'watch']);
  router.post('/sync', guards.requireSession, async (req, res, next) => {
    const reason = REASONS.has(req.body?.reason) ? req.body.reason : 'open';
    const t0 = Date.now();
    try {
      const username = linkedOr400(req, res);
      if (!username) return;
      const { throttled, retryInMs, added, newIds, latest } = await sync.syncUser(username);
      if (config.autoAnalyze) {
        for (const g of newIds.slice(0, config.autoAnalyzeMax)) {
          if (g.rules === 'chess') queue.enqueue(g.id); // someone is looking: priority
        }
      }
      if (!throttled && (reason === 'button' || added > 0)) {
        const ago = latest ? `${Math.round((Date.now() / 1000 - latest) / 60)} min` : '—';
        console.log(`[sync] ${username} (${reason}): ${added} nueva(s) · la última de chess.com acabó hace ${ago} · ${Date.now() - t0} ms`);
      }
      res.json({ throttled, retryInMs, added, latest });
    } catch (err) {
      console.error(`[sync] (${reason}) falló tras ${Date.now() - t0} ms:`, err.message);
      next(err);
    }
  });

  router.get('/games', guards.requireSession, (req, res) => {
    const username = linkedOr400(req, res);
    if (!username) return;
    const timeClass = ['bullet', 'blitz', 'rapid', 'daily', 'bot'].includes(req.query.time_class)
      ? req.query.time_class
      : null;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    // source=imported: pasted PGNs + games played in /jugar; source=chesscom: synced ones.
    const source = ['imported', 'chesscom'].includes(req.query.source) ? req.query.source : null;
    const params = { time_class: timeClass, source, limit, offset };
    const games = listGames.all(username, params).map((g) => ({
      ...g,
      analysis_status: g.analysis_status || null,
      // Live progress for the one being analyzed right now (memory, not DB).
      analysis_progress: g.analysis_status === 'running' ? queue.progressOf(g.id) : null,
      user_accuracy: g.user_color === 'white' ? g.acc_white : g.acc_black,
    }));
    res.json({ games, total: countGames.get(username, params).n, username });
  });

  // The stored review travels whenever there is one — also while it is being
  // redone (re-analysis by a newer analyzer, a manual retry): the page keeps
  // showing the old review and swaps in the new one when it lands.
  router.get('/games/:id', guards.requireSession, (req, res) => {
    const game = getGame.get(req.params.id);
    if (!game) return res.status(404).json({ error: 'partida no encontrada' });
    const a = getAnalysis.get(game.id);
    const result = a && a.result_json ? JSON.parse(a.result_json) : null;
    res.json({
      game,
      analysis: a
        ? {
            status: a.status,
            progress: a.status === 'running' ? queue.progressOf(a.game_id) ?? a.progress : a.progress,
            engine: a.engine,
            movetimeMs: a.movetime_ms,
            error: a.error,
            result,
            version: result ? result.version || 1 : null,
            current: VERSION,
          }
        : null,
    });
  });

  // Review a game the chess.com API doesn't list: paste its PGN (games vs
  // chess.com's bots, other sites) or send the one just played in /jugar.
  // A chess.com game pasted without its clock gets it from the public archive
  // (core/clocks.js). Analysis is queued at once, ahead of any background work.
  router.post('/games/import', guards.requireSession, async (req, res, next) => {
    const username = linkedOr400(req, res);
    if (!username) return;
    let row;
    try {
      row = parseImport(req.body?.pgn, {
        username,
        color: req.body?.color,
        source: req.body?.source === 'jaque' ? 'jaque' : 'import',
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    try {
      if (row.source === 'import') {
        const pgn = await clocks.archivedPgn(row).catch(() => null);
        if (pgn) row.pgn = pgn;
      }
      const added = insertGame.run(row).changes > 0;
      const a = getAnalysis.get(row.id);
      if (!a || a.status === 'error') queue.enqueue(row.id);
      res.status(added ? 201 : 200).json({ id: row.id, duplicate: !added });
    } catch (err) {
      next(err);
    }
  });

  // Only imported games can be removed (synced ones would come back on the
  // next sync anyway), and only by the account that owns them.
  router.delete('/games/:id', guards.requireSession, (req, res) => {
    const username = linkedOr400(req, res);
    if (!username) return;
    const game = getGame.get(req.params.id);
    if (!game) return res.status(404).json({ error: 'partida no encontrada' });
    if (!game.source || game.username !== username) {
      return res.status(403).json({ error: 'solo puedes borrar partidas que hayas importado tú' });
    }
    deleteGame.run(game.id); // the analysis row goes with it (ON DELETE CASCADE)
    res.json({ ok: true });
  });

  // Queue (or retry) the Stockfish review. While already pending/running it
  // only raises the job's priority (an old review being redone in the
  // background jumps the queue when someone opens it).
  router.post('/games/:id/analyze', guards.requireSession, (req, res) => {
    const game = getGame.get(req.params.id);
    if (!game) return res.status(404).json({ error: 'partida no encontrada' });
    if (game.rules !== 'chess') return res.status(400).json({ error: `variante no soportada (${game.rules})` });
    queue.enqueue(game.id);
    const a = getAnalysis.get(game.id);
    res.json({ status: a ? a.status : 'pending' });
  });

  // Light poll while an analysis runs (the page re-fetches the game when done).
  router.get('/games/:id/analysis', guards.requireSession, (req, res) => {
    const a = getAnalysis.get(req.params.id);
    if (!a) return res.status(404).json({ error: 'sin análisis' });
    res.json({
      status: a.status,
      progress: a.status === 'running' ? queue.progressOf(a.game_id) ?? a.progress : a.progress,
      error: a.error,
    });
  });

  return router;
};
