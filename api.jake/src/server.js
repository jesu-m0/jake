// Jake API — a single Express app. Every route except /health needs a known
// user, and who that is depends on AUTH_MODE (middleware/session.js): one local
// user, a header from an authenticating proxy, or a hub's SSO cookie.
//
// What it does: syncs the linked account's games from the chess.com public API
// (username only — no key, no chess.com Pro) and reviews them locally with
// Stockfish (accuracy, blunders, best moves), one game at a time.

const express = require('express');
const config = require('./config');
const { openDb } = require('./db');
const { createChesscom } = require('./core/chesscom');
const { createEngine } = require('./core/engine');
const { createEvalCache } = require('./core/evalCache');
const { createExplorer } = require('./core/explorer');
const { createPuzzles } = require('./core/puzzles');
const { createQueue } = require('./core/queue');
const { createRepertoire } = require('./core/repertoire');
const { createScheduler } = require('./core/scheduler');
const { createClocks } = require('./core/clocks');
const { createSync } = require('./core/sync');
const corsMiddleware = require('./middleware/cors');
const { createGuards, authInfo } = require('./middleware/session');
const { canNote } = require('./routes/notes');

const guards = createGuards({ config });
const db = openDb(config.dbFile); // SQLite: profiles, games, analyses
const chesscom = createChesscom({ userAgent: config.chesscomUserAgent });
const engine = createEngine({
  stockfishPath: config.stockfishPath,
  threads: config.engineThreads,
  hashMb: config.engineHashMb,
});
// Second Stockfish process for the interactive endpoints (analysis board /
// play-vs-engine), so a live request never queues behind the review backlog.
const engineLive = createEngine({
  stockfishPath: config.stockfishPath,
  threads: config.engineThreads,
  hashMb: config.engineHashMb,
});
// Positions the explorer/analysis board already asked about, so revisiting one
// (walking a tree back and forth) is instant instead of another serial search.
const evalCache = createEvalCache();
const queue = createQueue({ db, engine, config });
const sync = createSync({ db, chesscom, syncMinIntervalMs: config.syncMinIntervalMs });
const clocks = createClocks({ db, chesscom, queue });
const scheduler = createScheduler({ db, sync, queue, clocks, config });
const repertoire = createRepertoire({ db });
const explorer = createExplorer({
  base: config.explorerBase,
  userAgent: config.chesscomUserAgent,
  token: config.lichessToken,
  enabled: config.explorerEnabled,
});

// Puzzle library (a Lichess sample in its own file, ATTACHed to `db`); built in
// the background on the first boot.
const puzzles = createPuzzles({ db, file: config.puzzlesFile });

const ctx = { config, guards, db, chesscom, clocks, engine, engineLive, evalCache, queue, sync, repertoire, explorer, puzzles };

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(corsMiddleware(config.corsOrigins));
app.use(express.json({ limit: '100kb' }));

// All routes hang off one router, mounted under config.basePath (default "/").
// Set BASE_PATH=/chess to serve everything at api.example.com/chess behind a
// single hostname (the front door routes /api/* straight here).
const router = express.Router();

// Liveness/health. No auth — public.
router.get('/health', (req, res) => res.json({ ok: true, service: 'chess', auth: config.authMode }));

// Who am I (per AUTH_MODE) + linked account + how to sign out.
router.get('/me', guards.requireSession, (req, res) => {
  const u = req.user;
  const p = db.prepare('SELECT chess_username FROM profiles WHERE sub = ?').get(u.sub);
  res.json({
    user: { email: u.email, role: u.role, name: u.name || null, username: u.username || null },
    profile: { linked: !!p, username: p ? p.chess_username : null },
    notes: canNote(config, u), // the «Notas» layer (routes/notes.js)
    auth: authInfo(config),
  });
});

router.use(require('./routes/profile')(ctx));
router.use(require('./routes/games')(ctx));
router.use(require('./routes/training')(ctx));
router.use(require('./routes/insights')(ctx));
router.use(require('./routes/analysis')(ctx));
router.use(require('./routes/openings')(ctx));
router.use(require('./routes/explorer')(ctx));
router.use(require('./routes/puzzles')(ctx));
router.use(require('./routes/notes')(ctx));

app.use(config.basePath || '/', router);

app.use((req, res) => res.status(404).json({ error: 'no encontrado' }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[chess] error:', err);
  res.status(err.status && err.status >= 400 && err.status < 600 ? err.status : 500)
    .json({ error: err.status ? err.message : 'error interno' });
});

app.listen(config.port, () => {
  console.log(`[chess] api on :${config.port} (auth ${config.authMode}, stockfish ${config.stockfishPath})`);
  scheduler.start(); // background sync + full-backlog analysis
  puzzles.start(); // attach the puzzle library (or build it, first boot)
});
