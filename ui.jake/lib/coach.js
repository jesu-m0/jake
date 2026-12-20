// Deterministic coach: turns an analyzed move into plain Spanish — what the
// move does, what goes wrong after it, and why the engine's move is better.
// No LLM anywhere. Three sources of truth, each doing what it's good at:
//
//   - the engine's VERDICT (class + evals) says how good or bad the move was;
//   - the engine's LINES (the best line from the position before, and the
//     opponent's best line after the move) say what concretely happens —
//     replayed with chess.js and settled into material ("pierde un caballo",
//     "gana la calidad") or mate;
//   - chess.js FACTS about the move itself (develops, castles, attacks two
//     pieces, defends a loose one, takes the centre…) explain quiet moves the
//     material arithmetic can't.
//
// The verdict gates every claim: we only say "pierde un caballo" when the
// engine already condemned the move and the size of the loss matches the size
// of the verdict, so a sound sacrifice is never "explained" as a blunder.
//
// Text marks moves as ⟦SAN⟧ (rendered with figurines by components/San.js)
// and the key words as **bold**. Works with v1 reviews (no stored lines: the
// best move and the opponent's best reply stand in for them).

import { Chess } from 'chess.js';
import { CLASS_META, ERROR_CLASSES, classifyDrop, moverWinPct } from './format';
import { VALUE, staticExchange, isHanging, sacrificeOf } from './see';
import { currentLang, joinAnd, t, tmap } from './i18n';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// Piece words with the forms the sentences need. Never color-coded.
export const PIECE = tmap({
  p: { el: 'el peón', un: 'un peón', pl: 'peones', name: 'peón' },
  n: { el: 'el caballo', un: 'un caballo', pl: 'caballos', name: 'caballo' },
  b: { el: 'el alfil', un: 'un alfil', pl: 'alfiles', name: 'alfil' },
  r: { el: 'la torre', un: 'una torre', pl: 'torres', name: 'torre' },
  q: { el: 'la dama', un: 'la dama', pl: 'damas', name: 'dama' },
  k: { el: 'el rey', un: 'el rey', pl: 'reyes', name: 'rey' },
});
const NUM = tmap(['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho']);

export const SIDE = tmap({ w: 'las blancas', b: 'las negras' });

// The phrases are built in the interface language, and a few callers need to
// know what kind of phrase they got: these read its first verb in either one.
const VERBS = {
  es: { gain: /^(gana|recupera)\b/, capture: /^captura\b/, you: [/^(gana|pierde|entrega|recupera)\b/, '$1s'] },
  en: { gain: /^wins\b/, capture: /^takes\b/, you: [/^(wins|loses|gives up)\b/, (m) => ({ wins: 'you win', loses: 'you lose', 'gives up': 'you give up' })[m]] },
};
const verbs = () => VERBS[currentLang()] || VERBS.es;
export const isGain = (phrase) => !!phrase && verbs().gain.test(phrase);
export const isCapture = (fact) => verbs().capture.test(fact);
// "gana un alfil" → "ganas un alfil" / "wins a bishop" → "you win a bishop":
// the impersonal phrase, said to the user.
export const toYou = (phrase) => (phrase ? phrase.replace(...verbs().you) : phrase);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const mark = (san) => `⟦${san}⟧`;

// ── board helpers ────────────────────────────────────────────────────────────

