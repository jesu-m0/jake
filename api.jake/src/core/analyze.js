// Game analysis — the chess.com-Pro-style "Game Review", computed locally.
//
// Every position of the game is searched by Stockfish with MultiPV 2: the best
// line (kept, so the UI can SHOW why a move is better — the line, played out
// on the board) and the score of the runner-up (which is how an "only move" is
// told apart from a position with many good moves). Then a second, deeper
// search re-checks the positions around every move that looked like an error
// or an only-move: a shallow search is noisy, and a beginner told "Error" for
// a normal developing move learns the wrong thing. For the move played at
// position i, the mover's win probability before (position i) and after
// (position i+1) yields its quality:
//
//   played the engine move               -> 'best'        (Mejor)
//   drop  < 2                            -> 'excellent'   (Excelente)
//   drop  < 5                            -> 'good'        (Buena)
//   drop  < 10                           -> 'inaccuracy'  (Imprecisión)
//   drop  < 20                           -> 'mistake'     (Error)
//   else                                 -> 'blunder'     (Grave error)
//   (only legal move)                    -> 'forced'      (Forzada)
//
// and, on top, the four special labels of chess.com's review — each a
// deterministic rule over facts, never a guess:
//
//   'book'       still on a named theory line (core/book.js), unless the engine
//                calls it a mistake — then the engine wins
//   'brilliant'  best (or nearly) AND a real piece sacrifice: right after it
//                the opponent can win ≥ 2 points on one of the mover's pieces
//                (the one moved, or one left behind — a defender walked away,
//                a threat ignored), when some other move kept everything safe
//                (else it's a fork, not a choice) and taking doesn't simply
//                hang something as big back; the position stays good for the
//                mover and wasn't already won
//   'great'      the engine move when it's the only good one: the runner-up
//                is ≥ 20 win% worse — excluding the obvious ones (recaptures,
//                free material, check evasions with nowhere else to go) —, or
//                ≥ 10 worse right after the opponent's mistake: the move that
//                punishes it, free material included (missing it is 'miss')
//   'miss'       a mistake/blunder right after the opponent's own error that
//                only hands back what they had given: the chance was missed,
//                the position wasn't lost
//
// Win% and per-move accuracy use lichess's published formulas; the game
// accuracy is lichess's too (volatility-weighted mean + harmonic mean), which
// is what makes one blunder in a clean game weigh like it does on chess.com.
// https://lichess.org/page/accuracy

const { Chess } = require('chess.js');
const book = require('./book');
const { phaseOf } = require('./phase');

const VERSION = 3; // 3: brilliant counts pieces left behind; great counts the punishment
const PV_PLIES = 12; // stored length of each best line
const VERIFY_FACTOR = 4; // the re-check searches this many times longer
const VERIFY_MAX = 40; // …on at most this many positions per game
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const CLASSES = [
  'brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced',
  'inaccuracy', 'mistake', 'miss', 'blunder',
];
const ERRORS = new Set(['inaccuracy', 'mistake', 'blunder', 'miss']);

