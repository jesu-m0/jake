'use client';

import { useEffect, useState } from 'react';
import { BOARDS, BOARD_GROUPS, boardThumb } from '@/lib/boardThemes';
import { setBoard, useBoard } from '@/lib/boards';
import { PIECE_GROUPS, PIECE_SETS, pieceUrl, setPieceSet, usePieceSet } from '@/lib/pieces';
import { Board } from './Board';
import { Icon } from './Icon';
import { t } from '@/lib/i18n';

// «Tablero y piezas» (user menu): ~30 boards and ~30 piece sets don't fit in a
// dropdown, so they get a sheet of their own with a real board on top — every
// tap changes it there (and on the page behind) at once. Two tabs, each in
// groups; a swatch carries its name, since «Nogal» or «Monarquía» say more than
// a strip of colour.

// A position with every piece of both sides in view, the last move lit so the
// highlight colour of each board shows too.
const PREVIEW_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5';
const PREVIEW_MOVE = { from: 'g8', to: 'f6' };

// A board as the picker shows it: a strip of its squares, or of its picture.
export function BoardSwatch({ board }) {
  const thumb = boardThumb(board);
  return (
    <span
      className="board-swatch"
      aria-hidden
      style={thumb ? { backgroundImage: `url(${thumb})`, backgroundSize: 'cover' } : { '--l': board.light, '--d': board.dark }}
    />
  );
}

// A piece set: its two knights on a light and a dark square of the current
// board, so the preview changes with the board too.
export function PieceSwatch({ id }) {
  return (
    <span className="piece-swatch" aria-hidden>
      <span style={{ backgroundImage: `url(${pieceUrl(id, 'wN')})` }} />
      <span style={{ backgroundImage: `url(${pieceUrl(id, 'bN')})` }} />
    </span>
  );
}

function Grid({ groups, items, value, onPick, swatch }) {
  return groups.map((g) => (
    <section key={g.id} className="look-group">
      <div className="caption">{t(g.label)}</div>
      <div className="look-grid" role="radiogroup" aria-label={t(g.label)}>
        {items.filter((it) => it.group === g.id).map((it) => (
          <button
            key={it.id}
            className="look-opt"
            role="radio"
            aria-checked={value === it.id}
            onClick={() => onPick(it.id)}
          >
            <span className="look-swatch">{swatch(it)}</span>
            <span className="look-name">{t(it.label)}</span>
          </button>
        ))}
      </div>
    </section>
  ));
}

export function LookPicker({ open, onClose }) {
  const board = useBoard();
  const pieces = usePieceSet();
  const [tab, setTab] = useState('board');

  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, onClose]);

  if (!open) return null;
  const boardLabel = BOARDS.find((b) => b.id === board)?.label;
  const piecesLabel = PIECE_SETS.find((s) => s.id === pieces)?.label;

  return (
    <div className="overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog look-dialog" role="dialog" aria-modal="true" aria-labelledby="look-title">
        <div className="look-head">
          <h2 id="look-title">{t('Tablero y piezas')}</h2>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label={t('Cerrar')}>
            <Icon name="x" />
          </button>
        </div>
        <div className="look-body">
          <div className="look-preview">
            <div className="look-board">
              <Board fen={PREVIEW_FEN} lastMove={PREVIEW_MOVE} result={null} animationDuration={0} />
            </div>
            <div className="look-now">{t(boardLabel)} · {t(piecesLabel)}</div>
            <div className="tabs tabs-block" role="tablist">
              <button role="tab" aria-selected={tab === 'board'} className={tab === 'board' ? 'active' : ''} onClick={() => setTab('board')}>
                {t('Tablero')}
              </button>
              <button role="tab" aria-selected={tab === 'pieces'} className={tab === 'pieces' ? 'active' : ''} onClick={() => setTab('pieces')}>
                {t('Piezas')}
              </button>
            </div>
          </div>
          <div className="look-options">
            {tab === 'board' ? (
              <Grid groups={BOARD_GROUPS} items={BOARDS} value={board} onPick={setBoard} swatch={(b) => <BoardSwatch board={b} />} />
            ) : (
              <Grid groups={PIECE_GROUPS} items={PIECE_SETS} value={pieces} onPick={setPieceSet} swatch={(s) => <PieceSwatch id={s.id} />} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