function tryUci(chess, uci) {
  if (!uci) return null;
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

// Replay a line of UCI moves from `fen` (stops at the first one that doesn't
// apply). Returns the steps with what each move captured.
export function playLine(fen, ucis, max = 12) {
  const steps = [];
  let c;
  try {
    c = new Chess(fen);
  } catch {
    return steps;
  }
  for (const uci of (ucis || []).slice(0, max)) {
    const mv = tryUci(c, uci);
    if (!mv) break;
    steps.push({
      uci,
      san: mv.san,
      color: mv.color,
      piece: mv.piece,
      captured: mv.captured || null,
      promotion: mv.promotion || null,
      to: mv.to,
      check: /[+#]$/.test(mv.san),
      mate: mv.san.endsWith('#'),
      fen: c.fen(),
    });
  }
  return steps;
}

// Material outcome of a line for `side`, at the point where the forcing part
// is over: the first quiet move (no capture, no check) that isn't answering a
// capture, from the third ply on. A line cut right after a capture assumes the
// recapture when one is legal — engine lines often stop mid-trade. `prevCap`
// ({ to, captured }) is the capture the opponent JUST made: a line that starts
// by taking back on that square is a recapture, not a win.
function settle(steps, side, prevCap = null) {
  let end = steps.length;
  for (let j = 2; j < steps.length; j++) {
    if (!steps[j].captured && !steps[j].check && !steps[j - 1].captured) {
      end = j;
      break;
    }
  }
  const gained = [];
  const lost = [];
  let mate = null;
  if (prevCap && steps[0]?.captured && steps[0].to === prevCap.to) lost.push(prevCap.captured);
  for (const s of steps.slice(0, end)) {
    if (s.captured) (s.color === side ? gained : lost).push(s.captured);
    if (s.promotion) (s.color === side ? gained : lost).push(`+${s.promotion}`);
    if (s.mate) mate = s.color;
  }
  const last = steps[end - 1];
  if (last && last.captured && !last.mate && VAL[last.piece] > 0) {
    const c = new Chess(last.fen);
    if (c.moves({ verbose: true }).some((m) => m.to === last.to && m.captured)) {
      (last.color === side ? lost : gained).push(last.piece);
    }
  }
  const value = (xs) => xs.reduce((a, x) => a + (x.startsWith?.('+') ? VAL[x[1]] - 1 : VAL[x]), 0);
  return { gained, lost, net: value(gained) - value(lost), mate, plies: end };
}

// "un caballo", "dos peones", "una torre y un peón".
function listPieces(types) {
  const counts = {};
  for (const x of types) counts[x] = (counts[x] || 0) + 1;
  const parts = Object.entries(counts)
    .sort((a, b) => VAL[b[0]] - VAL[a[0]])
    .map(([x, n]) => (n === 1 ? PIECE[x].un : t('{n} {pieces}', { n: NUM[n] || n, pieces: PIECE[x].pl })));
  return joinAnd(parts);
}

// The material sentence for a settled line, impersonal ("gana…", "pierde…").
// Also the verdict of the exchange card (components/ExchangeCard.js).
export function materialPhrase({ gained, lost }) {
  const g = gained.filter((x) => !x.startsWith('+')).sort((a, b) => VAL[b] - VAL[a]);
  const l = lost.filter((x) => !x.startsWith('+')).sort((a, b) => VAL[b] - VAL[a]);
  // Cancel equal trades (a knight for a bishop is a trade).
  for (let i = g.length - 1; i >= 0; i--) {
    const j = l.findIndex((x) => VAL[x] === VAL[g[i]]);
    if (j >= 0) {
      g.splice(i, 1);
      l.splice(j, 1);
    }
  }
  if (!g.length && !l.length) return null;
  // A long ledger reads worse than its sum: count points (peón 1, pieza 3,
  // torre 5, dama 9 — the scale every beginner book uses).
  if (new Set(g).size + new Set(l).size > 3) {
    const net = g.reduce((a, x) => a + VAL[x], 0) - l.reduce((a, x) => a + VAL[x], 0);
    if (net === 0) return null;
    return net > 0 ? t('gana material ({n} puntos)', { n: net }) : t('pierde material ({n} puntos)', { n: -net });
  }
  const minor = (xs) => xs.length === 1 && (xs[0] === 'n' || xs[0] === 'b');
  if (g.length === 1 && g[0] === 'r' && minor(l)) return t('gana la calidad (una torre por una pieza menor)');
  if (l.length === 1 && l[0] === 'r' && minor(g)) return t('pierde la calidad (una torre por una pieza menor)');
  if (!l.length) return t('gana {what}', { what: listPieces(g) });
  if (!g.length) return t('pierde {what}', { what: listPieces(l) });
  const net = g.reduce((a, x) => a + VAL[x], 0) - l.reduce((a, x) => a + VAL[x], 0);
  return net >= 0
    ? t('gana {what} a cambio de {given}', { what: listPieces(g), given: listPieces(l) })
    : t('entrega {what} a cambio de {got}', { what: listPieces(l), got: listPieces(g) });
}

// A gain right after the opponent captured something: the part that only
// wins it back is "recupera", the rest is the real gain.
function gainPhrase(s, prevCap) {
  if (!prevCap || s.net < 1) return materialPhrase(s);
  const i = s.gained.findIndex((x) => VAL[x] === VAL[prevCap.captured]);
  if (i < 0) return materialPhrase(s);
  const back = s.gained[i] === prevCap.captured ? t('recupera {piece}', { piece: PIECE[prevCap.captured].el }) : t('recupera la pieza');
  const rest = materialPhrase({ gained: s.gained.filter((_, j) => j !== i), lost: s.lost });
  return rest ? joinAnd([back, rest]) : back;
}

// ── what a move does (quiet-move facts) ─────────────────────────────────────

const pieceOn = (type, sq) => (type === 'k' || type === 'q' ? PIECE[type].el : t('{piece} de {sq}', { piece: PIECE[type].el, sq }));

function isPassed(chess, sq, color) {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]);
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type !== 'p' || cell.color === color) continue;
      const cf = cell.square.charCodeAt(0) - 97;
      const cr = Number(cell.square[1]);
      if (Math.abs(cf - f) <= 1 && (color === 'w' ? cr > r : cr < r)) return false;
    }
  }
  return true;
}

