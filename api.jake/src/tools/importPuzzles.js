// Rebuild the puzzle library by hand (the server also does it on boot when the
// file is missing). Inside the container:
//
//   docker exec jake-api node src/tools/importPuzzles.js
//
// or feed it an already decompressed CSV on stdin with `-`:
//
//   curl -s <url> | zstd -dc | docker exec -i jake-api node src/tools/importPuzzles.js -
//
// Restart the API afterwards so it re-attaches the new file.

const path = require('path');
const config = require('../config');
const { importPuzzles } = require('../core/puzzleImport');

const args = process.argv.slice(2);
const file = args.find((a) => a !== '-') || config.puzzlesFile || path.join(config.dataDir, 'puzzles.db');
const input = args.includes('-') ? process.stdin : null;

importPuzzles({ file, input })
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(`[puzzles] ${e.message}`);
    process.exit(1);
  });