// Centipawns (White's perspective) -> White's win probability, 0..100.
function winPctFromCp(cp) {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

// A normalized eval { cp, mate } (White's perspective) -> White's win%, 0..100.
// Mate scores saturate: a forced mate is a (nearly) decided game.
function winPct(ev) {
  if (ev.mate !== null) return ev.mate > 0 ? 100 : 0;
  return winPctFromCp(ev.cp);
}

// Lichess per-move accuracy from the mover's win% before/after. 0..100.
function moveAccuracy(winBefore, winAfter) {
  const drop = Math.max(0, winBefore - winAfter);
  const raw = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

// Engine score (side to move) -> White's perspective.
function normalizeToWhite(score, sideToMove) {
  if (sideToMove === 'w') return { cp: score.cp, mate: score.mate };
  return {
    cp: score.cp === null ? null : -score.cp,
    mate: score.mate === null ? null : -score.mate,
  };
}

// Clock comments ("{[%clk 0:02:58.7]}") in played order, one per halfmove.
function parseClocks(pgn) {
  const out = [];
  const re = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g;
  let m;
  while ((m = re.exec(pgn)) !== null) {
    out.push(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
  }
  return out;
}

// UCI move -> SAN in the given position (for showing the engine's suggestion).
function uciToSan(fen, uci) {
  if (!uci) return null;
  try {
    const c = new Chess(fen);
    const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return mv ? mv.san : null;
  } catch {
    return null;
  }
}

// ── static exchange ──────────────────────────────────────────────────────────

function cheapestAttacker(chess, square, color) {
  let best = null;
  for (const sq of chess.attackers(square, color)) {
    const p = chess.get(sq);
    if (p && (!best || VALUE[p.type] < VALUE[best.piece.type])) best = { sq, piece: p };
  }
  return best;
}

// Material `side` nets by starting a capture sequence on `square` (both sides
// recapture with their cheapest attacker and stop when going on would lose —
// the classic swap list). Like ui.jake/lib/threats.js it reads attackers off
// the board, so pins and x-rays are ignored: a heuristic, which is why every
// caller pairs it with the engine's verdict.
function staticExchange(fen, square, side) {
  const c = new Chess(fen);
  const target = c.get(square);
  if (!target) return 0;
  const gain = [];
  let onSquare = VALUE[target.type];
  let mover = side;
  for (let d = 0; d < 32; d++) {
    const att = cheapestAttacker(c, square, mover);
    if (!att) break;
    gain.push(d === 0 ? onSquare : onSquare - gain[d - 1]);
    onSquare = VALUE[att.piece.type];
    c.remove(att.sq);
    c.put(att.piece, square);
    mover = mover === 'w' ? 'b' : 'w';
  }
  if (gain.length === 0) return 0;
  for (let d = gain.length - 1; d > 0; d--) gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
  return gain[0];
}

// The mover's pieces (knight or bigger) the opponent can win right after a
// move, [{ square, type, points }] biggest first, points net of `took` (what
// the move itself captured) and ≥ 2. Only LEGAL captures count — a pinned
// attacker can't collect, and a check has to be answered first.
function offered(fenAfter, color, took = 0) {
  const opp = color === 'w' ? 'b' : 'w';
  const c = new Chess(fenAfter);
  const squares = new Set(c.moves({ verbose: true }).filter((m) => m.captured && m.captured !== 'p').map((m) => m.to));
  const out = [];
  for (const sq of squares) {
    const p = c.get(sq);
    if (!p || p.type === 'k') continue;
    const points = staticExchange(fenAfter, sq, opp) - took;
    if (points >= 2) out.push({ square: sq, type: p.type, points });
  }
  return out.sort((a, b) => b.points - a.points);
}

// A real piece sacrifice by `mv` (`prev` = the opponent's move before it):
// { square, points } or null.
//   - something of the mover's goes for ≥ 2 right after it (offered);
//   - it was a choice: some other legal move left nothing en prise — when
//     every move loses something (a fork, a trapped piece), it isn't one;
//   - a piece LEFT BEHIND (not the one moved) also needs the threat to be
//     new — this move or their last one put it en prise; one hanging for a
//     while is just hanging — and taking it mustn't simply hang a piece of
//     the taker's worth as much (that's a counter-threat, not a sacrifice).
//     The piece moved keeps the old rule: chess.com calls those brilliant
//     even when the material comes straight back.
function sacrificeOf(mv, prev = null) {
  const opp = mv.color === 'w' ? 'b' : 'w';
  const offers = offered(mv.after, mv.color, mv.captured ? VALUE[mv.captured] : 0);
  if (!offers.length) return null;

  const kept = new Chess(mv.before).moves({ verbose: true }).some((alt) =>
    alt.lan !== mv.lan && !offered(alt.after, mv.color, alt.captured ? VALUE[alt.captured] : 0).length);
  if (!kept) return null;

  const after = new Chess(mv.after);
  const real = offers.find((offer) => {
    if (offer.square === mv.to) return true;
    if (prev) {
      const was = new Chess(prev.before).get(offer.square);
      if (was && was.color === mv.color && was.type === offer.type &&
          staticExchange(prev.before, offer.square, opp) >= 2) return false;
    }
    return after.moves({ verbose: true }).filter((m) => m.to === offer.square).some((take) => {
      const c = new Chess(take.after);
      return !c.board().flat().some((p) => p && p.color === take.color && p.type !== 'k' &&
        p.square !== offer.square && staticExchange(take.after, p.square, mv.color) >= VALUE[offer.type]);
    });
  });
  return real ? { square: real.square, points: real.points } : null;
}

// ── game accuracy (lichess) ──────────────────────────────────────────────────

function stdDev(xs) {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

// Per color: (volatility-weighted mean + harmonic mean) / 2 of the move
// accuracies. The weight of a move is the standard deviation of White's win%
// around it (clamped 0.5..12): accuracy counts more where the game was sharp.
function gameAccuracy(whiteWins, moves) {
  const n = whiteWins.length; // positions = moves + 1
  const win = Math.max(2, Math.min(8, Math.floor((n - 1) / 10)));
  const windows = [];
  for (let i = 0; i < Math.min(win, n) - 2; i++) windows.push(whiteWins.slice(0, win));
  for (let i = 0; i + win <= n; i++) windows.push(whiteWins.slice(i, i + win));
  const weights = windows.map((xs) => Math.max(0.5, Math.min(12, stdDev(xs))));

  const out = {};
  for (const color of ['w', 'b']) {
    const accs = [];
    moves.forEach((m, i) => {
      if (m.color === color && m.class !== 'forced') accs.push({ a: m.rawAccuracy, w: weights[i] ?? 1 });
    });
    if (accs.length === 0) {
      out[color] = 100;
      continue;
    }
    const weighted = accs.reduce((s, x) => s + x.a * x.w, 0) / accs.reduce((s, x) => s + x.w, 0);
    const harmonic = accs.length / accs.reduce((s, x) => s + 1 / Math.max(1, x.a), 0);
    out[color] = (weighted + harmonic) / 2;
  }
  return out;
}

// ── classification ───────────────────────────────────────────────────────────

function byDrop(drop) {
  if (drop < 2) return 'excellent';
  if (drop < 5) return 'good';
  if (drop < 10) return 'inaccuracy';
  if (drop < 20) return 'mistake';
  return 'blunder';
}

// Analyze one game's PGN. `onProgress(0..1)` fires as positions complete.
// Returns the result object stored as analyses.result_json.
async function analyzeGame(pgn, engine, { movetimeMs, onProgress = () => {} }) {
  const chess = new Chess();
  chess.loadPgn(pgn); // throws on an unparseable PGN -> job ends in 'error'

  const history = chess.history({ verbose: true }); // each: { color, san, lan, before, after, ... }
  if (history.length === 0) throw new Error('la partida no tiene jugadas');

  const clocks = parseClocks(pgn);

  // Search every position: before the first move + after each move.
  const positions = [history[0].before, ...history.map((m) => m.after)];
  const evals = []; // per position: { cp, mate } from White's perspective
  const second = []; // per position: runner-up line's eval (White's perspective) | null
  const pvs = []; // per position: engine best line (uci[]) | []

  async function searchAt(i, ms) {
    const fen = positions[i];
    const sideToMove = fen.split(' ')[1];
    const { bestmove, lines } = await engine.search(fen, { movetimeMs: ms, multipv: 2, skill: 20 });
    if (bestmove === null) {
      // Terminal position: read the result off the board instead of the engine.
      const c = new Chess(fen);
      evals[i] = c.isCheckmate()
        ? { cp: null, mate: sideToMove === 'w' ? -0.5 : 0.5 } // mated side to move; ±0.5 = "mate delivered"
        : { cp: 0, mate: null }; // stalemate / dead position
      second[i] = null;
      pvs[i] = [];
      return;
    }
    const top = lines[0] || { cp: 0, mate: null, pv: [bestmove] };
    evals[i] = normalizeToWhite({ cp: top.cp, mate: top.mate }, sideToMove);
    second[i] = lines[1] ? normalizeToWhite({ cp: lines[1].cp, mate: lines[1].mate }, sideToMove) : null;
    const pv = top.pv[0] === bestmove ? top.pv : [bestmove];
    pvs[i] = pv.slice(0, PV_PLIES);
  }

  // Pass 1 — the whole game at the configured movetime (85% of the progress bar).
  for (let i = 0; i < positions.length; i++) {
    await searchAt(i, movetimeMs);
    onProgress(((i + 1) / positions.length) * 0.85);
  }

  // Pass 2 — the deeper re-check where a verdict hangs on it: both sides of
  // every move that dropped ≥ 5 win% (inaccuracy or worse) and every possible
  // only-move. Biggest drops first, capped, so a wild game stays bounded.
  const pass1 = evals.map(winPct);
  const suspects = new Map(); // position index -> priority
  history.forEach((mv, i) => {
    const w = (k) => (mv.color === 'w' ? pass1[k] : 100 - pass1[k]);
    const drop = w(i) - w(i + 1);
    const runner = second[i] ? (mv.color === 'w' ? winPct(second[i]) : 100 - winPct(second[i])) : null;
    const score = drop >= 5 ? drop : runner !== null && w(i) - runner >= 20 ? 20 : 0;
    if (score > 0) {
      for (const k of [i, i + 1]) suspects.set(k, Math.max(suspects.get(k) || 0, score));
    }
  });
  const recheck = [...suspects.entries()].sort((a, b) => b[1] - a[1]).slice(0, VERIFY_MAX).map(([k]) => k);
  for (let j = 0; j < recheck.length; j++) {
    await searchAt(recheck[j], movetimeMs * VERIFY_FACTOR);
    onProgress(0.85 + ((j + 1) / recheck.length) * 0.15);
  }
  onProgress(1);

  const whiteWins = evals.map(winPct);
  const moverWin = (i, color) => (color === 'w' ? whiteWins[i] : 100 - whiteWins[i]);

  // The facts per move (drops first — 'miss' looks one move back).
  const facts = history.map((mv, i) => {
    const before = moverWin(i, mv.color);
    const after = moverWin(i + 1, mv.color);
    const runnerUp = second[i] ? (mv.color === 'w' ? winPct(second[i]) : 100 - winPct(second[i])) : null;
    return {
      before,
      after,
      drop: before - after,
      isBest: pvs[i][0] === mv.lan,
      legal: new Chess(mv.before).moves().length,
      inBook: false,
      gap: runnerUp === null ? null : before - runnerUp,
    };
  });

  // Book: contiguous from the start — once a move leaves theory, the rest of
  // the game is out of book even if it transposes back.
  const openings = []; // [{ ply, eco, name }] — every named position reached
  for (let i = 0; i < history.length; i++) {
    const hit = book.lookup(history[i].after);
    if (!hit.inBook) break;
    facts[i].inBook = true;
    if (hit.opening) openings.push({ ply: i + 1, ...hit.opening });
  }

  // The label.
  const moves = [];
  const counts = { w: {}, b: {} };
  for (const c of CLASSES) counts.w[c] = counts.b[c] = 0;

  for (let i = 0; i < history.length; i++) {
    const mv = history[i];
    const f = facts[i];
    const prev = i > 0 ? history[i - 1] : null;
    const prevFacts = i > 0 ? facts[i - 1] : null;

    let cls;
    let sacrifice = null;
    let punish = false;
    if (f.legal === 1) {
      cls = 'forced';
    } else if (f.inBook && f.drop < 10) {
      cls = 'book';
    } else {
      // 'best' is the engine's own move; anything else that lost nothing is
      // 'excellent' (a shallow-search tie, not a second "best").
      cls = f.isBest ? 'best' : byDrop(Math.max(0, f.drop));
      const inCheck = new Chess(mv.before).inCheck();

      if ((cls === 'best' || cls === 'excellent') && !inCheck && f.after >= 50 && f.before <= 95) {
        sacrifice = sacrificeOf(mv, prev);
        if (sacrifice) cls = 'brilliant';
      }

      if (cls === 'best' && f.isBest && f.gap !== null) {
        const recapture = !!(prev && prev.captured && mv.captured && prev.to === mv.to);
        const evasion = inCheck && f.legal <= 3;
        // Right after their mistake, where the mover stood before it.
        const punishes = !!prevFacts && prevFacts.drop >= 10 && f.after >= moverWin(i - 1, mv.color) + 5;
        if (f.gap >= 20) {
          const freeMaterial = !!mv.captured &&
            VALUE[mv.captured] - staticExchange(mv.after, mv.to, mv.color === 'w' ? 'b' : 'w') >= 2;
          if (!recapture && !freeMaterial && !evasion) cls = 'great';
        }
        // Taking back only counts when it wins more than they took.
        if (punishes && f.gap >= 10 && !evasion &&
            (!recapture || VALUE[mv.captured] > VALUE[prev.captured])) {
          cls = 'great';
          punish = true;
        }
      }

      if ((cls === 'mistake' || cls === 'blunder') && prevFacts && prevFacts.drop >= 5) {
        // Where the mover stood before the opponent's error, from their side.
        const beforeTheirError = moverWin(i - 1, mv.color);
        if (f.after >= beforeTheirError - 5) cls = 'miss';
      }
    }

    counts[mv.color][cls] += 1;
    const accuracy = moveAccuracy(f.before, f.after);
    moves.push({
      ply: i + 1,
      color: mv.color,
      san: mv.san,
      uci: mv.lan,
      fen: mv.after,
      eval: evals[i + 1], // position after the move, White's perspective
      best: pvs[i][0] || null, // what the engine wanted BEFORE the move (uci)
      bestSan: f.isBest ? mv.san : uciToSan(mv.before, pvs[i][0]),
      class: cls,
      accuracy: Math.round(accuracy * 10) / 10,
      rawAccuracy: accuracy,
      clock: clocks[i] !== undefined ? clocks[i] : null,
      ...(sacrifice ? { sacrifice: sacrifice.points, sacrificeSq: sacrifice.square } : {}),
      ...(punish ? { punish } : {}),
    });
  }

  const acc = gameAccuracy(whiteWins, moves);

  // Per-phase accuracy (plain mean; book and forced moves say nothing about
  // the player, so a phase that was all book reads as null).
  const phaseAcc = { w: {}, b: {} };
  for (const color of ['w', 'b']) {
    for (const ph of ['opening', 'middlegame', 'endgame']) phaseAcc[color][ph] = [];
  }
  moves.forEach((m, i) => {
    if (m.class === 'book' || m.class === 'forced') return;
    phaseAcc[m.color][phaseOf(history[i].before, m.ply)].push(m.rawAccuracy);
  });
  const meanOrNull = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  const phases = {};
  for (const [color, key] of [['w', 'white'], ['b', 'black']]) {
    phases[key] = Object.fromEntries(Object.entries(phaseAcc[color]).map(([ph, xs]) => [ph, meanOrNull(xs)]));
  }

  for (const m of moves) delete m.rawAccuracy;

  return {
    version: VERSION,
    startFen: history[0].before,
    evals, // positions.length entries — feeds the eval graph (index 0 = start)
    pvs, // per position: the engine's best line from it (uci), index-aligned with evals
    moves,
    accuracy: {
      white: Math.round(acc.w * 10) / 10,
      black: Math.round(acc.b * 10) / 10,
    },
    counts: { white: counts.w, black: counts.b },
    phases,
    openings,
  };
}

module.exports = { analyzeGame, winPct, sacrificeOf, VERSION, ERRORS };
