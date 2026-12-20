// Cache + in-flight sharing for the interactive engine (engineLive).
//
// The explorer's engine strip asks about a position on every click, and walking
// an opening tree revisits the same positions constantly — back, forward, switch
// book, reopen the panel. Without this, each click would queue another ~1.5 s
// search behind the live engine's serial chain and the strip would feel dead.
//
// Two savings, both of them exact (never an approximation of the answer):
//
//   cache     A finished search also answers later, *weaker* requests for the
//             same FEN: an entry computed with MultiPV 5 / 1500 ms satisfies a
//             request for 3 lines / 1200 ms — the extra lines are sliced off.
//             So the explorer (5 lines) warms the analysis board (3) for free.
//   inflight  Identical requests arriving while a search runs share it, so a
//             fast clicker can never fan out into a queue of searches.
//
// Entries do not expire: Stockfish at a fixed movetime is stable for a given
// position, and a position's best moves don't change with the wall clock. Only
// the LRU cap evicts.

const DEFAULT_MAX = 500; // ~a long browsing session of positions

function createEvalCache({ max = DEFAULT_MAX } = {}) {
  const cache = new Map(); // fen -> { multipv, movetimeMs, payload }
  const inflight = new Map(); // fen -> { multipv, movetimeMs, promise }

  let hits = 0;
  let misses = 0;
  let shared = 0;

  // An entry answers a request when it looked at least as hard in both axes.
  const covers = (entry, multipv, movetimeMs) =>
    entry.multipv >= multipv && entry.movetimeMs >= movetimeMs;

  // Hand back only what was asked for, so a 5-line entry doesn't leak two extra
  // lines into a caller that asked for 3.
  const trim = (payload, multipv) => ({ ...payload, lines: payload.lines.slice(0, multipv) });

  // Get the engine payload for `fen`, computing it with `compute()` on a miss.
  // `compute` must resolve to { end, engine, lines } with lines already shaped
  // for the client — that shaping is part of what we're caching.
  function search(fen, { multipv, movetimeMs }, compute) {
    const hit = cache.get(fen);
    if (hit && covers(hit, multipv, movetimeMs)) {
      // Touch: re-inserting moves the key to the end, which is what makes the
      // eviction below least-recently-*used* rather than oldest-first.
      cache.delete(fen);
      cache.set(fen, hit);
      hits += 1;
      return Promise.resolve(trim(hit.payload, multipv));
    }

    const pending = inflight.get(fen);
    if (pending && covers(pending, multipv, movetimeMs)) {
      shared += 1;
      return pending.promise.then((payload) => trim(payload, multipv));
    }

    misses += 1;
    const promise = compute()
      .then((payload) => {
        cache.set(fen, { multipv, movetimeMs, payload });
        if (cache.size > max) cache.delete(cache.keys().next().value);
        return payload;
      })
      .finally(() => {
        // Only clear our own entry: a stronger search started meanwhile owns
        // the slot now, and dropping it would leave that one unshareable.
        if (inflight.get(fen)?.promise === promise) inflight.delete(fen);
      });

    inflight.set(fen, { multipv, movetimeMs, promise });
    return promise.then((payload) => trim(payload, multipv));
  }

  return {
    search,
    stats: () => ({ size: cache.size, hits, misses, shared }),
  };
}

module.exports = { createEvalCache };
