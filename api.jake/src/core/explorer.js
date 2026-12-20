// Opening database ("Explorar" in the review): what the world plays in this
// position. Backed by the Lichess opening explorer (explorer.lichess.org) —
// read-only, like the chess.com sync. Jake's own repertoire explorer
// (core/repertoire.js) answers "what do *I* play here"; this one answers "what
// does everyone else play here", which needs a book we can't mine from a few
// hundred games.
//
// Two books:
//   masters — OTB games of titled players, the classic theory reference.
//   lichess — rated online games, filtered by speed and rating band, i.e. what
//             actually happens at a club player's level.
//
// AUTH: since the explorer was attacked, Lichess requires an OAuth token on
// these endpoints (a personal API token with NO scopes is enough — make one at
// https://lichess.org/account/oauth/token/create and put it in LICHESS_TOKEN).
// Without it the routes answer 503 and the UI says so; nothing else breaks.
//
// We are a polite guest: answers are cached hard (a position's statistics move
// by parts-per-million a day), identical in-flight requests are shared, and
// upstream calls are serialized with a small gap, so a fast clicker can never
// fan out into a burst.

const DEFAULT_BASE = 'https://explorer.lichess.org';

const SPEEDS = ['ultraBullet', 'bullet', 'blitz', 'rapid', 'classical', 'correspondence'];
const RATINGS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]; // upstream's buckets

const DEFAULT_SPEEDS = ['blitz', 'rapid', 'classical'];
const DEFAULT_RATINGS = [1400, 1600, 1800, 2000, 2200, 2500];

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const CACHE_MAX = 800; // ~a long browsing session; the oldest entry falls off
const MIN_GAP_MS = 250; // between upstream calls
const TIMEOUT_MS = 8000;
const TOP_GAMES = 4;
const MOVES = 12;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fail = (status, message) => Object.assign(new Error(message), { status });

// Keep only values the upstream knows, in its own order; empty -> the default.
const pick = (value, allowed, fallback) => {
  const wanted = new Set(
    String(value || '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
  );
  const kept = allowed.filter((a) => wanted.has(String(a)));
  return kept.length ? kept : fallback;
};

function createExplorer({ base = DEFAULT_BASE, userAgent, token = '', enabled = true } = {}) {
  const cache = new Map(); // url -> { at, data }
  const inflight = new Map(); // url -> Promise
  let gate = Promise.resolve(); // serializes upstream calls

  const available = enabled && !!token;

  // Run `fn` after every previously scheduled call has finished + a small gap.
  function schedule(fn) {
    const run = gate.then(fn, fn);
    gate = run.then(() => sleep(MIN_GAP_MS), () => sleep(MIN_GAP_MS));
    return run;
  }

  async function fetchUpstream(url) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: ac.signal,
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.status === 401 || res.status === 403) {
        throw fail(502, 'Lichess rechazó el token del explorador (revisa LICHESS_TOKEN)');
      }
      if (res.status === 429) {
        throw fail(429, 'la base de datos de aperturas está saturada; prueba en unos segundos');
      }
      if (!res.ok) {
        throw fail(502, `la base de datos de aperturas respondió ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      if (err.status) throw err;
      throw fail(
        502,
        err.name === 'AbortError'
          ? 'la base de datos de aperturas tardó demasiado'
          : 'no se pudo consultar la base de datos de aperturas'
      );
    } finally {
      clearTimeout(timer);
    }
  }

  function shape(db, raw) {
    const white = raw.white || 0;
    const draws = raw.draws || 0;
    const black = raw.black || 0;
    return {
      db,
      opening: raw.opening ? { eco: raw.opening.eco, name: raw.opening.name } : null,
      white,
      draws,
      black,
      total: white + draws + black,
      moves: (raw.moves || []).map((m) => ({
        uci: m.uci,
        san: m.san,
        white: m.white || 0,
        draws: m.draws || 0,
        black: m.black || 0,
        total: (m.white || 0) + (m.draws || 0) + (m.black || 0),
        averageRating: m.averageRating ?? null,
      })),
      topGames: (raw.topGames || []).slice(0, TOP_GAMES).map((g) => ({
        id: g.id,
        year: g.year ?? null,
        winner: g.winner ?? null, // 'white' | 'black' | null (draw)
        white: { name: g.white?.name || '?', rating: g.white?.rating ?? null },
        black: { name: g.black?.name || '?', rating: g.black?.rating ?? null },
      })),
    };
  }

  // Move statistics for `fen` (+ optional `play`: UCI moves from it, which is
  // also how the upstream names the opening). `db` is 'masters' or 'lichess';
  // speeds/ratings are comma-separated client strings, 'lichess' only.
  async function query({ db, fen, play, speeds, ratings }) {
    if (!enabled) throw fail(503, 'el explorador de aperturas está desactivado');
    if (!token) {
      throw fail(
        503,
        'el explorador de aperturas necesita un token de Lichess (LICHESS_TOKEN en api.jake/.env)'
      );
    }

    const book = db === 'lichess' ? 'lichess' : 'masters';
    const params = new URLSearchParams({ fen, moves: String(MOVES), topGames: String(TOP_GAMES) });
    if (play) params.set('play', play);
    if (book === 'lichess') {
      params.set('variant', 'standard');
      params.set('speeds', pick(speeds, SPEEDS, DEFAULT_SPEEDS).join(','));
      params.set('ratings', pick(ratings, RATINGS, DEFAULT_RATINGS).join(','));
      params.set('recentGames', '0');
    }
    const url = `${base}/${book}?${params.toString()}`;

    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;
    const pending = inflight.get(url);
    if (pending) return pending;

    const job = schedule(() => fetchUpstream(url))
      .then((raw) => {
        const data = shape(book, raw);
        cache.set(url, { at: Date.now(), data });
        if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
        return data;
      })
      .catch((err) => {
        if (hit) return hit.data; // a stale answer beats an error message
        throw err;
      })
      .finally(() => inflight.delete(url));

    inflight.set(url, job);
    return job;
  }

  return { query, available };
}

module.exports = { createExplorer, SPEEDS, RATINGS, DEFAULT_SPEEDS, DEFAULT_RATINGS };
