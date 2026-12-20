// Puzzles: the Lichess library (core/puzzles.js) as a path of worlds, a free
// rated mode, the puzzle of the day and the history. Open to every Jake user —
// unlike the trainer, no chess.com account is needed.

const express = require('express');

module.exports = function puzzleRoutes(ctx) {
  const { guards, puzzles } = ctx;
  const router = express.Router();

  // While the library is being built (first boot) every route says so.
  function ready(req, res, next) {
    if (puzzles.ready) return next();
    res.status(503).json({ error: 'Preparando los puzles…', preparing: puzzles.importing });
  }
  const send = (res, out) => (out?.error ? res.status(out.status || 400).json({ error: out.error }) : res.json(out));

  router.use('/puzzles', guards.requireSession, ready);

  // GET /puzzles/home — rating, the map with progress, today's state.
  router.get('/puzzles/home', (req, res) => res.json(puzzles.home(req.user.sub)));

  // GET /puzzles/themes — tactic themes in the library (free-mode filter).
  router.get('/puzzles/themes', (req, res) => res.json({ themes: puzzles.themes }));

  // POST /puzzles/runs { node } — deal a level or a boss of the path.
  router.post('/puzzles/runs', (req, res) => send(res, puzzles.startRun(req.user.sub, String(req.body?.node || ''))));

  // POST /puzzles/runs/:id/finish — stars, pass, what it unlocked.
  router.post('/puzzles/runs/:id/finish', (req, res) => send(res, puzzles.finish(req.user.sub, Number(req.params.id))));

  // POST /puzzles/attempts { puzzleId, runId?, mode, solved, mistakes, hints, revealed, ms }
  router.post('/puzzles/attempts', (req, res) => send(res, puzzles.record(req.user.sub, req.body || {})));

  // GET /puzzles/next?theme=fork&exclude=a,b — one rated puzzle near your rating.
  router.get('/puzzles/next', (req, res) => {
    const exclude = String(req.query.exclude || '').split(',').filter(Boolean).slice(0, 50);
    const p = puzzles.next(req.user.sub, { theme: req.query.theme ? String(req.query.theme) : null, exclude });
    if (!p) return res.status(404).json({ error: 'no quedan puzles de este tipo' });
    res.json({ puzzle: p });
  });

  // GET /puzzles/daily — today's puzzle (Madrid day), done or not, the streak.
  router.get('/puzzles/daily', (req, res) => {
    const d = puzzles.daily(req.user.sub);
    if (!d) return res.status(404).json({ error: 'hoy no hay puzle' });
    res.json(d);
  });

  // GET /puzzles/stats — the history: rating curve, themes, recent, calendar.
  router.get('/puzzles/stats', (req, res) => res.json(puzzles.stats(req.user.sub)));

  // GET /puzzles/:id — one puzzle, to replay it (unrated).
  router.get('/puzzles/:id', (req, res) => {
    const p = puzzles.byId(String(req.params.id));
    if (!p) return res.status(404).json({ error: 'puzle desconocido' });
    res.json({ puzzle: p });
  });

  return router;
};
