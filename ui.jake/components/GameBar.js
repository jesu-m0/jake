'use client';

import { Icon } from './Icon';
import { t } from '@/lib/i18n';

// The only chrome on a game screen (Jugar, an opening lesson, a puzzle level,
// the review). 2026-11-24: «cuando se está en una partida no hace falta
// que salga la navbar ni la bottom bar, así se gana espacio». So those screens
// render no AppHeader at all — no top nav, no tab bar — and this slim row
// takes its place: a way out on the left, the game's own switches on the
// right. It scrolls away with the page; on a phone the board then sticks to
// the very top.
//
// Wrap the screen in `.game-screen` (globals.css): it zeroes --header-h, so
// whatever sticks under the header (the side panels) sticks to the top
// instead, and gives the board the height the header took.
export function GameBar({ onBack, backLabel = t('Salir'), title = null, children = null }) {
  return (
    <div className="game-bar">
      <button type="button" className="btn btn-sm btn-ghost game-back" onClick={onBack}>
        <Icon name="chevron-left" size={16} /> {backLabel}
      </button>
      {title && <span className="game-bar-title">{title}</span>}
      <span className="game-bar-actions">{children}</span>
    </div>
  );
}
