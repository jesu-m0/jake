// Opening database for any position (core/explorer.js). Read-only proxy over
// the Lichess explorer: the FEN and the move sequence are validated here, the
// query is normalized and cached there, so the browser never talks to a third
// party (and never sees the token) and a burst of clicks costs at most one
// upstream call per position.

const express = require('express');
const { Chess } = require('chess.js');

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const MAX_PLAY = 40; // plies appended to the root position

// "e2e4,e7e5" -> the same string, or null if anything looks off.
function cleanPlay(play) {
  if (play === undefined || play === '') return null;
  if (typeof play !== 'string' || play.length > 6 * MAX_PLAY) return null;
  const moves = play.split(',');
  if (moves.length > MAX_PLAY || !moves.every((m) => UCI.test(m))) return null;
  return moves.join(',');
}

module.exports = function explorerRoutes(ctx) {
  const { guards, explorer } = ctx;
  const router = express.Router();

  // GET /explorer?fen=<uri-encoded>&db=masters|lichess[&play=e2e4,e7e5][&speeds=..&ratings=..]
  router.get('/explorer', guards.requireSession, async (req, res, next) => {
    try {
      const { fen, db, play, speeds, ratings } = req.query;
      if (typeof fen !== 'string' || fen.length > 120) {
        return res.status(400).json({ error: 'posición (FEN) no válida' });
      }
      try {
        new Chess(fen); // standard chess only — the books hold nothing else
      } catch {
        return res.status(400).json({ error: 'posición (FEN) no válida' });
      }
      if (play !== undefined && cleanPlay(play) === null) {
        return res.status(400).json({ error: 'secuencia de jugadas no válida' });
      }

      res.json(await explorer.query({ db, fen, play: cleanPlay(play), speeds, ratings }));
    } catch (err) {
      next(err);
    }
  });

  return router;
};
