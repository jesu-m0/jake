// SQLite connection. One file on a Docker volume — transparent and easy to
// inspect with `sqlite3 chess.db`. WAL mode + synchronous=NORMAL is the standard
// durable-but-fast setting for a single-process server. Same pattern as
// the other backends of the same family.

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function openDb(dbFile) {
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });

  const db = new Database(dbFile);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');

  // Apply the schema (idempotent — every statement is IF NOT EXISTS).
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schema);

  // Additive migrations for databases created before a column existed
  // (CREATE TABLE IF NOT EXISTS never touches an existing table).
  addColumn(db, 'games', 'source', 'source TEXT');
  addColumn(db, 'analyses', 'priority', 'priority INTEGER NOT NULL DEFAULT 0');

  return db;
}

function addColumn(db, table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

module.exports = { openDb };
