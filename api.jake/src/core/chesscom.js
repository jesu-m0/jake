// Thin client for the chess.com PUBLIC data API (api.chess.com/pub). No key —
// it only needs a username and a polite User-Agent. Read-only and rate-friendly:
// every endpoint goes through a small in-memory TTL cache, and monthly archives
// of past months (immutable) are cached long.
//
// Docs: https://www.chess.com/news/view/published-data-api

const BASE = 'https://api.chess.com/pub';

function createChesscom({ userAgent }) {
  const cache = new Map(); // url -> { at, ttlMs, data }

  async function get(url, ttlMs) {
    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < hit.ttlMs) return hit.data;

    // Bounded: an import waits on this (core/clocks.js), and a hung request
    // would hang it with no answer.
    const res = await fetch(url, {
      headers: { 'User-Agent': userAgent, Accept: 'application/json' },
      signal: AbortSignal.timeout(10 * 1000),
    });
    if (res.status === 404) {
      const err = new Error('not found');
      err.status = 404;
      throw err;
    }
    if (!res.ok) {
      // On upstream hiccups (429/5xx), serve the stale copy if we have one.
      if (hit) return hit.data;
      const err = new Error(`chess.com respondió ${res.status}`);
      err.status = 502;
      throw err;
    }
    const data = await res.json();
    cache.set(url, { at: Date.now(), ttlMs, data });
    return data;
  }

  // Player profile: avatar, name, url, country… 404 if the username doesn't exist.
  const player = (username) => get(`${BASE}/player/${encodeURIComponent(username)}`, 60 * 60 * 1000);

  // Ratings per time class ({ chess_blitz: { last: { rating } }, ... }).
  const stats = (username) => get(`${BASE}/player/${encodeURIComponent(username)}/stats`, 5 * 60 * 1000);

  // Monthly game archive. The current month keeps changing (short TTL — the
  // per-username sync throttle in routes/games.js is the real limiter); past
  // months are immutable (long TTL).
  function monthlyGames(username, year, month, { current }) {
    const mm = String(month).padStart(2, '0');
    const url = `${BASE}/player/${encodeURIComponent(username)}/games/${year}/${mm}`;
    return get(url, current ? 15 * 1000 : 12 * 60 * 60 * 1000);
  }

  return { player, stats, monthlyGames };
}

module.exports = { createChesscom };
