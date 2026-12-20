// Interactive engine endpoints — the analysis board and play-vs-Stockfish.
// These run on their OWN engine instance (ctx.engineLive), spawned separately
// from the review queue's engine, so a live request never waits behind the
// background backlog. Calls on the live engine are still serialized (one
// process), which is the natural rate limit for a friends-scale service.

const express = require('express');
const { Chess } = require('chess.js');

// Engine score (side to move) -> White's perspective, same convention as the
// stored reviews so the UI can reuse evalText()/winPct() untouched.
function normalizeToWhite(score, sideToMove) {
  if (sideToMove === 'w') return { cp: score.cp, mate: score.mate };
  return {
    cp: score.cp === null ? null : -score.cp,
    mate: score.mate === null ? null : -score.mate,
  };
}

// Validate a client FEN. Returns a Chess instance or null.
function loadFen(fen) {
  if (typeof fen !== 'string' || fen.length > 120) return null;
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

// A PV of UCI moves -> SAN moves, replayed from `fen` (stops at the first move
// that doesn't apply — engine PVs can outrun chess.js on edge cases).
function pvToSan(fen, pv, maxPlies) {
  const c = new Chess(fen);
  const out = [];
  for (const uci of pv.slice(0, maxPlies)) {
    try {
      const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      out.push(mv.san);
    } catch {
      break;
    }
  }
  return out;
}

function endState(c) {
  if (c.isCheckmate()) return { over: true, reason: 'checkmate', winner: c.turn() === 'w' ? 'b' : 'w' };
  if (c.isStalemate()) return { over: true, reason: 'stalemate', winner: null };
  if (c.isThreefoldRepetition()) return { over: true, reason: 'repetition', winner: null };
  if (c.isInsufficientMaterial()) return { over: true, reason: 'insufficient', winner: null };
  if (c.isDraw()) return { over: true, reason: 'draw', winner: null };
  return null;
}

const clamp = (v, lo, hi, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt;
};

module.exports = function analysisRoutes(ctx) {
  const { guards, engineLive, evalCache } = ctx;
  const router = express.Router();

  // Top engine lines for an arbitrary position (the analysis board and the
  // explorer's engine strip). MultiPV capped at 5 and movetime at 5s:
  // interactive, not a lab. Answers go through core/evalCache, so revisiting a
  // position — which is most of what browsing a tree does — costs nothing.
  router.post('/analysis/position', guards.requireSession, async (req, res, next) => {
    try {
      const { fen } = req.body || {};
      const c = loadFen(fen);
      if (!c) return res.status(400).json({ error: 'posición (FEN) no válida' });

      const over = endState(c);
      if (over) return res.json({ end: over, lines: [], engine: engineLive.engineName() });

      const multipv = clamp(req.body.multipv, 1, 5, 3);
      const movetimeMs = clamp(req.body.movetimeMs, 200, 5000, 1200);
      const sideToMove = c.turn();
      // How many moves the engine had to choose between. The explorer needs it
      // to know whether "in the engine's top 5" means anything: in a position
      // with five legal moves it doesn't.
      const legalMoves = c.moves().length;

      const payload = await evalCache.search(fen, { multipv, movetimeMs }, async () => {
        const { lines } = await engineLive.search(fen, { movetimeMs, multipv, skill: 20 });
        return {
          end: null,
          engine: engineLive.engineName(),
          legalMoves,
          lines: lines.map((l) => ({
            ...normalizeToWhite({ cp: l.cp, mate: l.mate }, sideToMove),
            uci: l.pv[0] || null,
            pv: l.pv.slice(0, 12), // uci — the review's coach replays it
            pvSan: pvToSan(fen, l.pv, 12),
          })),
        };
      });
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // One engine reply at an adjustable strength (play vs the bot / endgame
  // drills). Low skill needs little time; movetime stays sub-second by default
  // so the game feels alive.
  router.post('/play/move', guards.requireSession, async (req, res, next) => {
    try {
      const { fen } = req.body || {};
      const c = loadFen(fen);
      if (!c) return res.status(400).json({ error: 'posición (FEN) no válida' });

      const over = endState(c);
      if (over) return res.json({ end: over, move: null });

      const skill = clamp(req.body.skill, 0, 20, 8);
      const movetimeMs = clamp(req.body.movetimeMs, 50, 2000, 400);

      const { bestmove } = await engineLive.search(fen, { movetimeMs, multipv: 1, skill });
      if (!bestmove) return res.json({ end: endState(c), move: null });

      const mv = c.move({ from: bestmove.slice(0, 2), to: bestmove.slice(2, 4), promotion: bestmove[4] });
      res.json({
        move: { uci: bestmove, san: mv.san },
        fenAfter: c.fen(),
        end: endState(c),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
};
