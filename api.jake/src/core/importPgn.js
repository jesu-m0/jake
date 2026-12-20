// A pasted PGN -> a `games` row. This is how games that the chess.com public
// API never lists get reviewed: games against chess.com's bots (copied with
// Compartir → PGN), games from anywhere else, and the ones played here in
// /jugar. Same row shape as core/sync.js, with `source` set, so the list,
// the review, training, insights and openings treat them like any other game.

const crypto = require('crypto');
const { Chess } = require('chess.js');
const { openingFromEcoUrl } = require('./sync');

const MAX_PGN = 50000;

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

const clean = (v) => (v && v !== '?' && v !== '-' ? String(v).trim() : null);

// chess.com writes "jesu_m0 won by checkmate", "Game drawn by repetition"… and,
// in Spanish, "por jaque mate", "por abandono" (= resigned), "por tiempo"…;
// lichess and others mostly say "Normal"/"Time forfeit". Map to sync's codes.
function endReasonOf(termination, chess) {
  const t = String(termination || '').toLowerCase();
  if (/checkmate|jaque mate/.test(t)) return 'checkmated';
  if (/resign|por abandono|rendici|se rindi/.test(t)) return 'resigned';
  if (/abandon/.test(t)) return 'abandoned';
  if (/stalemate|ahogado/.test(t)) return 'stalemate';
  if (/repetition|repetici/.test(t)) return 'repetition';
  if (/agree|acuerdo/.test(t)) return 'agreed';
  if (/insufficient|insuficiente/.test(t)) return /time|tiempo/.test(t) ? 'timevsinsufficient' : 'insufficient';
  if (/50|cincuenta/.test(t)) return '50move';
  if (/time|forfeit|tiempo/.test(t)) return 'timeout';
  if (chess.isCheckmate()) return 'checkmated';
  if (chess.isStalemate()) return 'stalemate';
  if (chess.isInsufficientMaterial()) return 'insufficient';
  if (chess.isThreefoldRepetition()) return 'repetition';
  return null;
}

// "600", "180+2" -> chess.com's own buckets (base + 40 × increment);
// "1/86400" -> daily; "-" or nothing -> unknown.
function timeClassOf(tc) {
  const m = String(tc || '').match(/^(\d+)(?:\+(\d+))?$/);
  if (m) {
    const est = Number(m[1]) + 40 * Number(m[2] || 0);
    return est < 180 ? 'bullet' : est < 600 ? 'blitz' : 'rapid';
  }
  return /\//.test(String(tc || '')) ? 'daily' : null;
}

// When it ended, unix seconds. chess.com's games against its bots carry only
// the date, no clock time, and there's no telling when that day it was: if
// it's today, it was just played (it's pasted right after), so it's now; an
// older day goes to its last second. It used to be noon UTC, which put a game
// played at night «hace 10 h» and ten of them in a tie (2026-11-26).
// `now` is a parameter so old rows can be redone from their created_at.
function endTimeOf(h, now = Math.floor(Date.now() / 1000)) {
  const date = clean(h.UTCDate) || clean(h.EndDate) || clean(h.Date);
  const time = clean(h.UTCTime) || clean(h.EndTime);
  const d = date && date.match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
  const day = d ? Date.UTC(+d[1], +d[2] - 1, +d[3]) / 1000 : NaN;
  if (!Number.isFinite(day)) return now;
  const t = time && time.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const ts = t ? day + +t[1] * 3600 + +t[2] * 60 + +(t[3] || 0) : day + 86399;
  return Math.min(ts, now);
}

// Parse and validate. `username` is the linked chess.com account (the list is
// scoped by it); `color` ('white' | 'black') overrides the name match.
// Throws a 400 error with a Spanish message on anything unusable.
function parseImport(text, { username, color = null, source = 'import' }) {
  if (typeof text !== 'string' || !text.trim()) throw badRequest('pega el PGN de la partida');
  if (text.length > MAX_PGN) throw badRequest('ese PGN es demasiado largo para una sola partida');

  // One game only: a multi-game file keeps its first.
  const pgn = text.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n(?=\[Event )/)[0];

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    throw badRequest('no se entiende ese PGN: copia la partida entera desde chess.com (Compartir → PGN)');
  }
  const history = chess.history({ verbose: true });
  if (history.length < 2) throw badRequest('la partida no tiene jugadas suficientes para revisarla');

  const h = chess.getHeaders();
  const variant = clean(h.Variant);
  if (variant && !/^standard$/i.test(variant)) throw badRequest(`variante no soportada (${variant})`);

  const white = clean(h.White);
  const black = clean(h.Black);
  const me = username.toLowerCase();
  const userColor = color === 'white' || color === 'black'
    ? color
    : (black || '').toLowerCase() === me ? 'black' : 'white';

  let result = clean(h.Result);
  if (!result || result === '*') {
    result = chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') : chess.isDraw() ? '1/2-1/2' : null;
  }
  const userResult = result === '1/2-1/2'
    ? 'draw'
    : result === '1-0' ? (userColor === 'white' ? 'win' : 'loss')
    : result === '0-1' ? (userColor === 'black' ? 'win' : 'loss')
    : null;

  const link = clean(h.Link) || (/^https?:\/\//.test(clean(h.Site) || '') ? clean(h.Site) : null);
  const isBot = source === 'jaque' || /\/computer\//.test(link || '') || /comput|\bbot\b/i.test(clean(h.Event) || '');
  const timeControl = clean(h.TimeControl);
  const eloOf = (v) => (/^\d{2,4}$/.test(String(v || '')) ? Number(v) : null);

  // Same game pasted twice = same id (the insert is ON CONFLICT DO NOTHING).
  const fingerprint = [me, white, black, clean(h.Date), history.map((m) => m.lan).join(' ')].join('|');
  const id = `imp_${crypto.createHash('sha1').update(fingerprint).digest('hex').slice(0, 20)}`;

  const ecoUrl = clean(h.ECOUrl);
  return {
    id,
    username: me,
    url: link,
    pgn,
    rules: 'chess',
    time_class: isBot ? 'bot' : timeClassOf(timeControl),
    time_control: timeControl,
    rated: 0,
    end_time: endTimeOf(h),
    white_username: white || 'Blancas',
    white_rating: eloOf(h.WhiteElo),
    black_username: black || 'Negras',
    black_rating: eloOf(h.BlackElo),
    user_color: userColor,
    user_result: userResult,
    end_reason: endReasonOf(h.Termination, chess),
    opening: openingFromEcoUrl(ecoUrl) || clean(h.Opening),
    eco_url: ecoUrl,
    source,
  };
}

module.exports = { parseImport, endTimeOf, endReasonOf };