// Up to two short facts about a move, most important first:
// "da jaque", "ataca a la vez el rey y la torre", "desarrolla el caballo"…
export function moveFacts(fenBefore, uci, ply = 99, prevCap = null) {
  let before;
  try {
    before = new Chess(fenBefore);
  } catch {
    return [];
  }
  const mv = tryUci(new Chess(fenBefore), uci);
  if (!mv) return [];
  const after = new Chess(mv.after);
  const me = mv.color;
  const them = me === 'w' ? 'b' : 'w';
  const out = [];

  if (after.isCheckmate()) return [t('da jaque mate')];
  if (after.isStalemate()) return [t('ahoga al rey: tablas')];

  if (mv.san.startsWith('O-O')) out.push(t('enroca y pone el rey a salvo'));
  if (mv.promotion) out.push(t('corona {piece}', { piece: mv.promotion === 'q' ? t('una dama') : PIECE[mv.promotion].un }));

  if (mv.captured && prevCap && prevCap.to === mv.to) {
    out.push(PIECE[prevCap.captured] ? t('recupera {piece}', { piece: PIECE[prevCap.captured].el }) : t('recupera la pieza'));
  } else if (mv.captured) {
    const recapture = after.moves({ verbose: true }).some((m) => m.to === mv.to && m.captured);
    if (VAL[mv.captured] === VAL[mv.piece] && recapture) {
      out.push(mv.piece === mv.captured ? t('cambia {pieces}', { pieces: PIECE[mv.piece].pl }) : t('cambia piezas'));
    } else {
      out.push(t('captura {piece}', { piece: pieceOn(mv.captured, mv.to) }));
    }
  }

  // Targets the moved piece now hits (that it didn't before): a fork when two
  // are worth taking, a threat when one is.
  const targets = [];
  for (const row of after.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== them) continue;
      if (!after.attackers(cell.square, me).includes(mv.to)) continue;
      const worth = cell.type === 'k' || VALUE[cell.type] > VALUE[mv.piece] ||
        staticExchange(mv.after, cell.square, me) > 0;
      if (worth) targets.push(cell);
    }
  }
  targets.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  const check = /[+#]$/.test(mv.san);
  // A piece that is about to be taken doesn't threaten anything.
  if (mv.piece !== 'k' && isHanging(mv.after, mv.to)) targets.length = 0;
  if (targets.length >= 2) {
    out.push(t('ataca a la vez {a} y {b}', { a: pieceOn(targets[0].type, targets[0].square), b: pieceOn(targets[1].type, targets[1].square) }));
  } else if (check) {
    out.push(t('da jaque'));
  } else if (targets.length === 1 && !mv.captured) {
    out.push(t('amenaza {piece}', { piece: pieceOn(targets[0].type, targets[0].square) }));
  }

  // Safety: the moved piece was loose and isn't any more / it covers a loose one.
  // (A recapture already says it all.)
  if (mv.captured) {
    // the capture is the point; "safety" talk would only muddle it
  } else if (mv.piece !== 'k' && isHanging(fenBefore, mv.from) && !isHanging(mv.after, mv.to)) {
    out.push(t('pone a salvo {piece}', { piece: PIECE[mv.piece].el }));
  } else {
    let defended = false;
    for (const row of before.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== me || cell.square === mv.from || cell.type === 'k') continue;
        if (isHanging(fenBefore, cell.square) && !isHanging(mv.after, cell.square)) {
          out.push(t('defiende {piece}', { piece: pieceOn(cell.type, cell.square) }));
          defended = true;
          break;
        }
      }
      if (defended) break;
    }
  }

  const backRank = me === 'w' ? '1' : '8';
  if (ply <= 24 && (mv.piece === 'n' || mv.piece === 'b') && mv.from[1] === backRank && !mv.captured) {
    out.push(t('desarrolla {piece}', { piece: PIECE[mv.piece].el }));
  }
  if (ply <= 16 && mv.piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(mv.to) && !mv.captured) {
    out.push(t('ocupa el centro'));
  }
  if (mv.piece === 'r' && !mv.captured) {
    const file = mv.to[0];
    const pawns = after.board().flat().filter((c) => c && c.type === 'p' && c.square[0] === file);
    if (pawns.length === 0) out.push(t('lleva la torre a una columna abierta'));
  }
  if (mv.piece === 'p' && ply > 20 && !mv.promotion && isPassed(after, mv.to, me)) {
    out.push(t('empuja el peón pasado'));
  }

  return [...new Set(out)].slice(0, 2);
}

