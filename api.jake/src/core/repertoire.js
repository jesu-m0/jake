// Opening repertoire, built from the user's OWN games (no external book):
// a tree of the first plies of every stored standard game, split by the color
// the user played — 1.e4 as White and facing 1.e4 as Black are different
// repertoires. Each edge carries how often the move was played through here
// and how those games ended for the user.
//
// Built lazily per (username, color) and cached in memory; the cache key
// carries the game count + newest id, so a sync with new games rebuilds on the
// next request. Parsing a few hundred PGNs takes ~a second once, then it's free.

const { Chess } = require('chess.js');

const MAX_GAMES = 1000; // newest games considered
const MAX_PLIES = 24; // 12 moves deep — beyond that it's middlegame, not repertoire
const LINE_PLIES = 6; // "line" aggregation depth for the problem-lines list
const SAMPLE_GAMES = 5; // recent example games kept per position

// FEN minus the move counters — same position reached by transposition maps to
// the same node (castling/en-passant rights still distinguish).
const keyOf = (fen) => fen.split(' ').slice(0, 4).join(' ');

function createRepertoire({ db }) {
  const listGames = db.prepare(`
    SELECT id, pgn, user_result, end_time FROM games
    WHERE username = ? AND user_color = ? AND rules = 'chess'
    ORDER BY end_time DESC LIMIT ${MAX_GAMES}
  `);

  const cache = new Map(); // `${username}:${color}` -> { fingerprint, nodes, lines, total }

  function build(username, color) {
    const rows = listGames.all(username, color);
    const fingerprint = `${rows.length}:${rows[0]?.id || ''}`;
    const cacheKey = `${username}:${color}`;
    const hit = cache.get(cacheKey);
    if (hit && hit.fingerprint === fingerprint) return hit;

    const nodes = new Map(); // position key -> { moves: Map(uci -> edge), games: [ids] }
    const lineAgg = new Map(); // sans.join(' ') -> { sans, n, win, draw, loss, fen }

    for (const g of rows) {
      const chess = new Chess();
      try {
        chess.loadPgn(g.pgn);
      } catch {
        continue; // unparseable PGN: the review queue will complain, not us
      }
      const history = chess.history({ verbose: true });
      const sans = [];

      for (let i = 0; i < Math.min(history.length, MAX_PLIES); i++) {
        const mv = history[i];
        const key = keyOf(mv.before);
        let node = nodes.get(key);
        if (!node) {
          node = { moves: new Map(), games: [] };
          nodes.set(key, node);
        }
        if (node.games.length < SAMPLE_GAMES) node.games.push(g.id);

        let edge = node.moves.get(mv.lan);
        if (!edge) {
          edge = { san: mv.san, uci: mv.lan, n: 0, win: 0, draw: 0, loss: 0 };
          node.moves.set(mv.lan, edge);
        }
        edge.n += 1;
        edge[g.user_result] += 1;

        if (i < LINE_PLIES) {
          sans.push(mv.san);
          if (i === Math.min(history.length, LINE_PLIES) - 1) {
            const lk = sans.join(' ');
            let line = lineAgg.get(lk);
            if (!line) {
              line = { sans: [...sans], n: 0, win: 0, draw: 0, loss: 0, fen: mv.after };
              lineAgg.set(lk, line);
            }
            line.n += 1;
            line[g.user_result] += 1;
          }
        }
      }
    }

    const built = { fingerprint, nodes, lines: [...lineAgg.values()], total: rows.length };
    cache.set(cacheKey, built);
    return built;
  }

  // Next moves from `fen` (default: the starting position) with the user's
  // stats, plus a few example games through this position.
  function explore(username, color, fen) {
    const start = fen || new Chess().fen();
    const { nodes, total } = build(username, color);
    const node = nodes.get(keyOf(start));
    const moves = node
      ? [...node.moves.values()].sort((a, b) => b.n - a.n)
      : [];
    return { moves, gameIds: node ? node.games : [], totalGames: total };
  }

  // Most-played opening lines, worst score first — "which of my openings leak
  // points". Score = (wins + draws/2) / games.
  function problemLines(username, color, { minGames = 2, limit = 10 } = {}) {
    const { lines } = build(username, color);
    return lines
      .filter((l) => l.n >= minGames)
      .map((l) => ({ ...l, score: Math.round(((l.win + l.draw / 2) / l.n) * 100) }))
      .sort((a, b) => a.score - b.score || b.n - a.n)
      .slice(0, limit);
  }

  return { explore, problemLines };
}

module.exports = { createRepertoire };
