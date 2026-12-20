// Training material: the signed-in user's own mistakes, mined from finished
// analyses. Each item is a self-contained puzzle — the position BEFORE the bad
// move plus what was played, what Stockfish wanted, and the evals around it —
// so the frontend can run "find the best move" and explain the answer (the
// coach explanations are computed client-side from these fields) without ever
// re-touching the engine.

const express = require('express');
const { detectMotif, MOTIFS } = require('../core/motifs');
const { ENDGAMES } = require('../data/endgames');

// 'miss' (a win you let go after the rival's error) trains like a mistake.
const SEVERITIES = new Set(['blunder', 'mistake', 'miss']);
const MOTIF_SET = new Set(MOTIFS);

module.exports = function trainingRoutes(ctx) {
  const { db, guards } = ctx;
  const router = express.Router();

  const getLinked = db.prepare('SELECT chess_username FROM profiles WHERE sub = ?');
  const listAnalyzed = db.prepare(`
    SELECT g.id, g.time_class, g.end_time, g.user_color, g.opening,
           g.white_username, g.black_username, a.result_json
    FROM games g JOIN analyses a ON a.game_id = g.id
    WHERE g.username = ? AND a.result_json IS NOT NULL
      AND (@time_class IS NULL OR g.time_class = @time_class)
    ORDER BY g.end_time DESC
    LIMIT @games
  `);

  // GET /training/mistakes?severity=blunder|mistake|miss|all&motif=fork&time_class=blitz&games=100
  // Mistakes are the USER's own (their color only) — practicing the rival's
  // blunders teaches the wrong habit. Each one is tagged with the tactical
  // motif of the move that was missed (core/motifs.js) so the trainer can
  // filter by theme; `motif=other` selects the untagged ones.
  router.get('/training/mistakes', guards.requireSession, (req, res) => {
    const linked = getLinked.get(req.user.sub);
    if (!linked) return res.status(400).json({ error: 'primero vincula tu cuenta de chess.com' });

    const severity = SEVERITIES.has(req.query.severity) ? req.query.severity : null; // null = both
    const motif = MOTIF_SET.has(req.query.motif) || req.query.motif === 'other' ? req.query.motif : null;
    const timeClass = ['bullet', 'blitz', 'rapid', 'daily', 'bot'].includes(req.query.time_class)
      ? req.query.time_class
      : null;
    const games = Math.min(Math.max(Number(req.query.games) || 100, 1), 300);

    const rows = listAnalyzed.all(linked.chess_username, { time_class: timeClass, games });
    const mistakes = [];

    for (const g of rows) {
      let result;
      try {
        result = JSON.parse(g.result_json);
      } catch {
        continue; // a corrupt row must not take training down
      }
      if (!result?.moves?.length) continue;

      const userColor = g.user_color === 'white' ? 'w' : 'b';
      const opponent = g.user_color === 'white' ? g.black_username : g.white_username;

      for (let j = 0; j < result.moves.length; j++) {
        const m = result.moves[j];
        if (m.color !== userColor) continue;
        if (severity ? m.class !== severity : !SEVERITIES.has(m.class)) continue;
        if (!m.best) continue; // nothing to find without an engine answer

        const fenBefore = j > 0 ? result.moves[j - 1].fen : result.startFen;
        const theme = detectMotif({
          fenBefore,
          bestUci: m.best,
          evalBefore: result.evals[j],
          color: m.color,
        });
        if (motif && (motif === 'other' ? theme !== null : theme !== motif)) continue;

        mistakes.push({
          id: `${g.id}:${m.ply}`,
          gameId: g.id,
          ply: m.ply,
          color: m.color,
          class: m.class,
          motif: theme,
          san: m.san,
          uci: m.uci,
          bestSan: m.bestSan,
          bestUci: m.best,
          fenBefore,
          fenAfter: m.fen,
          evalBefore: result.evals[j],
          evalAfter: result.evals[j + 1],
          opponentBest: result.moves[j + 1]?.best ?? null,
          // context for the "de tu partida contra…" line
          opponent,
          opening: g.opening,
          timeClass: g.time_class,
          endTime: g.end_time,
        });
      }
    }

    res.json({ mistakes, gamesScanned: rows.length });
  });

  // GET /training/endgames — the canonical drill set (static data; the play-out
  // itself goes through POST /play/move against the live engine).
  router.get('/training/endgames', guards.requireSession, (req, res) => {
    res.json({ drills: ENDGAMES });
  });

  return router;
};
