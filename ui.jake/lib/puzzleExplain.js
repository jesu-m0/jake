// Why a puzzle's solution works, in plain Spanish — the same deterministic
// toolbox as the review coach (lib/coach.js), no engine and no LLM: replay the
// line with chess.js, say what the first move does (moveFacts), how it ends
// (mate, or the material balance of the whole line, the opponent's setup move
// included) and what the theme is.

import { Chess } from 'chess.js';
import { joinFacts, materialPhrase, moveFacts, playLine, toYou } from './coach';
import { t } from './i18n';
import { themeLine } from './puzzleTalk';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// Ply number (1-based) of the side to move in `fen`, for move numbering.
export function plyOf(fen) {
  const [, side, , , , full] = fen.split(' ');
  return (Number(full) - 1) * 2 + (side === 'w' ? 1 : 2);
}

// The position the solver faces, after the opponent's setup move.
export function puzzleStart(puzzle) {
  const setup = playLine(puzzle.fen, [puzzle.moves[0]])[0];
  return setup ? { fen: setup.fen, setup } : null;
}

export function explainSolution(puzzle) {
  try {
    const start = puzzleStart(puzzle);
    if (!start) return null;
    const steps = playLine(start.fen, puzzle.moves.slice(1), 30);
    if (!steps.length) return null;
    const me = steps[0].color;
    const mine = steps.filter((s) => s.color === me);
    const last = steps[steps.length - 1];
    const text = [];

    // What the first move does (skipped for a one-move mate: "da jaque mate"
    // would just repeat the next sentence).
    const facts = moveFacts(start.fen, steps[0].uci, 99, start.setup.captured ? { to: start.setup.to, captured: start.setup.captured } : null);
    const firstIsMate = steps.length === 1 && last.mate;
    if (!firstIsMate && facts.length) {
      text.push(`⟦${steps[0].san}⟧ ${joinFacts(facts)}.`);
    }

    if (last.mate) {
      text.push(mine.length === 1 ? t('{san} es **jaque mate**.', { san: `⟦${last.san}⟧` }) : t('Y al final, {san}: **mate en {n}**.', { san: `⟦${last.san}⟧`, n: mine.length }));
    } else {
      // Material over the whole line. The setup move counts: if the opponent
      // just took something and you take back, that's getting it back, not a win.
      const gained = [];
      const lost = [];
      if (start.setup.captured) lost.push(start.setup.captured);
      let promoted = null;
      for (const s of steps) {
        if (s.captured) (s.color === me ? gained : lost).push(s.captured);
        if (s.promotion && s.color === me) promoted = s.promotion;
      }
      // A line that stops on a capture which can be taken back.
      if (last.captured && VAL[last.piece] > 0) {
        const c = new Chess(last.fen);
        if (c.moves({ verbose: true }).some((m) => m.to === last.to && m.captured)) {
          (last.color === me ? lost : gained).push(last.piece);
        }
      }
      const phrase = materialPhrase({ gained, lost });
      const promo = promoted ? (promoted === 'q' ? t('coronas una dama') : t('coronas el peón')) : null;
      const end = phrase && promo ? t('{a} y {b}', { a: toYou(phrase), b: promo }) : phrase ? toYou(phrase) : promo;
      if (end) text.push(t('Al final {what}.', { what: end }));
      else if (puzzle.themes.includes('equality') || puzzle.themes.includes('defensiveMove')) text.push(t('Con eso salvas la posición.'));
    }

    const theme = themeLine(puzzle.themes);
    return { text, theme, sans: steps.map((s) => s.san), steps, startPly: plyOf(start.fen) };
  } catch {
    return null; // a malformed puzzle must never break the screen
  }
}