// What a candidate move's engine line comes to: the material once the forcing
// part is over (`net` in points, and the sentence, impersonal: "gana…",
// "pierde…") and the facts of the move itself. Jugar's «Ver las mejores» hint
// reads it for each of the engine's top moves and decides what to say.
export function lineOutcome(fen, pv, ply = 99, prevCap = null) {
  const steps = playLine(fen, pv);
  if (!steps.length) return null;
  const s = settle(steps, steps[0].color, prevCap);
  return { net: s.net, material: s.net !== 0 ? materialPhrase(s) : null, facts: moveFacts(fen, pv[0], ply, prevCap) };
}

// The review's class for one of the engine's top moves (rank `i`, 0 = the
// engine's own), with api.jake core/analyze.js's rules minus the three that
// need the whole game (book, miss, and great as the punishment of their
// mistake): best / excellent / good / inaccuracy / mistake / blunder by the
// win% drop against the best line, forced with one legal move, and on top
// 'brilliant' (best or excellent AND a real piece sacrifice — see.js
// sacrificeOf, here without the position before their move —, not out of
// check, the position still good and not already won) and 'great' (the
// engine move when the runner-up is ≥ 20 win% worse, except the obvious:
// recaptures, free material, getting out of check with few moves). Win% are
// the mover's: `before` the best line's, `after` this one's, `gap` best minus
// runner-up (null with a single line). `prevCap`: their last capture.
export function pickClass({ fen, uci, i, before, after, gap = null, prevCap = null }) {
  let c;
  try {
    c = new Chess(fen);
  } catch {
    return null;
  }
  const legal = c.moves().length;
  const inCheck = c.inCheck();
  const mv = tryUci(c, uci);
  if (!mv) return null;
  if (legal === 1) return 'forced';
  let cls = i === 0 ? 'best' : classifyDrop(before - after, false);
  if ((cls === 'best' || cls === 'excellent') && !inCheck && after >= 50 && before <= 95 && sacrificeOf(fen, uci)) {
    cls = 'brilliant';
  }
  if (cls === 'best' && gap !== null && gap >= 20) {
    const recapture = !!(prevCap && mv.captured && prevCap.to === mv.to);
    const freeMaterial = !!mv.captured && VALUE[mv.captured] - staticExchange(mv.after, mv.to, mv.color === 'w' ? 'b' : 'w') >= 2;
    const evasion = inCheck && legal <= 3;
    if (!recapture && !freeMaterial && !evasion) cls = 'great';
  }
  return cls;
}

