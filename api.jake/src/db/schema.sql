-- Jake schema. Idempotent: every statement is IF NOT EXISTS (applied on boot).

-- Which chess.com account each user follows. One per user (sub);
-- the linked account is what the app shows by default and what /sync fetches.
CREATE TABLE IF NOT EXISTS profiles (
  sub            TEXT PRIMARY KEY,   -- the signed-in user (session sub)
  chess_username TEXT NOT NULL,      -- chess.com username, lowercase
  linked_at      INTEGER NOT NULL    -- unix seconds
);

-- Games pulled from the chess.com public API, keyed by their uuid. The raw PGN
-- is the source of truth for analysis; the rest are denormalized list fields.
CREATE TABLE IF NOT EXISTS games (
  id             TEXT PRIMARY KEY,   -- chess.com game uuid
  username       TEXT NOT NULL,      -- chess.com account this row belongs to (lowercase)
  url            TEXT,
  pgn            TEXT NOT NULL,
  rules          TEXT,               -- 'chess' | 'chess960' | ... (only 'chess' is analyzable)
  time_class     TEXT,               -- 'bullet' | 'blitz' | 'rapid' | 'daily'
  time_control   TEXT,               -- e.g. '180' (his 3-min games) or '600+5'
  rated          INTEGER,
  end_time       INTEGER,            -- unix seconds
  white_username TEXT,
  white_rating   INTEGER,
  black_username TEXT,
  black_rating   INTEGER,
  user_color     TEXT,               -- 'white' | 'black' relative to `username`
  user_result    TEXT,               -- 'win' | 'loss' | 'draw'
  end_reason     TEXT,               -- chess.com result code of the loser/draw ('checkmated', 'timeout', ...)
  opening        TEXT,               -- pretty name derived from the PGN ECOUrl header
  eco_url        TEXT,
  created_at     INTEGER NOT NULL,
  source         TEXT                -- NULL = synced from chess.com · 'import' = pasted PGN · 'jaque' = played in /jugar
);
CREATE INDEX IF NOT EXISTS idx_games_user_time ON games (username, end_time DESC);

-- One analysis per game, produced by the serial Stockfish worker. `result_json`
-- holds the full per-move breakdown the UI renders (see core/analyze.js).
CREATE TABLE IF NOT EXISTS analyses (
  game_id      TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'running' | 'done' | 'error'
  progress     REAL NOT NULL DEFAULT 0,          -- 0..1 while running
  engine       TEXT,                             -- e.g. 'Stockfish 15.1'
  movetime_ms  INTEGER,
  error        TEXT,
  result_json  TEXT,
  priority     INTEGER NOT NULL DEFAULT 0,       -- 1 = someone is waiting for it, 0 = background
  requested_at INTEGER,
  started_at   INTEGER,
  finished_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_analyses_status ON analyses (status, requested_at);

-- ── Puzzles ──────────────────────────────────────────────────────────────────
-- The puzzle library itself is a separate file (puzzles.db, a Lichess sample,
-- ATTACHed as `pz` by core/puzzles.js). Only what the user DID lives here, so
-- it's in the nightly backup with the rest of chess.db.

-- Puzzle rating per hub user (Glicko-2, core/glicko.js).
CREATE TABLE IF NOT EXISTS puzzle_ratings (
  sub        TEXT PRIMARY KEY,
  rating     REAL NOT NULL,
  rd         REAL NOT NULL,
  vol        REAL NOT NULL,
  peak       REAL NOT NULL,
  updated_at INTEGER NOT NULL
);

-- A sitting: a level or a boss of the path (mode 'path'). Free and daily
-- puzzles have no run. `puzzle_ids` is the JSON list the run was dealt.
CREATE TABLE IF NOT EXISTS puzzle_runs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sub           TEXT NOT NULL,
  mode          TEXT NOT NULL,
  node          TEXT,
  puzzle_ids    TEXT NOT NULL,
  rating_before REAL,
  started_at    INTEGER NOT NULL,
  finished_at   INTEGER,
  solved        INTEGER,
  clean         INTEGER,
  mistakes      INTEGER,
  stars         INTEGER,
  passed        INTEGER
);
CREATE INDEX IF NOT EXISTS idx_puzzle_runs_sub ON puzzle_runs (sub, started_at DESC);

-- Every puzzle tried. `clean` = solved at the first go, no hint. Only the first
-- attempt at a puzzle is rated. themes/puzzle_rating are copied in so the
-- history never depends on the (rebuildable) library.
CREATE TABLE IF NOT EXISTS puzzle_attempts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sub           TEXT NOT NULL,
  puzzle_id     TEXT NOT NULL,
  run_id        INTEGER,
  mode          TEXT NOT NULL,      -- 'path' | 'free' | 'daily' | 'replay'
  node          TEXT,
  solved        INTEGER NOT NULL,
  clean         INTEGER NOT NULL,
  mistakes      INTEGER NOT NULL DEFAULT 0,
  hints         INTEGER NOT NULL DEFAULT 0,
  ms            INTEGER,
  rated         INTEGER NOT NULL DEFAULT 0,
  rating_before REAL,
  rating_after  REAL,
  puzzle_rating INTEGER,
  themes        TEXT,
  created_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_sub ON puzzle_attempts (sub, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_puzzle ON puzzle_attempts (sub, puzzle_id);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_run ON puzzle_attempts (run_id);

-- Best result per path node (level or boss).
CREATE TABLE IF NOT EXISTS puzzle_path (
  sub        TEXT NOT NULL,
  node       TEXT NOT NULL,
  stars      INTEGER NOT NULL DEFAULT 0,
  passed     INTEGER NOT NULL DEFAULT 0,
  plays      INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (sub, node)
);

-- The puzzle of the day, one per user and (Madrid) day.
CREATE TABLE IF NOT EXISTS puzzle_daily (
  sub       TEXT NOT NULL,
  day       TEXT NOT NULL,          -- 'YYYY-MM-DD', Europe/Madrid
  puzzle_id TEXT NOT NULL,
  PRIMARY KEY (sub, day)
);

-- «Notas»: comments pinned on the UI itself (routes/notes.js), for the review
-- before going open source. One row per note; `selector`/`target`/`html`
-- locate the element it was left on, `reply` is the answer once it's handled.
CREATE TABLE IF NOT EXISTS notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  sub        TEXT NOT NULL,
  path       TEXT NOT NULL,         -- pathname + query where it was left
  selector   TEXT,                  -- CSS path to the element (NULL = the whole screen)
  target     TEXT,                  -- human label: «Botón “Pista”»
  html       TEXT,                  -- the element's opening tag + text, trimmed
  classes    TEXT,                  -- class names of the element and its parents (greppable)
  text       TEXT NOT NULL,         -- the note itself
  device     TEXT,                  -- 'móvil' | 'escritorio'
  viewport   TEXT,                  -- '390x844'
  status     TEXT NOT NULL DEFAULT 'open', -- 'open' | 'done'
  reply      TEXT,                  -- what was done about it (shown in the app)
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_sub ON notes (sub, created_at DESC);
