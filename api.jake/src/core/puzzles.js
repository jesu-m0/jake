// Puzzle store: the Lichess library (puzzles.db, ATTACHed read-mostly as `pz`)
// plus what each user did with it (chess.db: rating, attempts, runs, path).
//
// If the library is missing on boot (first deploy, a new volume) it is built
// in the background from the Lichess source — a couple of minutes — and the
// puzzle routes answer 503 «preparando» until it's attached.

const fs = require('fs');
const glicko = require('./glicko');
const { importPuzzles } = require('./puzzleImport');
const { PATH } = require('../data/puzzlePath');

// Lichess tags that describe length or result, not a tactic: kept in the
// library, left out of the per-theme stats and the free-mode filter.
const META_THEMES = new Set([
  'short', 'long', 'veryLong', 'oneMove', 'master', 'masterVsMaster', 'superGM',
  'advantage', 'crushing', 'equality', 'middlegame', 'opening', 'mate',
]);

const now = () => Math.floor(Date.now() / 1000);
const madridDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d);

function createPuzzles({ db, file, log = console.log }) {
  let ready = false;
  let importing = false;
  let count = 0;
  let themeCounts = []; // [{ id, count }] for the free-mode chips
  let themeSet = new Set();
  let q = null; // statements on pz.*, prepared once attached

  function attach() {
    db.prepare('ATTACH DATABASE ? AS pz').run(file);
    count = db.prepare('SELECT count(*) AS n FROM pz.puzzles').get().n;
    const counts = new Map();
    for (const { themes } of db.prepare('SELECT themes FROM pz.puzzles').iterate()) {
      for (const t of themes.split(' ')) if (t && !META_THEMES.has(t)) counts.set(t, (counts.get(t) || 0) + 1);
    }
    themeCounts = [...counts].map(([id, n]) => ({ id, count: n })).sort((a, b) => b.count - a.count);
    themeSet = new Set(counts.keys());
    q = {
      byId: db.prepare('SELECT * FROM pz.puzzles WHERE id = ?'),
    };
    ready = true;
    log(`[puzzles] ${count} puzles listos`);
  }

  function start() {
    if (fs.existsSync(file)) {
      try {
        attach();
        return;
      } catch (e) {
        log(`[puzzles] la biblioteca no abre (${e.message}): se rehace`);
        try { db.exec('DETACH DATABASE pz'); } catch { /* not attached */ }
        fs.rmSync(file, { force: true });
      }
    }
    importing = true;
    importPuzzles({ file, log })
      .then(() => attach())
      .catch((e) => log(`[puzzles] importación fallida: ${e.message}`))
      .finally(() => { importing = false; });
  }

  // ── rating ────────────────────────────────────────────────────────────────

  const getRating = db.prepare('SELECT rating, rd, vol, peak FROM puzzle_ratings WHERE sub = ?');
  const putRating = db.prepare(`
    INSERT INTO puzzle_ratings (sub, rating, rd, vol, peak, updated_at) VALUES (@sub, @rating, @rd, @vol, @peak, @at)
    ON CONFLICT (sub) DO UPDATE SET rating = @rating, rd = @rd, vol = @vol, peak = @peak, updated_at = @at
  `);

  function rating(sub) {
    const r = getRating.get(sub);
    return r || { ...glicko.START, peak: glicko.START.rating, fresh: true };
  }
  function ratingView(sub) {
    const r = rating(sub);
    return {
      value: Math.round(r.rating),
      rd: Math.round(r.rd),
      provisional: r.rd > glicko.PROVISIONAL_RD,
      peak: Math.round(r.peak),
      fresh: !!r.fresh,
    };
  }

  // ── picking ───────────────────────────────────────────────────────────────

  function themeClause(themes) {
    if (!themes || themes.length === 0) return { sql: '1', params: [] };
    return {
      sql: `(${themes.map(() => "(' ' || p.themes || ' ') LIKE ?").join(' OR ')})`,
      params: themes.map((t) => `% ${t} %`),
    };
  }

  // `n` puzzles around `target`, never one the user already tried while there
  // are fresh ones: the window widens step by step, and only when the band is
  // exhausted do repeats fill the gap. Underpromotions are left out: the board
  // promotes to a queen on its own, so those would be unsolvable.
  function pick(sub, { target, themes, n, minPopularity = 80, exclude = [] }) {
    const th = themeClause(themes);
    const out = [];
    const taken = new Set(exclude);
    for (const fresh of [true, false]) {
      for (const w of [60, 120, 250, 500, 900]) {
        if (out.length >= n) break;
        const rows = db.prepare(`
          SELECT p.* FROM pz.puzzles p
          WHERE p.rating BETWEEN ? AND ? AND p.popularity >= ? AND ${th.sql}
            AND (' ' || p.themes || ' ') NOT LIKE '% underPromotion %'
            ${fresh ? 'AND NOT EXISTS (SELECT 1 FROM puzzle_attempts a WHERE a.sub = ? AND a.puzzle_id = p.id)' : ''}
          ORDER BY random() LIMIT ?
        `).all(target - w, target + w, minPopularity, ...th.params, ...(fresh ? [sub] : []), n * 3);
        for (const r of rows) {
          if (out.length >= n) break;
          if (taken.has(r.id)) continue;
          taken.add(r.id);
          out.push(r);
        }
      }
      if (out.length >= n) break;
    }
    return out;
  }

  const view = (p) => p && ({
    id: p.id,
    fen: p.fen,
    moves: p.moves.split(' '),
    rating: p.rating,
    themes: p.themes.split(' ').filter(Boolean),
    gameUrl: p.game_url || null,
    opening: p.opening ? p.opening.split(' ')[0].replace(/_/g, ' ') : null,
  });

  // ── path ──────────────────────────────────────────────────────────────────

  const getPath = db.prepare('SELECT node, stars, passed, plays FROM puzzle_path WHERE sub = ?');
  const upsertPath = db.prepare(`
    INSERT INTO puzzle_path (sub, node, stars, passed, plays, updated_at) VALUES (@sub, @node, @stars, @passed, 1, @at)
    ON CONFLICT (sub, node) DO UPDATE SET
      stars = max(stars, @stars), passed = max(passed, @passed), plays = plays + 1, updated_at = @at
  `);

  // The map: every world with its nodes and what's open. A world is open once
  // the previous boss fell; inside it the levels open one after another and the
  // boss is open from the start (skip ahead if you already know the theme).
  function pathView(sub) {
    const done = new Map(getPath.all(sub).map((r) => [r.node, r]));
    let current = null;
    let totalStars = 0;
    let maxStars = 0;
    let open = true; // world n is open
    const worlds = PATH.worlds.map((w) => {
      const worldOpen = open;
      let prevPassed = true;
      let stars = 0;
      const nodes = w.nodes.map((id) => {
        const def = PATH.byId.get(id);
        const r = done.get(id);
        const unlocked = worldOpen && (def.kind === 'boss' || prevPassed);
        if (def.kind === 'level') prevPassed = !!r?.passed;
        stars += r?.stars || 0;
        return {
          id, kind: def.kind, index: def.index, themes: def.themes, rating: def.rating, size: def.size,
          lives: def.lives || null, stars: r?.stars || 0, passed: !!r?.passed, plays: r?.plays || 0, unlocked,
        };
      });
      const boss = nodes[nodes.length - 1];
      if (worldOpen) {
        // the first level still to pass, else the boss; a passed boss moves on
        const next = nodes.find((x) => x.kind === 'level' && x.unlocked && !x.passed);
        if (!boss.passed) current = (next || boss).id;
      }
      open = worldOpen && boss.passed;
      totalStars += stars;
      maxStars += nodes.length * 3;
      return {
        n: w.n, slug: w.slug, name: w.name, focus: w.focus, color: w.color, intro: w.intro, band: w.band, themes: w.themes,
        open: worldOpen, done: boss.passed, stars, maxStars: nodes.length * 3,
        passedLevels: nodes.filter((x) => x.kind === 'level' && x.passed).length,
        nodes,
      };
    });
    if (!current) {
      // Everything open is passed: the last node of the last open world.
      const lastOpen = [...worlds].reverse().find((w) => w.open);
      current = lastOpen.nodes[lastOpen.nodes.length - 1].id;
    }
    return { worlds, current, totalStars, maxStars };
  }

  function nodeState(sub, nodeId) {
    const v = pathView(sub);
    for (const w of v.worlds) {
      const n = w.nodes.find((x) => x.id === nodeId);
      if (n) return { world: w, node: n, path: v };
    }
    return null;
  }

  // ── runs ──────────────────────────────────────────────────────────────────

  const insertRun = db.prepare(`
    INSERT INTO puzzle_runs (sub, mode, node, puzzle_ids, rating_before, started_at)
    VALUES (?, 'path', ?, ?, ?, ?)
  `);
  const getRun = db.prepare('SELECT * FROM puzzle_runs WHERE id = ? AND sub = ?');
  const runAttempts = db.prepare('SELECT * FROM puzzle_attempts WHERE run_id = ? ORDER BY id');
  const finishRun = db.prepare(`
    UPDATE puzzle_runs SET finished_at = @at, solved = @solved, clean = @clean, mistakes = @mistakes,
      stars = @stars, passed = @passed WHERE id = @id
  `);

  function startRun(sub, nodeId) {
    const st = nodeState(sub, nodeId);
    if (!st) return { error: 'nivel desconocido', status: 404 };
    if (!st.node.unlocked) return { error: 'este nivel todavía está cerrado', status: 403 };
    const def = PATH.byId.get(nodeId);
    const rows = pick(sub, { target: def.rating, themes: def.themes, n: def.size })
      .sort((a, b) => a.rating - b.rating); // the run ramps up
    if (rows.length === 0) return { error: 'no quedan puzles para este nivel', status: 409 };
    const info = insertRun.run(sub, nodeId, JSON.stringify(rows.map((r) => r.id)), rating(sub).rating, now());
    return {
      run: {
        id: Number(info.lastInsertRowid), node: nodeId, kind: def.kind, index: def.index, themes: def.themes,
        rating: def.rating, lives: def.lives || null, size: rows.length, stars: st.node.stars, passed: st.node.passed,
      },
      world: { n: st.world.n, name: st.world.name, focus: st.world.focus, color: st.world.color, intro: st.world.intro, slug: st.world.slug },
      firstTime: st.node.plays === 0,
      puzzles: rows.map(view),
    };
  }

  // Stars: a level is passed with 3 of 5 solved (after a slip is fine); the
  // stars count the clean ones — all 5 = ★★★, 4 = ★★. A boss is passed with
  // every puzzle solved and lives to spare; its stars are the lives left.
  function finish(sub, runId) {
    const run = getRun.get(runId, sub);
    if (!run) return { error: 'partida de puzles desconocida', status: 404 };
    const def = PATH.byId.get(run.node);
    const before = pathView(sub);
    const atts = runAttempts.all(run.id);
    const size = JSON.parse(run.puzzle_ids).length;
    const solved = atts.filter((a) => a.solved).length;
    const clean = atts.filter((a) => a.clean).length;
    const mistakes = atts.reduce((s, a) => s + a.mistakes + a.hints, 0);
    let passed;
    let stars;
    if (def.kind === 'boss') {
      const lost = Math.min(def.lives, mistakes + atts.filter((a) => !a.solved).length);
      passed = solved === size && lost < def.lives;
      stars = passed ? Math.max(1, def.lives - lost) : 0;
    } else {
      passed = atts.length >= size && solved >= Math.ceil(size * 0.6);
      stars = !passed ? 0 : clean === size ? 3 : clean >= size - 1 ? 2 : 1;
    }
    if (!run.finished_at) {
      finishRun.run({ id: run.id, at: now(), solved, clean, mistakes, stars, passed: passed ? 1 : 0 });
      upsertPath.run({ sub, node: run.node, stars, passed: passed ? 1 : 0, at: now() });
    }
    const after = pathView(sub);
    const wasOpen = new Set(before.worlds.flatMap((w) => w.nodes.filter((x) => x.unlocked).map((x) => x.id)));
    const unlocked = after.worlds.flatMap((w) => w.nodes.filter((x) => x.unlocked && !wasOpen.has(x.id)).map((x) => x.id));
    const r = ratingView(sub);
    return {
      node: run.node, kind: def.kind, size, solved, clean, mistakes, stars, passed,
      ratingBefore: run.rating_before != null ? Math.round(run.rating_before) : null,
      ratingAfter: r.value,
      unlocked,
      worldDone: def.kind === 'boss' && passed,
      next: after.current,
      path: after,
    };
  }

  // ── attempts ──────────────────────────────────────────────────────────────

  const triedBefore = db.prepare('SELECT 1 FROM puzzle_attempts WHERE sub = ? AND puzzle_id = ? LIMIT 1');
  const sameRun = db.prepare('SELECT * FROM puzzle_attempts WHERE run_id = ? AND puzzle_id = ?');
  const insertAttempt = db.prepare(`
    INSERT INTO puzzle_attempts (sub, puzzle_id, run_id, mode, node, solved, clean, mistakes, hints, ms, rated,
      rating_before, rating_after, puzzle_rating, themes, created_at)
    VALUES (@sub, @puzzle_id, @run_id, @mode, @node, @solved, @clean, @mistakes, @hints, @ms, @rated,
      @rating_before, @rating_after, @puzzle_rating, @themes, @at)
  `);

  const MODES = new Set(['path', 'free', 'daily', 'replay']);

  const record = db.transaction((sub, body) => {
    const p = q.byId.get(String(body.puzzleId || ''));
    if (!p) return { error: 'puzle desconocido', status: 404 };
    const mode = MODES.has(body.mode) ? body.mode : 'free';
    let run = null;
    if (body.runId != null) {
      run = getRun.get(Number(body.runId), sub);
      if (!run || run.finished_at) return { error: 'esa partida de puzles ya terminó', status: 409 };
      if (!JSON.parse(run.puzzle_ids).includes(p.id)) return { error: 'ese puzle no es de esta partida', status: 400 };
      const dup = sameRun.get(run.id, p.id);
      if (dup) return { rated: !!dup.rated, before: dup.rating_before, after: dup.rating_after, rating: ratingView(sub) };
    }
    const mistakes = Math.max(0, Math.min(50, Number(body.mistakes) || 0));
    const hints = Math.max(0, Math.min(5, Number(body.hints) || 0));
    const solved = !!body.solved && !body.revealed;
    const clean = solved && mistakes === 0 && hints === 0;
    const rated = mode !== 'replay' && !triedBefore.get(sub, p.id);

    const cur = rating(sub);
    let after = null;
    if (rated) {
      const u = glicko.update(cur, p.rating, p.rd, clean ? 1 : 0);
      after = u.rating;
      putRating.run({ sub, rating: u.rating, rd: u.rd, vol: u.vol, peak: Math.max(cur.peak, u.rating), at: now() });
    }
    insertAttempt.run({
      sub, puzzle_id: p.id, run_id: run?.id ?? null, mode, node: run?.node ?? null,
      solved: solved ? 1 : 0, clean: clean ? 1 : 0, mistakes, hints,
      ms: Math.max(0, Math.min(3600e3, Number(body.ms) || 0)) || null,
      rated: rated ? 1 : 0, rating_before: cur.rating, rating_after: after ?? cur.rating,
      puzzle_rating: p.rating, themes: p.themes, at: now(),
    });
    return {
      rated,
      before: Math.round(cur.rating),
      after: Math.round(after ?? cur.rating),
      delta: rated ? Math.round(after) - Math.round(cur.rating) : 0,
      rating: ratingView(sub),
    };
  });

  // ── free mode & daily ─────────────────────────────────────────────────────

  function next(sub, { theme = null, exclude = [] } = {}) {
    const themes = theme && themeSet.has(theme) ? [theme] : [];
    const r = rating(sub).rating;
    return view(pick(sub, { target: Math.round(r), themes, n: 1, exclude })[0] || null);
  }

  const getDaily = db.prepare('SELECT puzzle_id FROM puzzle_daily WHERE sub = ? AND day = ?');
  const putDaily = db.prepare('INSERT OR IGNORE INTO puzzle_daily (sub, day, puzzle_id) VALUES (?, ?, ?)');
  const dailyAttempt = db.prepare(`SELECT solved, clean FROM puzzle_attempts
    WHERE sub = ? AND puzzle_id = ? AND mode = 'daily' ORDER BY id LIMIT 1`);
  const dailyDays = db.prepare(`
    SELECT d.day FROM puzzle_daily d
    WHERE d.sub = ? AND EXISTS (SELECT 1 FROM puzzle_attempts a
      WHERE a.sub = d.sub AND a.puzzle_id = d.puzzle_id AND a.mode = 'daily' AND a.solved = 1)
    ORDER BY d.day DESC LIMIT 400
  `);

  // Consecutive days with the daily solved, ending today (or yesterday while
  // today's is still open — the streak isn't lost until the day is over).
  function dailyStreak(sub) {
    const days = new Set(dailyDays.all(sub).map((r) => r.day));
    let d = new Date();
    if (!days.has(madridDay(d))) d = new Date(d.getTime() - 864e5);
    let n = 0;
    while (days.has(madridDay(d))) {
      n++;
      d = new Date(d.getTime() - 864e5);
    }
    return n;
  }

  function daily(sub) {
    const day = madridDay();
    let row = getDaily.get(sub, day);
    if (!row) {
      // A well-liked one around the user's level, fixed for the whole day.
      const target = Math.round(rating(sub).rating) + 50;
      const p = pick(sub, { target, themes: [], n: 1, minPopularity: 92 })[0] || pick(sub, { target, themes: [], n: 1 })[0];
      if (!p) return null;
      putDaily.run(sub, day, p.id);
      row = getDaily.get(sub, day);
    }
    const p = q.byId.get(row.puzzle_id);
    const a = dailyAttempt.get(sub, row.puzzle_id);
    return { day, puzzle: view(p), done: !!a, solved: !!a?.solved, clean: !!a?.clean, streak: dailyStreak(sub) };
  }

  // ── stats ─────────────────────────────────────────────────────────────────

  function stats(sub) {
    const rated = db.prepare(`SELECT created_at AS t, rating_before AS b, rating_after AS r FROM puzzle_attempts
      WHERE sub = ? AND rated = 1 ORDER BY id DESC LIMIT 600`).all(sub).reverse();
    // The curve starts where the first of these puzzles found you.
    const history = rated.length ? [{ t: rated[0].t, r: Math.round(rated[0].b) }, ...rated.map((x) => ({ t: x.t, r: Math.round(x.r) }))] : [];
    const totals = db.prepare(`SELECT count(*) AS attempts, coalesce(sum(solved),0) AS solved, coalesce(sum(clean),0) AS clean,
      coalesce(sum(rated),0) AS rated, avg(CASE WHEN clean = 1 THEN ms END) AS avgMs FROM puzzle_attempts
      WHERE sub = ? AND mode != 'replay'`).get(sub);

    // Best and current run of clean solves (in order).
    let best = 0;
    let curStreak = 0;
    for (const a of db.prepare('SELECT clean FROM puzzle_attempts WHERE sub = ? AND mode != ? ORDER BY id').iterate(sub, 'replay')) {
      curStreak = a.clean ? curStreak + 1 : 0;
      best = Math.max(best, curStreak);
    }

    const byTheme = new Map();
    for (const a of db.prepare('SELECT themes, clean FROM puzzle_attempts WHERE sub = ? AND mode != ?').iterate(sub, 'replay')) {
      for (const t of (a.themes || '').split(' ')) {
        if (!t || META_THEMES.has(t)) continue;
        const s = byTheme.get(t) || { id: t, n: 0, clean: 0 };
        s.n++;
        s.clean += a.clean;
        byTheme.set(t, s);
      }
    }
    const themes = [...byTheme.values()].sort((a, b) => b.n - a.n);

    const recent = db.prepare(`
      SELECT a.id, a.puzzle_id AS puzzleId, a.mode, a.node, a.solved, a.clean, a.mistakes, a.hints, a.ms, a.rated,
             a.rating_before AS before, a.rating_after AS after, a.puzzle_rating AS puzzleRating, a.themes,
             a.created_at AS at, p.fen, p.moves
      FROM puzzle_attempts a LEFT JOIN pz.puzzles p ON p.id = a.puzzle_id
      WHERE a.sub = ? ORDER BY a.id DESC LIMIT 60
    `).all(sub).map((a) => ({
      ...a,
      solved: !!a.solved, clean: !!a.clean, rated: !!a.rated,
      delta: a.rated ? Math.round(a.after) - Math.round(a.before) : 0,
      after: Math.round(a.after),
      themes: (a.themes || '').split(' ').filter((t) => t && !META_THEMES.has(t)),
      moves: a.moves ? a.moves.split(' ') : null,
    }));

    const runs = db.prepare(`SELECT id, node, stars, passed, solved, clean, mistakes, finished_at AS at,
      json_array_length(puzzle_ids) AS size FROM puzzle_runs
      WHERE sub = ? AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 30`).all(sub)
      .map((r) => ({ ...r, passed: !!r.passed }));

    // Activity per Madrid day, last 26 weeks — the calendar.
    const since = now() - 182 * 86400;
    const perDay = new Map();
    for (const a of db.prepare('SELECT created_at, clean FROM puzzle_attempts WHERE sub = ? AND created_at >= ?').iterate(sub, since)) {
      const d = madridDay(new Date(a.created_at * 1000));
      const s = perDay.get(d) || { day: d, n: 0, clean: 0 };
      s.n++;
      s.clean += a.clean;
      perDay.set(d, s);
    }

    return {
      rating: ratingView(sub),
      history,
      totals: { ...totals, avgMs: totals.avgMs ? Math.round(totals.avgMs) : null, bestStreak: best, streak: curStreak },
      themes,
      recent,
      runs,
      days: [...perDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)),
      today: madridDay(),
      dailyStreak: dailyStreak(sub),
    };
  }

  function home(sub) {
    const today = madridDay();
    const t = db.prepare(`SELECT count(*) AS n, coalesce(sum(clean),0) AS clean FROM puzzle_attempts
      WHERE sub = ? AND created_at >= ?`).get(sub, now() - 86400);
    const d = daily(sub);
    return {
      count,
      rating: ratingView(sub),
      path: pathView(sub),
      daily: d ? { done: d.done, solved: d.solved, streak: d.streak, rating: d.puzzle.rating } : null,
      last24h: t,
      today,
    };
  }

  return {
    start,
    get ready() { return ready; },
    get importing() { return importing; },
    get themes() { return themeCounts; },
    home, startRun, finish, record, next, daily, stats,
    byId: (id) => view(q.byId.get(id)),
  };
}

module.exports = { createPuzzles };