// Two facts in one sentence, with a comma when the first already has an "and".
export function joinFacts(facts) {
  if (facts.length < 2) return facts[0];
  const v = { a: facts[0], b: facts[1] };
  return facts[0].includes(t('{a} y {b}', { a: '', b: '' })) ? t('{a}, y {b}', v) : t('{a} y {b}', v);
}

// ── standing in words ───────────────────────────────────────────────────────

function standing(pct) {
  if (pct >= 90) return t('una posición ganadora');
  if (pct >= 65) return t('ventaja');
  if (pct > 35) return t('igualdad');
  if (pct > 10) return t('desventaja');
  return t('una posición perdida');
}

// ── main ─────────────────────────────────────────────────────────────────────

// Explain one analyzed move.
//   fenBefore    — position the move was played FROM
//   move         — { color, class, san, uci, best, bestSan, sacrifice?,
//                    sacrificeSq? (the piece offered), punish? (a 'great' that
//                    punishes the opponent's mistake) }
//   evalBefore   — eval of fenBefore ({ cp, mate }, White's perspective)
//   evalAfter    — eval after the move
//   bestPv       — engine best line from fenBefore (uci[]) — v2 reviews
//   replyPv      — engine best line from the position after (the opponent's)
//   opponentBest — v1 fallback for replyPv[0]
//   opening      — { eco, name } at this ply, for book moves
//   prevMove     — the move before: { san, to, captured } ('miss' names it;
//                  a capture there makes taking back a recapture, not a win)
//   ply          — 1-based
//   you          — true: the user's move · false: the opponent's · null: unknown
//
// Returns { cls, title, body: [sentences], better, followUp, pct } or null.
//   better    — { san, text, line: { fen, pv } }  the engine move and why
//   followUp  — { fen, pv, label }  the line worth watching on the board: what
//               the opponent does after a bad move, or how a good one goes on
export function explainMove(input) {
  if (!input?.move?.class) return null;
  try {
    return explain(input);
  } catch {
    return null; // a malformed FEN/uci must never break the review
  }
}

