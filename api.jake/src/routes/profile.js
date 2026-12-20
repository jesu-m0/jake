// The linked chess.com account. One per user (keyed by the session sub,
// stored in SQLite on the data volume): link once, and the app opens on that
// account's games everywhere you sign in.

const express = require('express');

module.exports = function profileRoutes(ctx) {
  const { db, guards, chesscom, sync, queue, config } = ctx;
  const router = express.Router();

  const getProfile = db.prepare('SELECT chess_username, linked_at FROM profiles WHERE sub = ?');
  const putProfile = db.prepare(`
    INSERT INTO profiles (sub, chess_username, linked_at) VALUES (?, ?, unixepoch())
    ON CONFLICT (sub) DO UPDATE SET chess_username = excluded.chess_username, linked_at = unixepoch()
  `);
  const delProfile = db.prepare('DELETE FROM profiles WHERE sub = ?');

  // Trimmed-down player card + ratings; chess.com hiccups must not break the app.
  async function playerCard(username) {
    const [player, stats] = await Promise.allSettled([chesscom.player(username), chesscom.stats(username)]);
    const p = player.status === 'fulfilled' ? player.value : null;
    const s = stats.status === 'fulfilled' ? stats.value : null;
    const cls = (k) =>
      s && s[k]
        ? {
            rating: s[k].last?.rating ?? null,
            best: s[k].best?.rating ?? null,
            record: s[k].record ?? null,
          }
        : null;
    return {
      avatar: p?.avatar || null,
      name: p?.name || null,
      url: p?.url || null,
      country: p?.country ? p.country.split('/').pop() : null,
      ratings: { blitz: cls('chess_blitz'), rapid: cls('chess_rapid'), bullet: cls('chess_bullet'), daily: cls('chess_daily') },
    };
  }

  async function profilePayload(sub) {
    const row = getProfile.get(sub);
    if (!row) return { linked: false };
    return { linked: true, username: row.chess_username, player: await playerCard(row.chess_username) };
  }

  router.get('/profile', guards.requireSession, async (req, res, next) => {
    try {
      res.json(await profilePayload(req.user.sub));
    } catch (err) {
      next(err);
    }
  });

  // Link (or re-link) a chess.com account. Validated against the public API, so
  // typos fail here and not with an eternally empty game list.
  router.put('/profile', guards.requireSession, async (req, res, next) => {
    try {
      const username = String(req.body?.username || '').trim().toLowerCase();
      if (!/^[a-z0-9_-]{3,50}$/.test(username)) {
        return res.status(400).json({ error: 'nombre de usuario no válido' });
      }
      try {
        await chesscom.player(username);
      } catch (err) {
        if (err.status === 404) return res.status(404).json({ error: 'ese usuario no existe en chess.com' });
        throw err;
      }
      putProfile.run(req.user.sub, username);

      // First sync in the background: the dashboard starts filling immediately.
      sync
        .syncUser(username)
        .then(({ newIds }) => {
          if (!config.autoAnalyze) return;
          for (const g of newIds.slice(0, config.autoAnalyzeMax)) {
            if (g.rules === 'chess') queue.enqueue(g.id);
          }
        })
        .catch((err) => console.error('[profile] sync inicial falló:', err.message));

      res.json(await profilePayload(req.user.sub));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/profile', guards.requireSession, (req, res) => {
    delProfile.run(req.user.sub);
    res.json({ linked: false });
  });

  return router;
};
