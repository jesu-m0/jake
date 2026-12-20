// Domain formatting shared by every screen: move classifications (label +
// symbol + color token — never color alone), eval text, win probability (same
// lichess formula as the backend), dates/labels. The labels are Spanish keys
// read through tmap() (lib/i18n.js), so they come out in the current language.

import { localeOf, t, tmap } from './i18n';

export const CLASS_META = tmap({
  brilliant:  { label: 'Brillante',           symbol: '!!', cssVar: '--class-brilliant',  phrase: 'es brillante' },
  great:      { label: 'Gran jugada',         symbol: '!',  cssVar: '--class-great',      phrase: 'es una gran jugada' },
  best:       { label: 'Mejor',               symbol: '★',  cssVar: '--class-best',       phrase: 'es la mejor jugada' },
  excellent:  { label: 'Excelente',           symbol: '',   cssVar: '--class-excellent',  phrase: 'es excelente' },
  good:       { label: 'Buena',               symbol: '',   cssVar: '--class-good',       phrase: 'es buena' },
  book:       { label: 'Libro',               symbol: '',   cssVar: '--class-book',       phrase: 'es una jugada de libro' },
  forced:     { label: 'Forzada',             symbol: '',   cssVar: '--class-forced',     phrase: 'era la única jugada' },
  inaccuracy: { label: 'Imprecisión',         symbol: '?!', cssVar: '--class-inaccuracy', phrase: 'es una imprecisión' },
  mistake:    { label: 'Error',               symbol: '?',  cssVar: '--class-mistake',    phrase: 'es un error' },
  miss:       { label: 'Oportunidad perdida', symbol: '×',  cssVar: '--class-miss',       phrase: 'deja escapar una oportunidad' },
  blunder:    { label: 'Error grave',         symbol: '??', cssVar: '--class-blunder',    phrase: 'es un error grave' },
});

// Summary table order (chess.com's): the good news first.
export const CLASS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

export const ERROR_CLASSES = new Set(['inaccuracy', 'mistake', 'miss', 'blunder']);

