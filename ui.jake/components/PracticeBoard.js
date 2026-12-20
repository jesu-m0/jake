'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { explainTry, playLine } from '@/lib/coach';
import { classColor, moverWinPct } from '@/lib/format';
import { t, tmap } from '@/lib/i18n';
import { Board } from './Board';
import { CoachCard } from './CoachCard';

// "Find the best move" on a real position from the user's own games. The board
// starts where the mistake was about to happen. The engine's move solves it at
// once; any other move is judged by the live engine — one that's just as good
// (≤ 2 win% worse) also counts, a worse one is explained by the coach (what it
// allows, what it loses) and the board resets for another go.
//
// `strict` (the timed rush) skips the engine: only the stored best move counts.

const PIECE_HINT = tmap({ p: 'un peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey' });

// puzzle: { fenBefore, bestUci, bestSan, playedSan, color, evalBefore }
// coachWhy: explainMove() of the game move — shown once the puzzle is done
// onDone(status: 'solved' | 'revealed') — fires once per puzzle
export function PracticeBoard({ puzzle, coachWhy, onDone, footer, strict = false }) {
  const [status, setStatus] = useState('trying'); // trying | checking | wrong | solved | revealed
  const [attempt, setAttempt] = useState(null); // { uci, san, fen, cls? }
  const [verdict, setVerdict] = useState(null);
  const [tries, setTries] = useState(0);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    setStatus('trying');
    setAttempt(null);
    setVerdict(null);
    setTries(0);
    setHint(false);
  }, [puzzle.fenBefore, puzzle.bestUci]);

  const done = status === 'solved' || status === 'revealed';
  const color = puzzle.color;
  const side = color === 'w' ? 'blancas' : 'negras';

  async function onMove(uci) {
    if (status !== 'trying' && status !== 'wrong') return false;
    const step = playLine(puzzle.fenBefore, [uci])[0];
    if (!step) return false;
    const isBest = uci === puzzle.bestUci || step.san === puzzle.bestSan;
    setAttempt({ uci, san: step.san, fen: step.fen });
    setVerdict(null);
    if (isBest) {
      setStatus('solved');
      setAttempt({ uci, san: step.san, fen: step.fen, cls: 'best' });
      onDone?.('solved');
      return true;
    }
    if (strict) {
      setStatus('wrong');
      setTries((n) => n + 1);
      onDone?.('failed');
      return true;
    }
    setStatus('checking');
    try {
      const r = await api('/analysis/position', { method: 'POST', body: { fen: step.fen, multipv: 1, movetimeMs: 700 } });
      const l = r.lines?.[0];
      const evalAfter = r.end
        ? (r.end.reason === 'checkmate' ? { cp: null, mate: r.end.winner === 'w' ? 0.5 : -0.5 } : { cp: 0, mate: null })
        : { cp: l?.cp ?? 0, mate: l?.mate ?? null };
      const drop = moverWinPct(puzzle.evalBefore, color) - moverWinPct(evalAfter, color);
      if (drop < 2) {
        setStatus('solved');
        setAttempt({ uci, san: step.san, fen: step.fen, cls: 'excellent' });
        onDone?.('solved');
        return true;
      }
      const why = explainTry({
        fenBefore: puzzle.fenBefore,
        uci,
        evalBefore: puzzle.evalBefore,
        bestPv: [puzzle.bestUci],
        evalAfter,
        replyPv: l?.pv || (l?.uci ? [l.uci] : []),
        you: true,
      });
      setVerdict(why);
      setAttempt({ uci, san: step.san, fen: step.fen, cls: why?.cls || 'mistake' });
      setStatus('wrong');
      setTries((n) => n + 1);
    } catch {
      setStatus('wrong');
      setTries((n) => n + 1);
    }
    return true;
  }

  function again() {
    setAttempt(null);
    setVerdict(null);
    setStatus('trying');
  }

  function reveal() {
    const step = playLine(puzzle.fenBefore, [puzzle.bestUci])[0];
    setAttempt(step ? { uci: puzzle.bestUci, san: step.san, fen: step.fen, cls: 'best' } : null);
    setStatus('revealed');
    onDone?.('revealed');
  }

  const fen = attempt?.fen || puzzle.fenBefore;
  const pieceSq = puzzle.bestUci.slice(0, 2);
  const hintPiece = playLine(puzzle.fenBefore, [puzzle.bestUci])[0]?.piece;
  const squareStyles = hint && !done && !attempt ? { [pieceSq]: { boxShadow: 'inset 0 0 0 4px rgba(242, 201, 76, 0.95)' } } : null;

  const playedNote = puzzle.playedSan
    ? [t('En la partida jugaste ⟦{san}⟧.', { san: puzzle.playedSan }), coachWhy?.body?.[0]].filter(Boolean).join(' ')
    : null;
  let card;
  if (status === 'checking') {
    card = <CoachCard icon="search" title={t('Stockfish está mirando tu jugada…')} />;
  } else if (status === 'solved') {
    card = (
      <CoachCard
        cls={attempt?.cls || 'best'}
        title={attempt?.cls === 'best' ? t('¡Bien visto! ⟦{san}⟧ es la mejor jugada.', { san: attempt.san }) : t('¡Bien! ⟦{san}⟧ también funciona (la del motor era ⟦{best}⟧).', { san: attempt?.san, best: puzzle.bestSan })}
        body={[
          playedNote,
        ]}
      >
        {footer && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{footer}</div>}
      </CoachCard>
    );
  } else if (status === 'revealed') {
    card = (
      <CoachCard
        cls="best"
        title={t('La solución: ⟦{san}⟧', { san: puzzle.bestSan })}
        body={[
          coachWhy?.better?.reason ? `${coachWhy.better.reason[0].toUpperCase()}${coachWhy.better.reason.slice(1)}.` : null,
          playedNote,
        ]}
      >
        {footer && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{footer}</div>}
      </CoachCard>
    );
  } else if (status === 'wrong') {
    card = (
      <CoachCard
        cls={attempt?.cls}
        title={verdict?.title || (attempt ? t('⟦{san}⟧ no es la buena.', { san: attempt.san }) : t('No es esa.'))}
        body={[
          attempt?.san === puzzle.playedSan ? t('Esa es justo la que jugaste en la partida.') : null,
          ...(verdict?.body || []),
        ]}
        actions={strict ? [] : [
          { label: t('Otra vez'), icon: 'retry', primary: true, onClick: again },
          !hint && tries >= 1 && { label: t('Pista'), icon: 'bulb', onClick: () => { setHint(true); again(); } },
          { label: t('Ver solución'), icon: 'eye', onClick: reveal },
        ]}
      />
    );
  } else {
    card = (
      <CoachCard
        icon="target"
        title={side === 'blancas' ? t('Mueven las blancas: encuentra la mejor jugada') : t('Mueven las negras: encuentra la mejor jugada')}
        body={[
          hint ? t('Pista: mueve **{piece}**.', { piece: PIECE_HINT[hintPiece] || t('otra pieza') }) : t('Piensa en jaques, capturas y piezas sin defensa.'),
        ]}
        actions={strict ? [] : [
          !hint && { label: t('Pista'), icon: 'bulb', onClick: () => setHint(true) },
          { label: t('Ver solución'), icon: 'eye', onClick: reveal },
        ]}
      />
    );
  }

  return (
    <div>
      <Board
        fen={fen}
        orientation={color === 'w' ? 'white' : 'black'}
        movable={status === 'trying' ? color : null}
        onMove={onMove}
        lastMove={attempt ? { from: attempt.uci.slice(0, 2), to: attempt.uci.slice(2, 4) } : null}
        tint={attempt?.cls ? classColor(attempt.cls) : null}
        badge={attempt?.cls ? { square: attempt.uci.slice(2, 4), cls: attempt.cls, key: attempt.uci } : null}
        arrows={status === 'revealed' ? [[puzzle.bestUci.slice(0, 2), puzzle.bestUci.slice(2, 4), 'rgba(127, 184, 90, 0.85)']] : []}
        squareStyles={squareStyles}
      />
      <div className="card" style={{ marginTop: 10 }}>{card}</div>
    </div>
  );
}
