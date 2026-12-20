// Compile lichess-org/chess-openings (public domain / CC0 —
// https://github.com/lichess-org/chess-openings) into src/data/openings.json,
// the book that core/book.js reads. Run it when you want a fresher dataset:
//
//   git clone https://github.com/lichess-org/chess-openings /tmp/co
//   docker run --rm -v "$PWD":/work -v /tmp/co:/co:ro -w /work \
//     -e NODE_PATH=/app/node_modules apijake-api node scripts/build-openings.js /co
//
// (the API image already carries chess.js in /app/node_modules — mount the
// source anywhere BUT /app, or it hides them). Output: { names: [[eco, name]],
// book: { hash: nameIndex | -1 } } — -1 = on a book line but not named itself.

const fs = require('fs');
const path = require('path');
const { Chess } = require('chess.js');
const { bookHash } = require('../src/core/book');

const dir = process.argv[2];
if (!dir) {
  console.error('uso: node scripts/build-openings.js <carpeta con a.tsv … e.tsv>');
  process.exit(1);
}

const names = [];
const book = {};
let lines = 0;

for (const f of ['a', 'b', 'c', 'd', 'e']) {
  const rows = fs.readFileSync(path.join(dir, `${f}.tsv`), 'utf8').split('\n').slice(1);
  for (const row of rows) {
    if (!row.trim()) continue;
    const [eco, name, pgn] = row.split('\t');
    const c = new Chess();
    c.loadPgn(pgn);
    const history = c.history({ verbose: true });
    // Every position on the way is theory; only the last one is this line's.
    history.forEach((mv, i) => {
      const h = bookHash(mv.after);
      if (i === history.length - 1) {
        if (book[h] === undefined || book[h] === -1) {
          names.push([eco, name]);
          book[h] = names.length - 1;
        }
      } else if (book[h] === undefined) {
        book[h] = -1;
      }
    });
    lines += 1;
  }
}

const out = path.join(__dirname, '..', 'src', 'data', 'openings.json');
fs.writeFileSync(out, JSON.stringify({ source: 'lichess-org/chess-openings (CC0)', names, book }));
console.log(`${lines} líneas · ${names.length} nombres · ${Object.keys(book).length} posiciones → ${out}`);
