// Insights — the chess.com-"Insights"-style aggregates, computed from what the
// server already stores: the games table (ratings, results, times) plus the
// per-move breakdown in analyses.result_json (accuracy, classes, clocks).
//
// One pass over the last N games per request. At friends scale (~hundreds of
// games, one JSON.parse each) this stays well under a second; no cache table.
//
// The per-game series goes to the client raw — ELO chart, error trend and
// results by color/hour are trivial client-side (and the browser knows the
// user's timezone, which by-hour needs). Phase and clock aggregates need the
// full per-move walk, so those are computed here.

const express = require('express');
const { phaseOf } = require('../core/phase');

const TIME_CLASSES = ['bullet', 'blitz', 'rapid', 'daily', 'bot'];

// A 'miss' (the chance after the rival's error, let go) is a mistake for these
// tallies — the review labels it apart, the trend just counts it.
const errorKey = (cls) => (cls === 'miss' ? 'mistake' : cls);

// chess.com time control: "180", "600+5" -> base seconds + increment. Daily
// controls ("1/86400") don't parse -> null base -> no time stats for them.
function parseTimeControl(tc) {
  const m = String(tc || '').match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return { base: null, inc: 0 };
  return { base: Number(m[1]), inc: Number(m[2] || 0) };
}

// Remaining-clock buckets for the "did I blunder in time trouble?" table.
const CLOCK_BUCKETS = [
  { id: 'lt10', label: '< 10 s', max: 10 },
  { id: 'lt30', label: '10–30 s', max: 30 },
  { id: 'lt60', label: '30–60 s', max: 60 },
  { id: 'gte60', label: '≥ 1 min', max: Infinity },
];

function emptyPhase() {
  return { moves: 0, accSum: 0, accMoves: 0, inaccuracy: 0, mistake: 0, blunder: 0, spentSum: 0, spentMoves: 0 };
}

module.exports = function insightsRoutes(ctx) {
  const { db, guards } = ctx;
  const router = express.Router();

  const getLinked = db.prepare('SELECT chess_username FROM profiles WHERE sub = ?');
  const listGames = db.prepare(`
    SELECT g.id, g.time_class, g.time_control, g.end_time, g.user_color, g.user_result,
           g.white_rating, g.black_rating, g.rated,
           a.status AS analysis_status, a.result_json
    FROM games g LEFT JOIN analyses a ON a.game_id = g.id
    WHERE g.username = ? AND (@time_class IS NULL OR g.time_class = @time_class)
    ORDER BY g.end_time DESC
    LIMIT @games
  `);

  // GET /insights?time_class=blitz&games=200
  router.get('/insights', guards.requireSession, (req, res) => {
    const linked = getLinked.get(req.user.sub);
    if (!linked) return res.status(400).json({ error: 'primero vincula tu cuenta de chess.com' });

    const timeClass = TIME_CLASSES.includes(req.query.time_class) ? req.query.time_class : null;
    const games = Math.min(Math.max(Number(req.query.games) || 200, 1), 500);

    const rows = listGames.all(linked.chess_username, { time_class: timeClass, games });
    rows.reverse(); // oldest -> newest, chart-ready

    const series = [];
    const phases = { opening: emptyPhase(), middlegame: emptyPhase(), endgame: emptyPhase() };
    const buckets = CLOCK_BUCKETS.map((b) => ({ ...b, max: undefined, moves: 0, mistake: 0, blunder: 0 }));
    let analyzedCount = 0;

    for (const g of rows) {
      const entry = {
        id: g.id,
        endTime: g.end_time,
        timeClass: g.time_class,
        rating: g.user_color === 'white' ? g.white_rating : g.black_rating,
        rated: !!g.rated,
        color: g.user_color,
        result: g.user_result,
        acc: null,
        inaccuracy: null,
        mistake: null,
        blunder: null,
      };

      let result = null;
      if (g.result_json) { // also while a newer analyzer redoes it
        try {
          result = JSON.parse(g.result_json);
        } catch {
          result = null; // a corrupt row must not take insights down
        }
      }

      if (result?.moves?.length) {
        analyzedCount += 1;
        const userColor = g.user_color === 'white' ? 'w' : 'b';
        const counts = userColor === 'w' ? result.counts?.white : result.counts?.black;
        entry.acc = userColor === 'w' ? result.accuracy?.white : result.accuracy?.black;
        entry.inaccuracy = counts?.inaccuracy ?? 0;
        entry.mistake = (counts?.mistake ?? 0) + (counts?.miss ?? 0);
        entry.blunder = counts?.blunder ?? 0;

        // Per-move walk: phases + time spent + clock buckets (user's moves only).
        const { base, inc } = parseTimeControl(g.time_control);
        const lastClock = { w: base, b: base };
        for (let j = 0; j < result.moves.length; j++) {
          const m = result.moves[j];
          const fenBefore = j > 0 ? result.moves[j - 1].fen : result.startFen;

          // Time spent comes off the mover's own clock (increment added back).
          let spent = null;
          if (base !== null && m.clock !== null && m.clock !== undefined) {
            const prev = lastClock[m.color];
            if (prev !== null && prev !== undefined) {
              spent = Math.max(0, prev - m.clock + inc);
            }
            lastClock[m.color] = m.clock;
          }

          if (m.color !== userColor) continue;

          const ph = phases[phaseOf(fenBefore, m.ply)];
          ph.moves += 1;
          const err = errorKey(m.class);
          if (err === 'inaccuracy' || err === 'mistake' || err === 'blunder') ph[err] += 1;
          if (m.class !== 'forced' && m.class !== 'book' && m.accuracy !== null && m.accuracy !== undefined) {
            ph.accSum += m.accuracy;
            ph.accMoves += 1;
          }
          if (spent !== null) {
            ph.spentSum += spent;
            ph.spentMoves += 1;
          }

          if (base !== null && m.clock !== null && m.clock !== undefined) {
            const b = buckets.find((bk, i) => m.clock < CLOCK_BUCKETS[i].max);
            if (b) {
              b.moves += 1;
              if (errorKey(m.class) === 'mistake') b.mistake += 1;
              if (m.class === 'blunder') b.blunder += 1;
            }
          }
        }
      }

      series.push(entry);
    }

    res.json({
      username: linked.chess_username,
      games: series,
      analyzedCount,
      phases: Object.fromEntries(
        Object.entries(phases).map(([k, p]) => [
          k,
          {
            moves: p.moves,
            acc: p.accMoves > 0 ? Math.round((p.accSum / p.accMoves) * 10) / 10 : null,
            inaccuracy: p.inaccuracy,
            mistake: p.mistake,
            blunder: p.blunder,
            avgSpent: p.spentMoves > 0 ? Math.round((p.spentSum / p.spentMoves) * 10) / 10 : null,
          },
        ])
      ),
      clockBuckets: buckets.map(({ id, label, moves, mistake, blunder }) => ({ id, label, moves, mistake, blunder })),
    });
  });

  return router;
};
