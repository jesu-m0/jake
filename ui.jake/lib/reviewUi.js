import { useSyncExternalStore } from 'react';

// How the review shows the coach — two ways, switched from the panel's tab row
// (ViewSwitch in components/ReviewCoach.js) or with the key e. Four were tried
// (2026-12-01) and kept these two (2026-12-04, «la clásica y la comentada son
// las mejores»); «Bocadillo» and «Subtítulos» went. Both share the fixed slot:
// the coach never changes height from one move to the next, so nothing under it
// jumps.
//
//   classic   — «Por jugada»: the coach card for the move on the board (long
//               text scrolls inside, the buttons stay at its foot)
//   annotated — «Comentada»: the game as in a book, the moves with Tic-Tac's
//               comments between them, all readable at once; the current one lit

const KEY = 'jake.reviewUi';

export const REVIEW_STYLES = [
  { id: 'classic', label: 'Por jugada', icon: 'note', hint: 'Tic-Tac explica la jugada que ves en el tablero' },
  { id: 'annotated', label: 'Comentada', icon: 'book', hint: 'Toda la partida como en un libro, con los comentarios entre las jugadas' },
];
const IDS = new Set(REVIEW_STYLES.map((s) => s.id));

const listeners = new Set();
const read = () => {
  try {
    const v = localStorage.getItem(KEY);
    return IDS.has(v) ? v : 'classic';
  } catch {
    return 'classic';
  }
};

export function setReviewUi(v) {
  try { localStorage.setItem(KEY, v); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function useReviewUi() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, read, () => 'classic');
}