// Who the sentences talk to: `you` = the move is the user's (true), the
// opponent's (false), or unknown (null — imports without a known color).
function voice(you, me) {
  if (you === true) {
    return {
      went: (a, b) => t('Pasas de {a} a {b}.', { a, b }),
      odds: (a, b) => t('Tus opciones de ganar caen del {a} % al {b} %.', { a, b }),
      reply: (san, then) => (then
        ? t('el rival responde {san} y captura con {then}', { san: mark(san), then: mark(then) })
        : t('el rival responde {san}', { san: mark(san) })),
      miss: (san) => t('El rival acababa de fallar con {san} y aquí podías castigarlo.', { san: mark(san) }),
      punish: (san) => t('El rival acababa de fallar con {san} y esta es **la jugada que lo castiga**: cualquier otra dejaba escapar buena parte de lo que te regaló.', { san: mark(san) }),
    };
  }
  if (you === false) {
    return {
      went: (a, b) => t('El rival pasa de {a} a {b}.', { a, b }),
      odds: (a, b) => t('Las opciones del rival caen del {a} % al {b} %.', { a, b }),
      reply: (san, then) => (then
        ? t('puedes responder {san} y capturar con {then}', { san: mark(san), then: mark(then) })
        : t('puedes responder {san}', { san: mark(san) })),
      miss: (san) => t('Acababas de fallar con {san} y el rival no lo aprovecha.', { san: mark(san) }),
      punish: (san) => t('Acababas de fallar con {san} y el rival encuentra **la jugada que lo castiga**.', { san: mark(san) }),
    };
  }
  return {
    went: (a, b) => t('{side} pasan de {a} a {b}.', { side: cap(SIDE[me]), a, b }),
    odds: (a, b) => t('Las opciones de {side} caen del {a} % al {b} %.', { side: SIDE[me], a, b }),
    reply: (san, then) => (then
      ? t('la respuesta es {san} y luego {then}', { san: mark(san), then: mark(then) })
      : t('la respuesta es {san}', { san: mark(san) })),
    miss: (san) => t('Tras el fallo {san} había que castigarlo.', { san: mark(san) }),
    punish: (san) => t('Tras el fallo {san}, esta es **la jugada que lo castiga**: cualquier otra lo dejaba escapar.', { san: mark(san) }),
  };
}

