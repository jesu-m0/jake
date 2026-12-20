// Centralized configuration: parse and validate the environment once, at boot.
// Fail loud and early on misconfiguration rather than at request time.
// Every setting is an env var with its default, here: this file is the index.

const path = require('path');

function parsePort(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new Error(`Invalid ${name}: expected a port (1-65535), got "${value}"`);
  }
  return n;
}

function parseMs(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`Invalid ${name}: expected milliseconds (>= 0), got "${value}"`);
  }
  return n;
}

function parseCount(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`Invalid ${name}: expected a positive integer (>= 1), got "${value}"`);
  }
  return n;
}

const config = {
  port: parsePort('PORT', process.env.PORT, 8080),

  // Origins permitted to call the API cross-origin. Usually not needed: the UI
  // proxies /api/* to here, so the browser stays same-origin. An entry may be
  // a wildcard subdomain: https://*.example.com.
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),

  // Who is using Jake (middleware/session.js):
  //   none  — one user, no login. For a LAN, or behind your own auth.
  //   proxy — a reverse proxy that authenticates (Authelia, Authentik…) passes
  //           the user in a header. Several users, each with their own games.
  //           Only safe if the API can't be reached except through that proxy.
  //   hub   — single sign-on cookie of a separate hub service (needs the
  //           private hub files; not part of the public build).
  authMode: (process.env.AUTH_MODE || 'hub').trim().toLowerCase(),
  proxyUserHeader: (process.env.AUTH_PROXY_USER_HEADER || 'remote-user').toLowerCase(),
  proxyEmailHeader: (process.env.AUTH_PROXY_EMAIL_HEADER || 'remote-email').toLowerCase(),
  proxyNameHeader: (process.env.AUTH_PROXY_NAME_HEADER || 'remote-name').toLowerCase(),
  // Where «Cerrar sesión» sends you (proxy mode: your auth portal's logout).
  // Empty = no logout button.
  logoutUrl: process.env.AUTH_LOGOUT_URL || '',

  // ── hub mode only ──
  // The hub's front page (anonymous visitors are sent there to sign in) and
  // its API (logout). The SAME secret as the hub: Jake verifies the hub's
  // `session` cookie with it.
  hubUrl: (process.env.HUB_URL || '').replace(/\/+$/, ''),
  hubApi: (process.env.HUB_API || '').replace(/\/+$/, ''),
  sessionSecret: process.env.SESSION_SECRET || '',

  // Role-based access via the hub. HUB_STORE points at the hub's
  // store.json (mounted read-only). The session's `sub` is resolved there to a
  // user; only roles in ALLOWED_ROLES may use Jake. Friends level: everyone
  // invited into the hub can analyze their games.
  hubStorePath: process.env.HUB_STORE || '',
  // Its id in the hub's catalog: the key of the per-user exceptions set in the
  // hub's admin panel (user.apps[appId]), which win over ALLOWED_ROLES.
  appId: 'chess',
  allowedRoles: (process.env.ALLOWED_ROLES || 'admin,superfamily,family,friend')
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean),
  // Who gets the «Notas» layer (routes/notes.js): pin a comment on any part of
  // the UI. Hub mode only; admin only by default.
  notesRoles: (process.env.NOTES_ROLES || 'admin')
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean),

  // Optional path prefix the API is served under, e.g. "/chess". Lets several
  // APIs share one hostname (api.example.com/chess/*). Empty = serve at root.
  basePath: (process.env.BASE_PATH || '').replace(/\/+$/, ''),

  // Local persistence: profiles (kanula user -> chess.com username), games and
  // analyses. A single SQLite file on a Docker volume (same pattern as api.kage).
  dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data'),

  // ── Stockfish ──────────────────────────────────────────────────────────────
  // Debian's stockfish package installs to /usr/games/stockfish (see Dockerfile).
  stockfishPath: process.env.STOCKFISH_PATH || '/usr/games/stockfish',
  // Thinking time per position. ~80 plies per blitz game -> ~10s per game at the
  // default. Raise for stronger verdicts, lower for faster turnaround.
  movetimeMs: parseMs('ANALYSIS_MOVETIME_MS', process.env.ANALYSIS_MOVETIME_MS, 120),
  engineThreads: parseCount('ENGINE_THREADS', process.env.ENGINE_THREADS, 2),
  engineHashMb: parseCount('ENGINE_HASH_MB', process.env.ENGINE_HASH_MB, 128),

  // ── chess.com sync ─────────────────────────────────────────────────────────
  // The public api.chess.com/pub API needs no key, only a username and a polite
  // User-Agent. Sync per username is throttled to this interval.
  syncMinIntervalMs: parseMs('SYNC_MIN_INTERVAL_MS', process.env.SYNC_MIN_INTERVAL_MS, 20000),
  // chess.com asks API clients to say who they are, with a way to contact
  // them: set CHESSCOM_USER_AGENT to «your-site (contact: you@example.com)».
  chesscomUserAgent:
    process.env.CHESSCOM_USER_AGENT || 'Jake (self-hosted chess review)',

  // ── Opening database ───────────────────────────────────────────────────────
  // The "Explorar" panel in the review reads move statistics from the Lichess
  // opening explorer (read-only). Since that service was attacked it requires
  // an OAuth token: a PERSONAL API token with no scopes is enough
  // (https://lichess.org/account/oauth/token/create). Without LICHESS_TOKEN the
  // panel still opens and falls back to the user's own games; the world books
  // just say they need the token. Answers are cached inside the API.
  explorerEnabled: (process.env.EXPLORER_ENABLED || 'true').toLowerCase() !== 'false',
  explorerBase: (process.env.EXPLORER_BASE || 'https://explorer.lichess.org').replace(/\/+$/, ''),
  lichessToken: (process.env.LICHESS_TOKEN || '').trim(),

  // Auto-queue analysis for games discovered by a sync (newest first), so the
  // game you just played is being analyzed by the time you open it.
  autoAnalyze: (process.env.AUTO_ANALYZE || 'true').toLowerCase() !== 'false',
  autoAnalyzeMax: parseCount('AUTO_ANALYZE_MAX', process.env.AUTO_ANALYZE_MAX, 3),

  // Background job cadence: sync every linked account and queue the WHOLE
  // unanalyzed backlog (training + stats need every game reviewed, and analyses
  // persist once done). 0 disables it (dashboard-triggered syncs still work).
  analyzePollMs: parseMs('ANALYZE_POLL_MS', process.env.ANALYZE_POLL_MS, 15 * 60 * 1000),
};

// The SQLite database file lives inside the data dir.
config.dbFile = process.env.DB_FILE || path.join(config.dataDir, 'chess.db');
// The puzzle library (a Lichess sample, rebuilt by core/puzzleImport.js, NOT
// backed up — it's reproducible). Lives next to chess.db on the same volume.
config.puzzlesFile = process.env.PUZZLES_FILE || path.join(config.dataDir, 'puzzles.db');

// The session secret MUST match the hub's, or Jake can't verify the SSO cookie.
// Required in production; in dev a missing one is a hard warning (SSO won't work
// until it matches the hub).
const AUTH_MODES = ['none', 'proxy', 'hub'];
if (!AUTH_MODES.includes(config.authMode)) {
  throw new Error(`Invalid AUTH_MODE "${config.authMode}": expected ${AUTH_MODES.join(' | ')}`);
}
if (config.authMode === 'hub' && !config.sessionSecret) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET is required in production with AUTH_MODE=hub (must match the hub)');
  }
  config.sessionSecret = require('crypto').randomBytes(32).toString('hex');
  // eslint-disable-next-line no-console
  console.warn('[config] SESSION_SECRET unset — using a random one; SSO will NOT verify hub cookies until it matches the hub');
}

module.exports = config;
