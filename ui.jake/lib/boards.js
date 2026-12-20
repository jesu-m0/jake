import { useSyncExternalStore } from 'react';
import { BOARDS, BOARD_KEY, DEFAULT_BOARD } from './boardThemes';

// The chosen board theme, remembered per device in localStorage like the piece
// set (lib/pieces.js, same tiny store). It lives on <html data-board>, where the
// rules of boardThemes.js pick it up; app/layout.js sets it before the first
// paint, this keeps it in sync after that.

let current = null;
const listeners = new Set();

function read() {
  if (current === null) {
    let saved = null;
    try { saved = localStorage.getItem(BOARD_KEY); } catch { /* private mode */ }
    current = BOARDS.some((b) => b.id === saved) ? saved : DEFAULT_BOARD;
  }
  return current;
}

function subscribe(onChange) {
  listeners.add(onChange);
  // Another tab picked a board.
  const onStorage = (e) => {
    if (e.key !== BOARD_KEY) return;
    current = null;
    document.documentElement.dataset.board = read();
    onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function setBoard(id) {
  current = id;
  document.documentElement.dataset.board = id;
  try { localStorage.setItem(BOARD_KEY, id); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function useBoard() {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_BOARD);
}
