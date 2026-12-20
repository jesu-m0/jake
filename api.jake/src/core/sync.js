// Pull a player's recent games from chess.com into SQLite. Fetches the current
// month plus the previous one (covers the month boundary and gives a first-time
// link a decent backlog), upserts by uuid, and reports what's new so the caller
// can auto-queue analysis.

function monthsToFetch(now = new Date()) {
  const cur = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, current: true };
  const prevDate = new Date(Date.UTC(cur.year, cur.month - 2, 1));
  const prev = { year: prevDate.getUTCFullYear(), month: prevDate.getUTCMonth() + 1, current: false };
  return [prev, cur];
}

// "https://www.chess.com/openings/Sicilian-Defense-Open-2...3.d4" -> "Sicilian Defense Open".
function openingFromEcoUrl(ecoUrl) {
  if (!ecoUrl) return null;
  try {
    const seg = new URL(ecoUrl).pathname.split('/').filter(Boolean).pop() || '';
    const cut = seg.search(/-\d/); // move-list suffix starts at the first "-<digit>"
    const name = (cut >= 0 ? seg.slice(0, cut) : seg).replace(/-/g, ' ').trim();
    // chess.com files games it can't place under ".../openings/Undefined".
    return name && name !== 'Undefined' ? name : null;
  } catch {
    return null;
  }
}

function pgnHeader(pgn, tag) {
  const m = pgn && pgn.match(new RegExp(`^\\[${tag} "(.*)"\\]`, 'm'));
  return m ? m[1] : null;
}

const DRAW_CODES = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

function createSync({ db, chesscom, syncMinIntervalMs }) {
  const lastSyncAt = new Map(); // username -> ms epoch

  const insert = db.prepare(`
    INSERT INTO games (
      id, username, url, pgn, rules, time_class, time_control, rated, end_time,
      white_username, white_rating, black_username, black_rating,
      user_color, user_result, end_reason, opening, eco_url, created_at
    ) VALUES (
      @id, @username, @url, @pgn, @rules, @time_class, @time_control, @rated, @end_time,
      @white_username, @white_rating, @black_username, @black_rating,
      @user_color, @user_result, @end_reason, @opening, @eco_url, unixepoch()
    )
    ON CONFLICT (id) DO NOTHING
  `);

  function toRow(g, username) {
    if (!g.uuid || !g.pgn) return null;
    const whiteIsUser = (g.white?.username || '').toLowerCase() === username;
    const mine = whiteIsUser ? g.white : g.black;
    const theirs = whiteIsUser ? g.black : g.white;
    const userResult = mine?.result === 'win' ? 'win' : DRAW_CODES.has(mine?.result) ? 'draw' : 'loss';
    // The interesting "how it ended" code is the non-'win' side's (or the draw code).
    const endReason = mine?.result === 'win' ? theirs?.result : mine?.result;
    const ecoUrl = g.eco || pgnHeader(g.pgn, 'ECOUrl');
    return {
      id: g.uuid,
      username,
      url: g.url || null,
      pgn: g.pgn,
      rules: g.rules || 'chess',
      time_class: g.time_class || null,
      time_control: g.time_control || null,
      rated: g.rated ? 1 : 0,
      end_time: g.end_time || null,
      white_username: g.white?.username || null,
      white_rating: g.white?.rating || null,
      black_username: g.black?.username || null,
      black_rating: g.black?.rating || null,
      user_color: whiteIsUser ? 'white' : 'black',
      user_result: userResult,
      end_reason: endReason || null,
      opening: openingFromEcoUrl(ecoUrl),
      eco_url: ecoUrl || null,
    };
  }

  // Sync `username` (lowercase). Returns { throttled, retryInMs, added, newIds,
  // latest }. `latest` = end_time of the newest game chess.com publishes right
  // now: it tells "chess.com hasn't published it yet" apart from "we missed it".
  // `retryInMs` (when throttled) lets the button wait and really sync instead of
  // answering nothing.
  async function syncUser(username) {
    const last = lastSyncAt.get(username) || 0;
    const wait = syncMinIntervalMs - (Date.now() - last);
    if (wait > 0) return { throttled: true, retryInMs: wait, added: 0, newIds: [], latest: null };
    lastSyncAt.set(username, Date.now());

    const newIds = [];
    let latest = null;
    for (const m of monthsToFetch()) {
      let data;
      try {
        data = await chesscom.monthlyGames(username, m.year, m.month, { current: m.current });
      } catch (err) {
        if (err.status === 404) continue; // no games that month
        throw err;
      }
      for (const g of data.games || []) {
        if (g.end_time && (latest == null || g.end_time > latest)) latest = g.end_time;
        const row = toRow(g, username);
        if (row && insert.run(row).changes > 0) newIds.push({ id: row.id, end_time: row.end_time, rules: row.rules });
      }
    }
    // Newest first, so auto-analysis starts with the game just played.
    newIds.sort((a, b) => (b.end_time || 0) - (a.end_time || 0));
    return { throttled: false, retryInMs: 0, added: newIds.length, newIds, latest };
  }

  return { syncUser };
}

module.exports = { createSync, openingFromEcoUrl };
