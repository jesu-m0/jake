// Stockfish over UCI. One long-lived child process, one position at a time —
// callers are serialized through an internal promise chain (the analysis queue
// is serial anyway). If the process dies it is respawned on the next call.
//
// Scores come back from the engine relative to the SIDE TO MOVE; analyze.js
// normalizes them to White's perspective.
//
// Two entry points share the same process and chain:
//   evaluate(fen)  — single best move + score (what the review queue uses)
//   search(fen)    — MultiPV lines and/or a weakened Skill Level (interactive
//                    analysis board and play-vs-engine; server.js spawns a
//                    SECOND engine instance for those so live requests never
//                    wait behind the review backlog)

const { spawn } = require('child_process');

function createEngine({ stockfishPath, threads, hashMb }) {
  let proc = null;
  let name = 'Stockfish';
  let chain = Promise.resolve(); // serializes search() calls
  // Options already applied to the running process; re-sent only when they
  // change (Skill Level / MultiPV are sticky UCI options).
  let applied = { multipv: 1, skill: 20 };

  function send(line) {
    proc.stdin.write(`${line}\n`);
  }

  // Spawn + UCI handshake + options. Resolves once the engine answers `readyok`.
  function start() {
    return new Promise((resolve, reject) => {
      proc = spawn(stockfishPath, [], { stdio: ['pipe', 'pipe', 'ignore'] });
      proc.on('error', (err) => {
        proc = null;
        reject(new Error(`no se pudo lanzar Stockfish (${stockfishPath}): ${err.message}`));
      });
      proc.on('exit', () => {
        proc = null;
      });

      let buf = '';
      const onData = (chunk) => {
        buf += chunk.toString();
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line.startsWith('id name ')) name = line.slice('id name '.length);
          if (line === 'uciok') {
            send(`setoption name Threads value ${threads}`);
            send(`setoption name Hash value ${hashMb}`);
            send('isready');
          }
          if (line === 'readyok') {
            proc.stdout.off('data', onData);
            applied = { multipv: 1, skill: 20 }; // fresh process = engine defaults
            resolve();
          }
        }
      };
      proc.stdout.on('data', onData);
      send('uci');
    });
  }

  async function ensureStarted() {
    if (!proc) await start();
  }

  // Search one FEN. Returns { bestmove, lines } where lines[i] (0-based) is
  // { cp, mate, pv } for MultiPV rank i+1, scores relative to the side to move,
  // pv as an array of UCI moves. bestmove is null on terminal positions.
  function search(fen, { movetimeMs, multipv = 1, skill = 20 }) {
    const run = () =>
      new Promise((resolve, reject) => {
        const lines = [];
        let buf = '';
        // Safety net: the engine should answer in ~movetime; if it hangs or died
        // mid-search, fail the job instead of freezing the queue forever.
        const timer = setTimeout(() => {
          cleanup();
          try { proc.kill(); } catch { /* already gone */ }
          proc = null;
          reject(new Error('Stockfish no respondió (timeout)'));
        }, movetimeMs + 10000);

        const onData = (chunk) => {
          buf += chunk.toString();
          let idx;
          while ((idx = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);

            if (line.startsWith('info ')) {
              const mCp = line.match(/ score cp (-?\d+)/);
              const mMate = line.match(/ score mate (-?\d+)/);
              if (!mCp && !mMate) continue;
              const mIdx = line.match(/ multipv (\d+)/);
              const rank = (mIdx ? Number(mIdx[1]) : 1) - 1;
              const mPv = line.match(/ pv (.+)$/);
              let pv = mPv ? mPv[1].split(/\s+/) : [];
              // Stockfish's final info line sometimes carries a stub PV; keep
              // the longer one we already saw when it starts the same way.
              const prev = lines[rank];
              if (prev && prev.pv.length > pv.length && prev.pv[0] === pv[0]) pv = prev.pv;
              lines[rank] = {
                cp: mCp ? Number(mCp[1]) : null,
                mate: mMate ? Number(mMate[1]) : null,
                pv,
              };
            } else if (line.startsWith('bestmove')) {
              cleanup();
              const mv = line.split(/\s+/)[1];
              resolve({
                bestmove: mv && mv !== '(none)' ? mv : null,
                lines: lines.filter(Boolean),
              });
            }
          }
        };
        const cleanup = () => {
          clearTimeout(timer);
          proc.stdout.off('data', onData);
        };

        proc.stdout.on('data', onData);
        if (applied.skill !== skill) {
          send(`setoption name Skill Level value ${skill}`);
          applied.skill = skill;
        }
        if (applied.multipv !== multipv) {
          send(`setoption name MultiPV value ${multipv}`);
          applied.multipv = multipv;
        }
        send(`position fen ${fen}`);
        send(`go movetime ${movetimeMs}`);
      });

    // Serialize through the chain; a failed call must not poison later ones.
    const p = chain.then(() => ensureStarted()).then(run);
    chain = p.catch(() => {});
    return p;
  }

  // Evaluate one FEN. Returns { bestmove, cp, mate } — exactly one of cp/mate is
  // set, relative to the side to move; bestmove is null on terminal positions
  // (the engine answers `bestmove (none)`). Kept as the queue's stable API.
  async function evaluate(fen, { movetimeMs }) {
    const { bestmove, lines } = await search(fen, { movetimeMs, multipv: 1, skill: 20 });
    const top = lines[0] || { cp: 0, mate: null };
    return { bestmove, cp: top.cp, mate: top.mate };
  }

  return {
    evaluate,
    search,
    engineName: () => name,
    stop() {
      if (proc) {
        try { proc.kill(); } catch { /* already gone */ }
        proc = null;
      }
    },
  };
}

module.exports = { createEngine };
