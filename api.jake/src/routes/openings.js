// Opening explorer — the user's repertoire mined from their own games
// (core/repertoire.js). Split by the color played; stats are the user's, not
// theory: "what do I play here and how does it go for me".

const express = require('express');

module.exports = function openingsRoutes(ctx) {
  const { db, guards, repertoire } = ctx;
  const router = express.Router();

  const getLinked = db.prepare('SELECT chess_username FROM profiles WHERE sub = ?');
  const getGameCards = db.prepare(`
    SELECT id, end_time, time_class, user_color, user_result, opening,
           white_username, black_username
    FROM games WHERE id IN (SELECT value FROM json_each(?))
    ORDER BY end_time DESC
  `);

  function linkedOr400(req, res) {
    const row = getLinked.get(req.user.sub);
    if (!row) {
      res.status(400).json({ error: 'primero vincula tu cuenta de chess.com' });
      return null;
    }
    return row.chess_username;
  }

  const colorOf = (q) => (q === 'black' ? 'black' : 'white');

  // GET /openings/tree?color=white|black&fen=<uri-encoded fen>
  // Next moves from the position with the user's stats + example games.
  router.get('/openings/tree', guards.requireSession, (req, res) => {
    const username = linkedOr400(req, res);
    if (!username) return;
    const color = colorOf(req.query.color);
    const fen = typeof req.query.fen === 'string' && req.query.fen.length <= 120 ? req.query.fen : null;

    const { moves, gameIds, totalGames } = repertoire.explore(username, color, fen);
    const games = gameIds.length ? getGameCards.all(JSON.stringify(gameIds)) : [];
    res.json({
      color,
      totalGames,
      moves: moves.map((m) => ({
        ...m,
        score: Math.round(((m.win + m.draw / 2) / m.n) * 100),
      })),
      games: games.map((g) => ({
        id: g.id,
        endTime: g.end_time,
        timeClass: g.time_class,
        result: g.user_result,
        opening: g.opening,
        opponent: g.user_color === 'white' ? g.black_username : g.white_username,
      })),
    });
  });

  // GET /openings/lines?color=white|black — most-played lines, worst score
  // first: where the repertoire leaks points.
  router.get('/openings/lines', guards.requireSession, (req, res) => {
    const username = linkedOr400(req, res);
    if (!username) return;
    const color = colorOf(req.query.color);
    res.json({ color, lines: repertoire.problemLines(username, color) });
  });

  return router;
};
