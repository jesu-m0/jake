import { useSyncExternalStore } from 'react';

// Piece sets for the board (user menu → Tablero y piezas), remembered per device in
// localStorage like the board theme. «Clásicas» are react-chessboard's own
// built-in pieces, so the default costs no request (its folder only holds the
// two knights the menu shows); the rest are SVGs from lichess served from
// public/pieces/<id>/ — authors and licenses in public/pieces/README.md.

// group: how the picker sorts them. ext: the set's file type, when not SVG.
export const PIECE_GROUPS = [
  { id: 'classic', label: 'Tradicionales' },
  { id: 'modern', label: 'Modernas' },
  { id: 'fun', label: 'Divertidas' },
];

export const PIECE_SETS = [
  { id: 'cburnett', label: 'Clásicas', group: 'classic', builtin: true },
  { id: 'merida', label: 'Mérida', group: 'classic' },
  { id: 'alpha', label: 'Alpha', group: 'classic' },
  { id: 'leipzig', label: 'Leipzig', group: 'classic' },
  { id: 'chess7', label: 'Chess7', group: 'classic' },
  { id: 'companion', label: 'Companion', group: 'classic' },
  { id: 'icpieces', label: 'IC', group: 'classic' },
  { id: 'maestro', label: 'Maestro', group: 'modern' },
  { id: 'staunty', label: 'Staunty', group: 'modern' },
  { id: 'monarchy', label: 'Monarquía', group: 'modern', ext: 'webp' },
  { id: 'cardinal', label: 'Cardinal', group: 'modern' },
  { id: 'california', label: 'California', group: 'modern' },
  { id: 'fresca', label: 'Fresca', group: 'modern' },
  { id: 'caliente', label: 'Caliente', group: 'modern' },
  { id: 'gioco', label: 'Gioco', group: 'modern' },
  { id: 'tatiana', label: 'Tatiana', group: 'modern' },
  { id: 'cooke', label: 'Cooke', group: 'modern' },
  { id: 'chessnut', label: 'Chessnut', group: 'modern' },
  { id: 'fantasy', label: 'Fantasía', group: 'modern' },
  { id: 'spatial', label: 'Espacial', group: 'modern' },
  { id: 'celtic', label: 'Celta', group: 'modern' },
  { id: 'dubrovny', label: 'Dubrovny', group: 'modern' },
  { id: 'papercut', label: 'Papel', group: 'modern' },
  { id: 'minimal-warmth', label: 'Mínimas', group: 'modern' },
  { id: 'totoy', label: 'Totoy', group: 'modern' },
  { id: 'pixel', label: 'Píxel', group: 'fun' },
  { id: 'rhosgfx', label: 'Rhos', group: 'fun' },
  { id: 'horsey', label: 'Horsey', group: 'fun' },
  { id: 'xkcd', label: 'xkcd', group: 'fun' },
];

export const PIECE_CODES = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'];

const DEFAULT = 'cburnett';
const KEY = 'jake-pieces';

const EXT = Object.fromEntries(PIECE_SETS.filter((s) => s.ext).map((s) => [s.id, s.ext]));
export const pieceUrl = (set, code) => `/pieces/${set}/${code}.${EXT[set] || 'svg'}`;
export const isBuiltinSet = (set) => !!PIECE_SETS.find((s) => s.id === set)?.builtin;

// Start fetching a set's twelve files as soon as the set is known (page load, or
// picked in the menu), instead of when the board first asks for them.
const warmed = new Set();
function warm(set) {
  if (warmed.has(set) || isBuiltinSet(set) || typeof Image === 'undefined') return;
  warmed.add(set);
  for (const code of PIECE_CODES) new Image().src = pieceUrl(set, code);
}

// A tiny external store: the menu writes, every board on screen re-renders.
// The value is kept in memory too, so the choice still works for this visit in
// a private window that refuses localStorage.
let current = null;
const listeners = new Set();

function read() {
  if (current === null) {
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
    current = PIECE_SETS.some((s) => s.id === saved) ? saved : DEFAULT;
    warm(current);
  }
  return current;
}

function subscribe(onChange) {
  listeners.add(onChange);
  // Another tab picked a set.
  const onStorage = (e) => { if (e.key === KEY) { current = null; onChange(); } };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function setPieceSet(set) {
  current = set;
  warm(set);
  try { localStorage.setItem(KEY, set); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

// The server (and hydration) render the default; the saved set comes right after.
export function usePieceSet() {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}