function explain({ fenBefore, move, evalBefore, evalAfter, bestPv, replyPv, opponentBest, opening, prevMove, ply, you = null }) {
  const cls = move.class;
  const me = move.color;
  const them = me === 'w' ? 'b' : 'w';
  const meta = CLASS_META[cls];
  const p = ply ?? move.ply ?? 99;
  const pctBefore = Math.round(moverWinPct(evalBefore, me));
  const pctAfter = Math.round(moverWinPct(evalAfter, me));

  const best = bestPv?.length ? bestPv : move.best ? [move.best] : [];
  const reply = replyPv?.length ? replyPv : opponentBest ? [opponentBest] : [];
  const playedUci = move.uci || null;
  const fenAfter = move.fen || (playedUci ? playLine(fenBefore, [playedUci])[0]?.fen : null);

  const v = voice(you, me);
  // The capture the opponent just made (a line taking back there is a recapture).
  const prevCap = prevMove?.captured && prevMove?.to ? { to: prevMove.to, captured: prevMove.captured } : null;

  const title = `${mark(move.san)} ${meta.phrase}.`;
  const body = [];
  const out = { cls, title, body, better: null, followUp: null, pct: { before: pctBefore, after: pctAfter } };

  const mateIn = (ev) => (ev?.mate != null && Math.abs(ev.mate) >= 1 ? Math.abs(ev.mate) : null);
  const mateFor = (ev, color) => ev?.mate != null && (color === 'w' ? ev.mate > 0 : ev.mate < 0);

  // ── checkmate on the board
  const afterBoard = fenAfter ? new Chess(fenAfter) : null;
  if (afterBoard?.isCheckmate()) {
    out.title = t('{san} es jaque mate.', { san: mark(move.san) });
    body.push(t('Fin de la partida.'));
    return out;
  }

  if (cls === 'book') {
    body.push(opening?.name ? t('Sigue la teoría: **{name}**.', { name: opening.name }) : t('Sigue la teoría de aperturas.'));
    return out;
  }
  if (cls === 'forced') {
    out.title = t('{san} era la única jugada legal.', { san: mark(move.san) });
    return out;
  }

  // The engine's alternative, with its reason (used by every non-best move).
  function betterBox(playedNet) {
    if (!best.length || best[0] === playedUci) return null;
    const steps = playLine(fenBefore, best);
    if (!steps.length) return null;
    const san = steps[0].san;
    let reason = null;
    const m = mateIn(evalBefore);
    if (m && mateFor(evalBefore, me)) {
      reason = m === 1 ? t('da jaque mate') : t('da mate en {n}', { n: m });
    } else {
      const s = settle(steps, me, prevCap);
      const phrase = s.net >= 1 && s.net > (playedNet ?? 0) ? gainPhrase(s, prevCap) : null;
      if (isGain(phrase)) reason = phrase;
    }
    if (!reason) {
      const facts = moveFacts(fenBefore, best[0], p, prevCap);
      const playedFacts = playedUci ? moveFacts(fenBefore, playedUci, p, prevCap) : [];
      if (facts.length && facts.every((f) => playedFacts.includes(f))) {
        reason = t('{facts}, pero con más precisión', { facts: joinFacts(facts) });
      } else if (facts.length) {
        reason = joinFacts(facts);
      }
    }
    if (!reason) {
      reason = pctBefore >= 65 ? t('mantiene la ventaja') : pctBefore > 35 ? t('mantiene el equilibrio') : t('resiste mejor');
    }
    return { san, text: t('La mejor era {san}: {reason}.', { san: mark(san), reason }), reason, line: { fen: fenBefore, pv: best } };
  }

  // ── good moves: what they do
  if (!ERROR_CLASSES.has(cls)) {
    if (cls === 'brilliant') {
      // The piece offered: the one moved, or one it leaves behind.
      const moved = playLine(fenBefore, [playedUci])[0];
      const sq = move.sacrificeSq || sacrificeOf(fenBefore, playedUci)?.square;
      const left = sq && moved && sq !== moved.to && fenAfter ? new Chess(fenAfter).get(sq) : null;
      body.push(left
        ? t('Ofrece {piece} de {sq} a propósito, y aun así es la mejor jugada: **un sacrificio que funciona**.', { piece: PIECE[left.type].el, sq })
        : t('Entrega {piece} a propósito, y aun así es la mejor jugada: **un sacrificio que funciona**.', { piece: PIECE[moved?.piece || 'n'].el }));
    } else if (cls === 'great') {
      body.push(move.punish && prevMove?.san
        ? v.punish(prevMove.san)
        : t('Era **la única jugada buena**: cualquier otra cedía buena parte de la ventaja.'));
    }
    const facts = playedUci ? moveFacts(fenBefore, playedUci, p, prevCap) : [];
    if (cls === 'best' || cls === 'great' || cls === 'brilliant') {
      // The best line itself is the played move's follow-up.
      const s = settle(playLine(fenBefore, best), me, prevCap);
      const m = mateIn(evalBefore);
      if (m && mateFor(evalBefore, me) && m > 1) body.push(t('Lleva a un mate en {n}.', { n: m }));
      else if (s.net >= 1 && isGain(gainPhrase(s, prevCap))) body.push(`${cap(gainPhrase(s, prevCap))}.`);
      else if (facts.length) body.push(`${cap(joinFacts(facts))}.`);
      else if (cls === 'best') body.push(pctAfter >= 65 ? t('Mantiene la ventaja.') : pctAfter > 35 ? t('Mantiene el equilibrio.') : t('Es lo que mejor resiste.'));
      if (best.length > 1) out.followUp = { fen: fenBefore, pv: best, label: t('Ver cómo sigue') };
    } else {
      if (facts.length) body.push(`${cap(joinFacts(facts))}.`);
      const b = betterBox(null);
      if (b) {
        out.better = b;
        if (cls === 'excellent') b.text = t('La del motor era {san}, casi igual de buena.', { san: mark(b.san) });
      }
    }
    return out;
  }

  // ── errors: what goes wrong, then what was better
  const playedSteps = playedUci ? playLine(fenBefore, [playedUci, ...reply]) : [];
  const ps = settle(playedSteps, me, prevCap);
  if (reply.length) out.followUp = { fen: fenBefore, pv: [playedUci, ...reply], label: t('Ver la respuesta') };

  const replySan = playedSteps[1]?.san;
  // The loss named must match the verdict: a blunder isn't "explained" by a
  // pawn (unless a piece went for pawns), an inaccuracy by a rook.
  const pieceLost = ps.lost.some((x) => ['n', 'b', 'r', 'q'].includes(x)) &&
    !ps.gained.some((x) => ['n', 'b', 'r', 'q'].includes(x));
  const lossOk = cls === 'blunder' || cls === 'miss'
    ? ps.net <= -2 || (ps.net <= -1 && pieceLost)
    : cls === 'inaccuracy' ? ps.net <= -1 && ps.net >= -3 : ps.net <= -1;
  let said = false;

  if (afterBoard?.isStalemate()) {
    body.push(t('Ahoga al rey rival: no le quedan jugadas y la partida acaba en **tablas**.'));
    said = true;
  } else if (mateFor(evalAfter, them) && !mateFor(evalBefore, them) && mateIn(evalAfter)) {
    const n = mateIn(evalAfter);
    body.push(n === 1
      ? replySan ? t('Permite **jaque mate**: {reply}.', { reply: v.reply(replySan) }) : t('Permite **jaque mate**.')
      : replySan ? t('Permite **jaque mate en {n}**, empezando por {san}.', { n, san: mark(replySan) }) : t('Permite **jaque mate en {n}**.', { n }));
    said = true;
  } else if (mateFor(evalBefore, me) && !mateFor(evalAfter, me) && mateIn(evalBefore)) {
    const n = mateIn(evalBefore);
    body.push(n === 1 ? t('Había **jaque mate en una** y se escapa.') : t('Había **mate en {n}** y se escapa.', { n }));
    said = true;
  } else if (lossOk) {
    const phrase = materialPhrase(ps);
    if (phrase) {
      // The opponent's first capture in the line, when it isn't the reply itself.
      const hit = playedSteps.slice(1, ps.plies).find((st) => st.color === them && st.captured);
      const then = hit && hit !== playedSteps[1] ? hit.san : null;
      body.push(`${cap(phrase)}${replySan ? `: ${v.reply(replySan, then)}` : ''}.`);
      said = true;
    }
  }

  if (cls === 'miss' && prevMove?.san) body.unshift(v.miss(prevMove.san));

  if (!said && standing(pctBefore) !== standing(pctAfter)) {
    body.push(v.went(standing(pctBefore), standing(pctAfter)));
  }
  if (pctBefore - pctAfter >= 5) body.push(v.odds(pctBefore, pctAfter));

  out.better = betterBox(ps.net);
  return out;
}

// A move the user tries on the board, judged against the stored best line:
// same thresholds as the backend, explained with the same machinery.
//   fenBefore, uci            — the try
//   evalBefore, bestPv        — what the position held (stored review or live engine)
//   evalAfter, replyPv        — the live engine on the position after the try
//   cls                       — the class, when the caller already has it (Jugar's
//                               «Ver las mejores» named it: pickClass)
export function explainTry({ fenBefore, uci, evalBefore, bestPv, evalAfter, replyPv, ply, prevMove, you = null, cls: given = null }) {
  const steps = playLine(fenBefore, [uci]);
  if (!steps.length) return null;
  const s = steps[0];
  const isBest = bestPv?.[0] === uci;
  const drop = moverWinPct(evalBefore, s.color) - moverWinPct(evalAfter, s.color);
  const cls = given || classifyDrop(drop, isBest);
  return explainMove({
    fenBefore,
    move: { color: s.color, class: cls, san: s.san, uci, best: bestPv?.[0] || null, fen: s.fen },
    evalBefore,
    evalAfter,
    bestPv,
    replyPv,
    ply,
    prevMove,
    you,
  });
}