// Which classifications deserve loud treatment in the move list / board badge.
export const LOUD_CLASSES = new Set(['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'miss', 'blunder']);

export const classColor = (cls) => (CLASS_META[cls] ? `var(${CLASS_META[cls].cssVar})` : 'var(--text-muted)');

// Client-side verdict for a move the user tries on the board, with the same
// thresholds as api.jake core/analyze.js (mover's win% drop, 0..100).
export function classifyDrop(drop, isBest) {
  if (isBest) return 'best';
  const d = Math.max(0, drop);
  if (d < 2) return 'excellent';
  if (d < 5) return 'good';
  if (d < 10) return 'inaccuracy';
  if (d < 20) return 'mistake';
  return 'blunder';
}

// Terminal positions answered by the live engine -> the review's eval shape.
export function liveEval(r) {
  if (r.end) {
    if (r.end.reason === 'checkmate') return { cp: null, mate: r.end.winner === 'w' ? 0.5 : -0.5 };
    return { cp: 0, mate: null };
  }
  const l = r.lines?.[0];
  return l ? { cp: l.cp, mate: l.mate } : { cp: 0, mate: null };
}

// The mover's win% (0..100) from a White-perspective eval.
export const moverWinPct = (ev, color) => (color === 'w' ? winPct(ev) : 100 - winPct(ev));

// Tactical motifs the backend tags on training puzzles (api.jake core/motifs.js).
// `null` motif renders as "Otros".
export const MOTIF_META = tmap({
  mate: { label: 'Mate', symbol: '#' },
  fork: { label: 'Doble ataque', symbol: '⑂' },
  discovered: { label: 'Descubierta', symbol: '◍' },
  pin: { label: 'Clavada', symbol: '⊼' },
  skewer: { label: 'Enfilada', symbol: '⇉' },
  hanging: { label: 'Pieza colgada', symbol: '⚠' },
  capture: { label: 'Captura', symbol: '×' },
  other: { label: 'Otros', symbol: '·' },
});

// Game phases as the insights endpoint buckets them.
export const PHASE_META = tmap({
  opening: 'Apertura',
  middlegame: 'Medio juego',
  endgame: 'Final',
});

const PIECE_ES = { K: 'rey', Q: 'dama', R: 'torre', B: 'alfil', N: 'caballo' };

// SAN ("Qh4#", "exd5", "O-O", "e8=Q") -> plain-words gloss for beginners,
// e.g. "dama a h4, jaque mate", "peón captura en d5", "enroque corto".
export function describeSan(san) {
  if (!san) return '';
  const check = san.endsWith('#') ? '{move}, jaque mate' : san.endsWith('+') ? '{move}, jaque' : null;
  const withCheck = (move) => (check ? t(check, { move }) : move);
  let s = san.replace(/[+#]$/, '');

  if (s === 'O-O' || s === '0-0') return withCheck(t('enroque corto'));
  if (s === 'O-O-O' || s === '0-0-0') return withCheck(t('enroque largo'));

  const promoMatch = s.match(/=([QRBN])$/);
  if (promoMatch) s = s.slice(0, -2);

  const sq = s.slice(-2); // last two chars are always the destination square
  const piece = t(/^[KQRBN]/.test(s) ? PIECE_ES[s[0]] : 'peón');
  let move = s.includes('x') ? t('{piece} captura en {sq}', { piece, sq }) : t('{piece} a {sq}', { piece, sq });
  if (promoMatch) move = t('{move} y corona {piece}', { move, piece: t(PIECE_ES[promoMatch[1]]) });
  return withCheck(move);
}

// Eval { cp, mate } (White's perspective) -> short text like "+1.2", "-0.4", "M5".
// |mate| < 1 is the backend's marker for "checkmate on the board".
export function evalText(ev) {
  if (!ev) return '—';
  if (ev.mate !== null && ev.mate !== undefined && ev.mate !== 0) {
    if (Math.abs(ev.mate) < 1) return '#';
    return `${ev.mate > 0 ? '+' : '-'}M${Math.abs(ev.mate)}`;
  }
  const p = (ev.cp || 0) / 100;
  return `${p > 0 ? '+' : ''}${p.toFixed(1)}`;
}

// White's win probability 0..100 (same clamped logistic as api.jake).
export function winPct(ev) {
  if (!ev) return 50;
  if (ev.mate !== null && ev.mate !== undefined) return ev.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, ev.cp || 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

// Opening-database counts: 2098810 -> "2.098.810". Grouped, never abbreviated —
// the size of the sample is half the information in the explorer.
export function countText(n) {
  return Number(n || 0).toLocaleString(localeOf());
}

export const TIME_CLASS = tmap({
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rápida',
  daily: 'Diaria',
  bot: 'vs bot',
});

export const END_REASON = tmap({
  checkmated: 'jaque mate',
  timeout: 'tiempo agotado',
  resigned: 'abandono',
  abandoned: 'partida abandonada',
  agreed: 'tablas acordadas',
  repetition: 'repetición',
  stalemate: 'ahogado',
  insufficient: 'material insuficiente',
  '50move': 'regla de 50 jugadas',
  timevsinsufficient: 'tiempo vs material insuficiente',
});

export function resultText(game) {
  if (!game.user_result) return t('Sin terminar');
  const score = game.user_result === 'draw' ? '½–½'
    : (game.user_result === 'win') === (game.user_color === 'white') ? '1–0' : '0–1';
  const reason = END_REASON[game.end_reason];
  return reason ? `${score} · ${reason}` : score;
}

export const RESULT_LABEL = tmap({ win: 'Victoria', loss: 'Derrota', draw: 'Tablas' });

// "hace 5 min", "hace 3 h", "ayer", "3 jul".
export function timeAgo(unixSeconds) {
  if (!unixSeconds) return '';
  const s = Math.floor(Date.now() / 1000) - unixSeconds;
  if (s < 90) return t('ahora mismo');
  if (s < 3600) return t('hace {n} min', { n: Math.floor(s / 60) });
  if (s < 24 * 3600) return t('hace {n} h', { n: Math.floor(s / 3600) });
  if (s < 48 * 3600) return t('ayer');
  const d = new Date(unixSeconds * 1000);
  return d.toLocaleDateString(localeOf(), { day: 'numeric', month: 'short' });
}

// chess.com time control: "180" -> { base: 180, inc: 0 }; "600+5" -> { base: 600, inc: 5 }.
export function parseTimeControl(tc) {
  const [b, i] = String(tc || '').split('+');
  const base = Number(b);
  const inc = Number(i || 0);
  return {
    base: Number.isFinite(base) && base > 0 ? base : null,
    inc: Number.isFinite(inc) && inc > 0 ? inc : 0,
  };
}

// "8,4 s" / "1 min 12 s" from seconds spent on a move.
export function spentText(seconds) {
  if (seconds == null) return '';
  if (seconds >= 60) return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
  return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
}

// "0:23.4" / "2:59" from seconds remaining on the clock.
export function clockText(seconds) {
  if (seconds === null || seconds === undefined) return '';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m >= 1 ? `${m}:${String(Math.floor(s)).padStart(2, '0')}` : `0:${s.toFixed(1).padStart(4, '0')}`;
}
