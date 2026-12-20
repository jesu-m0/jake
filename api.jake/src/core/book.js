// Opening book: "is this position still theory, and what is it called?".
//
// The data is lichess-org/chess-openings (public domain / CC0): ~3.800 named
// lines, compiled by scripts/build-openings.js into src/data/openings.json —
// every position along every line, keyed by a short hash. A position that ends
// a line carries its name; one that only sits on the way to a line is still
// book (it IS theory) but keeps the name of the last named position before it.
//
// Used by the review (core/analyze.js) to mark "Libro" moves and name the
// opening ply by ply, the way chess.com's review does.

const crypto = require('crypto');

// Position identity for book lookups: placement + side to move + castling. The
// en-passant field is left out on purpose — engines and libraries disagree on
// when to print it, and it never changes which opening a position belongs to.
function bookKey(fen) {
  return fen.split(' ').slice(0, 3).join(' ');
}

// 12 hex chars (48 bits) of SHA-1: ~15.000 positions, collision odds ~1e-7.
function bookHash(fen) {
  return crypto.createHash('sha1').update(bookKey(fen)).digest('hex').slice(0, 12);
}

let data = null;
function load() {
  if (!data) {
    try {
      data = require('../data/openings.json');
    } catch {
      data = { names: [], book: {} }; // no book compiled: every move is "out of book"
    }
  }
  return data;
}

// { inBook, opening: { eco, name } | null } for the position after a move.
function lookup(fen) {
  const d = load();
  const idx = d.book[bookHash(fen)];
  if (idx === undefined) return { inBook: false, opening: null };
  const named = idx >= 0 ? d.names[idx] : null;
  return { inBook: true, opening: named ? { eco: named[0], name: named[1] } : null };
}

module.exports = { lookup, bookHash, bookKey };
