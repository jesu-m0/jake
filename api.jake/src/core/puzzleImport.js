// Puzzle library: a sample of the Lichess puzzle database (CC0,
// https://database.lichess.org/#puzzles) in its own SQLite file next to
// chess.db. It is reference data — reproducible from the source at any time —
// so it lives apart from the user data (a backup only needs chess.db)
// and is rebuilt by this importer instead of being backed up.
//
// The source CSV is ~5.5M puzzles ordered by PuzzleId, which is random, so the
// first rows that fit a rating bucket are already a fair sample. We keep the
// well-tested ones (enough plays, a stable rating, liked by players) up to a
// cap per 50-point bucket, plus a few extra per rare theme so worlds like
// "Descubiertas" or "Jugadas sutiles" never run dry at the low end.
//
// Input: a stream of the decompressed CSV (stdin when piped), or — when
// none is given — the file downloaded from Lichess and decompressed with the
// `zstd` binary (Node's zstd can't read its leading skippable frame).
//
// Writes `<file>.tmp` and renames it over `<file>` at the end, so a reader
// never sees half a library.

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const Database = require('better-sqlite3');

const SOURCE_URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';

const BUCKET = 50; // rating points per bucket
const PER_BUCKET = 1100; // general cap per bucket
const RARE_EXTRA = 70; // extra per (bucket, rare theme), on top of the cap
const RARE = new Set([
  'doubleCheck', 'discoveredAttack', 'skewer', 'xRayAttack', 'interference', 'clearance', 'zugzwang',
  'intermezzo', 'underPromotion', 'enPassant', 'castling', 'smotheredMate', 'anastasiaMate', 'arabianMate',
  'bodenMate', 'hookMate', 'doubleBishopMate', 'dovetailMate', 'backRankMate', 'attraction', 'deflection',
  'capturingDefender', 'trappedPiece', 'quietMove', 'defensiveMove', 'pawnEndgame', 'rookEndgame',
  'bishopEndgame', 'knightEndgame', 'queenEndgame', 'promotion', 'advancedPawn', 'sacrifice', 'mateIn3',
]);

// Quality floor: a puzzle that few people played, or whose rating still moves a
// lot, or that players disliked, is the one that has a second solution or a
// silly position.
const MIN_PLAYS = 100;
const MAX_RD = 90;
const MIN_POPULARITY = 80;

const SCHEMA = `
  CREATE TABLE puzzles (
    id         TEXT PRIMARY KEY,   -- Lichess PuzzleId
    fen        TEXT NOT NULL,      -- position BEFORE the opponent's move (Lichess convention)
    moves      TEXT NOT NULL,      -- UCI, space separated: moves[0] is the opponent's, then the solution
    rating     INTEGER NOT NULL,
    rd         INTEGER NOT NULL,
    popularity INTEGER NOT NULL,
    plays      INTEGER NOT NULL,
    themes     TEXT NOT NULL,      -- Lichess theme ids, space separated
    game_url   TEXT,
    opening    TEXT
  );
  CREATE INDEX idx_puzzles_rating ON puzzles (rating);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
`;

function downloadStream(log) {
  const z = spawn('zstd', ['-dc'], { stdio: ['pipe', 'pipe', 'inherit'] });
  z.on('error', (e) => log(`[puzzles] zstd no está disponible: ${e.message}`));
  fetch(SOURCE_URL, { headers: { 'User-Agent': 'Jake (self-hosted chess review)' } })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      Readable.fromWeb(res.body).pipe(z.stdin);
    })
    .catch((e) => {
      log(`[puzzles] descarga fallida: ${e.message}`);
      z.stdin.destroy();
      z.kill();
    });
  // A closed pipe after we stop reading early is expected, not an error.
  z.stdin.on('error', () => {});
  return { stream: z.stdout, stop: () => z.kill() };
}

async function importPuzzles({ file, input = null, log = console.log }) {
  const tmp = `${file}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (const f of [tmp, `${tmp}-wal`, `${tmp}-shm`]) fs.rmSync(f, { force: true });

  const db = new Database(tmp);
  db.pragma('journal_mode = OFF');
  db.pragma('synchronous = OFF');
  db.exec(SCHEMA);
  const insert = db.prepare(`INSERT OR IGNORE INTO puzzles
    (id, fen, moves, rating, rd, popularity, plays, themes, game_url, opening)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const source = input ? { stream: input, stop: () => {} } : downloadStream(log);
  const rl = readline.createInterface({ input: source.stream, crlfDelay: Infinity });

  const perBucket = new Map();
  const perRare = new Map();
  let read = 0;
  let kept = 0;
  let batch = [];
  const flush = db.transaction((rows) => { for (const r of rows) insert.run(...r); });

  for await (const line of rl) {
    read++;
    if (read === 1 && line.startsWith('PuzzleId')) continue;
    // PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate
    const c = line.split(',');
    if (c.length < 9) continue;
    const rating = Number(c[3]);
    const rd = Number(c[4]);
    const popularity = Number(c[5]);
    const plays = Number(c[6]);
    if (!(plays >= MIN_PLAYS && rd <= MAX_RD && popularity >= MIN_POPULARITY)) continue;
    const moves = c[2].trim();
    if (moves.split(' ').length < 2) continue;

    const b = Math.floor(rating / BUCKET);
    const n = perBucket.get(b) || 0;
    let take = n < PER_BUCKET;
    const themes = c[7].trim();
    if (!take) {
      for (const t of themes.split(' ')) {
        if (!RARE.has(t)) continue;
        const k = `${b}:${t}`;
        if ((perRare.get(k) || 0) < RARE_EXTRA) { take = true; break; }
      }
    }
    if (!take) continue;
    perBucket.set(b, n + 1);
    for (const t of themes.split(' ')) if (RARE.has(t)) perRare.set(`${b}:${t}`, (perRare.get(`${b}:${t}`) || 0) + 1);

    batch.push([c[0], c[1], moves, rating, rd, popularity, plays, themes, c[8] || null, c[9] || null]);
    kept++;
    if (batch.length >= 2000) { flush(batch); batch = []; }
    if (read % 500000 === 0) log(`[puzzles] ${read} leídos, ${kept} guardados`);
  }
  if (batch.length) flush(batch);
  source.stop();

  if (kept < 1000) {
    db.close();
    fs.rmSync(tmp, { force: true });
    throw new Error(`solo ${kept} puzles: la fuente no llegó entera`);
  }

  const meta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
  meta.run('source', SOURCE_URL);
  meta.run('imported_at', String(Math.floor(Date.now() / 1000)));
  meta.run('count', String(kept));
  db.exec('ANALYZE');
  db.close();
  fs.renameSync(tmp, file);
  log(`[puzzles] biblioteca lista: ${kept} puzles de ${read} leídos`);
  return kept;
}

module.exports = { importPuzzles, SOURCE_URL };
