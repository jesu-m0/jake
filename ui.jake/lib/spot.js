import { useSyncExternalStore } from 'react';

// «Notación viva»: pointing at a move or a square in the coach's text lights
// that square on the board (Board.js), so «Cxe5» stops being a code to decode.
// One spot for the whole screen — there is only one board at a time.

let spot = null;
let timer = null;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

export function setSpot(sq, ms = 0) {
  clearTimeout(timer);
  if (sq === spot) return;
  spot = sq;
  emit();
  if (sq && ms) timer = setTimeout(() => { spot = null; emit(); }, ms);
}

export function useSpot() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => spot,
    () => null
  );
}

// The square a SAN lands on: the last «file rank» in it ("Cxe5+" → e5,
// "exd8=Q" → d8). Castling names no square.
export function sanTarget(san) {
  const m = String(san || '').match(/([a-h][1-8])(?!.*[a-h][1-8])/);
  return m ? m[1] : null;
}

// Hover with a mouse; on a phone a tap lights it for a moment (there is no hover,
// and holding it would scroll the page).
export function spotProps(sq) {
  if (!sq) return {};
  return {
    'data-spot': sq,
    onPointerEnter: (e) => { if (e.pointerType === 'mouse') setSpot(sq); },
    onPointerLeave: (e) => { if (e.pointerType === 'mouse') setSpot(null); },
    onPointerDown: (e) => { if (e.pointerType !== 'mouse') setSpot(sq, 1600); },
  };
}
