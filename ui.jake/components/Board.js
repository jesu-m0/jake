'use client';

import dynamic from 'next/dynamic';
import { createContext, forwardRef, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { ClassIcon } from './ClassIcon';
import { winPct, evalText } from '@/lib/format';
import { PIECE_CODES, isBuiltinSet, pieceUrl, usePieceSet } from '@/lib/pieces';
import { controlDetail, controlMap } from '@/lib/control';
import { RED, band, inspectDecor, worthLooking } from '@/lib/aids';
import { hangingPieces } from '@/lib/threats';
import { useSpot } from '@/lib/spot';
import { moveOutcome, verdictsFrom } from '@/lib/whatIf';
import { Prose } from './San';
import { t } from '@/lib/i18n';

// The one board every screen uses: react-chessboard with the theme colors and
// the piece set from the user menu, a classification badge on a square (the
// review's signature detail), arrows, last-move highlight, and moves by drag OR
// by tap-tap (select a piece, tap a highlighted square) — dragging on a phone
// is fiddly, tapping isn't.

const Chessboard = dynamic(() => import('react-chessboard').then((m) => m.Chessboard), {
  ssr: false,
  loading: () => <div style={{ aspectRatio: '1', background: 'var(--surface-2)' }} />,
});

// Square renderer: stable component, per-render data through context (a new
// component type on every render would remount all 64 squares and their pieces).
const SquareCtx = createContext({ badge: null, dots: null, verdicts: null, ghost: null, counts: null, coords: false, spot: null, rings: null, iconSet: null, kings: null, picks: null });

// How the game ended, on the kings (chess.com does it like this): a king in
// check sits on a red glow; at the end, the loser's square turns red with a
// badge for how it lost (# mate, a flag for resigning, a clock on time), the
// winner's king wears a crown, and a draw puts ½ on both. The glow rides on the
// square's style as --glow (a background layer, under the piece); the badges are
// `kings` in the context.
const GLOW = {
  check: 'radial-gradient(circle at center, rgba(255, 70, 60, 0.95) 0%, rgba(232, 45, 40, 0.7) 32%, rgba(200, 20, 20, 0) 74%)',
  mate: 'radial-gradient(circle at center, rgb(240, 84, 72) 0%, rgb(222, 52, 44) 58%, rgb(196, 36, 32) 100%)',
};
// chess.com end codes (games.end_reason) and Jake's own (PlayBoard endOf) → badge.
const LOSS_MARK = { checkmate: 'mate', checkmated: 'mate', resigned: 'resign', abandoned: 'resign', timeout: 'time' };
function KingMark({ kind }) {
  return (
    <span className={`sq-end ${kind}`} aria-hidden="true">
      {kind === 'mate' && <b>#</b>}
      {kind === 'draw' && <b>½</b>}
      {kind === 'win' && (
        <svg viewBox="0 0 24 24"><path d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.29l4.28-3.66a.5.5 0 0 1 .8.52l-2.84 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.28 3.66a1 1 0 0 0 1.52-.29z" fill="currentColor" /><path d="M5 20.5h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
      )}
      {kind === 'resign' && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 21V4" /><path d="M5 4h12l-2.5 4.5L17 13H5" fill="currentColor" /></svg>
      )}
      {kind === 'time' && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
      )}
    </span>
  );
}

// result: { winner: 'w' | 'b' | null, reason } → { check, marks: { [sq]: kind }, mated }
function kingState(chess, result) {
  if (!chess) return null;
  const kings = {};
  chess.board().forEach((row) => row.forEach((p) => { if (p && p.type === 'k') kings[p.color] = p.square; }));
  let end = result;
  if (end === undefined) {
    if (chess.isCheckmate()) end = { winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
    else if (chess.isStalemate()) end = { winner: null, reason: 'stalemate' };
    else if (chess.isInsufficientMaterial()) end = { winner: null, reason: 'insufficient' };
    else end = null;
  }
  const check = chess.inCheck() ? kings[chess.turn()] : null;
  if (!end) return check ? { check, marks: {}, mated: null } : null;
  const marks = {};
  let mated = null;
  if (end.winner) {
    const loser = end.winner === 'w' ? 'b' : 'w';
    const kind = LOSS_MARK[end.reason] || (chess.isCheckmate() ? 'mate' : 'resign');
    if (kings[loser]) marks[kings[loser]] = kind;
    if (kings[end.winner]) marks[kings[end.winner]] = 'win';
    if (kind === 'mate') mated = kings[loser];
  } else {
    for (const sq of Object.values(kings)) marks[sq] = 'draw';
  }
  return { check: mated ? null : check, marks, mated };
}

// «Bordes» (aids → tintStyle 'border'): one frame per piece that reaches the
// square, nested from the edge inwards (as sketched), blue for the bottom side
// and red for the top, the sides interleaved (2 v 1 → many, few, many), the side
// with more going outermost, each side in the order its pieces would take part.
// A dark hairline between frames so two of the same colour still read as two.
// With many pieces the frames get thinner rather than eating into the piece.
// `inset` leaves room for the square's own band (selected, inspected, in
// danger), which then stays the outermost frame. With `set`, each frame carries
// its piece, small, sitting on the frame's top edge, left to right from the
// outermost (ringUi 'icons' / 'tap').
function ringOrder(n, bottom) {
  const top = bottom === 'w' ? 'b' : 'w';
  const many = n[bottom] >= n[top] ? bottom : top;
  const few = many === bottom ? top : bottom;
  const order = [];
  for (let i = 0; i < Math.max(n.w, n.b); i++) {
    if (i < n[many]) order.push({ side: many, type: n.pieces?.[many][i] });
    if (i < n[few]) order.push({ side: few, type: n.pieces?.[few][i] });
  }
  return order;
}
function Ring({ n, bottom, inset = 0, set = null, big = false }) {
  const order = ringOrder(n, bottom);
  const step = Math.min(6.5, (30 - inset) / order.length);
  const stroke = step * 0.7;
  const at = (i) => inset + i * step + step / 2;
  // Icons: the top side's on the top edge of their frame, the bottom side's on
  // the bottom edge (as in 'rows'), each side from the right corner inwards —
  // so a side's icons step down (or up) one frame at a time and each one sits
  // on its own frame. The counts keep the bottom-left corner.
  const d = big ? 27 : order.length > 4 ? 19 : 22;
  const seen = { w: 0, b: 0 };
  const icons = set
    ? order.map(({ side, type }, i) => {
        const j = seen[side]++;
        const per = Math.max(n.w, n.b);
        const dx = per > 1 ? Math.min(d * 0.95, 58 / (per - 1)) : 0;
        // Kept inside the square: past its edge the next square paints over it.
        const cy = Math.max(d / 2 + 1, at(i));
        return { side, type, cx: 100 - inset - 16 - j * dx, cy: side === bottom ? 100 - cy : cy };
      })
    : [];
  // The frames go under the piece, the icons over it (their own layer).
  return (
    <>
      <svg className="sq-ring" viewBox="0 0 100 100" aria-hidden="true">
        {order.map(({ side }, i) => {
          const o = at(i);
          return (
            <g key={i}>
              <rect x={o} y={o} width={100 - 2 * o} height={100 - 2 * o} stroke="rgba(0, 0, 0, 0.38)" strokeWidth={step} />
              <rect x={o} y={o} width={100 - 2 * o} height={100 - 2 * o} stroke={side === bottom ? RING_BLUE : RING_RED} strokeWidth={stroke} />
            </g>
          );
        })}
      </svg>
      {icons.length > 0 && (
        <svg className="sq-ring icons" viewBox="0 0 100 100" aria-hidden="true">
          {icons.map(({ side, type, cx, cy }, i) => type && (
            <g key={i} className="ring-icon">
              <circle cx={cx} cy={cy} r={d / 2} fill="#ececea" stroke={side === bottom ? RING_BLUE : RING_RED} strokeWidth="2.2" />
              <image href={pieceUrl(set, side + type.toUpperCase())} x={cx - d * 0.42} y={cy - d * 0.42} width={d * 0.84} height={d * 0.84} />
            </g>
          ))}
        </svg>
      )}
    </>
  );
}

// ringUi 'rows': no frames, the pieces themselves — the bottom side's along the
// bottom edge, the top side's along the top, both from the right corner inwards
// in the order they'd take part (the first to take nearest the corner). The
// counts keep the bottom-left corner.
function RingRows({ n, bottom, set }) {
  const top = bottom === 'w' ? 'b' : 'w';
  const row = (side, where) =>
    n.pieces[side].length > 0 && (
      <span className={`sq-row ${where}`}>
        {n.pieces[side].map((type, i) => (
          <span key={i} className={`mini ${side === bottom ? 'mine' : 'theirs'}`}>
            <img src={pieceUrl(set, side + type.toUpperCase())} alt="" />
          </span>
        ))}
      </span>
    );
  return (
    <>
      {row(top, 'top')}
      {row(bottom, 'bottom')}
    </>
  );
}
const RING_BLUE = 'rgb(91, 155, 213)';
const GREEN = 'rgba(127, 184, 90, 1)';
const RING_RED = 'rgb(235, 87, 87)';
// «Colores» in full (aids.fillUi 'pieces' / 'board'): the board goes grey
// (globals.css, .board-wrap.dominio) so the only colour left on it is who owns
// what — the squares in blue and red, stronger than over a coloured board, and
// with 'pieces' the pieces too, the bottom side's blue and the top side's red.
// The pieces are recoloured with SVG filters that map brightness to a colour:
// a light piece's body (white) becomes the colour and its black outline stays
// black; a dark piece's body (black) becomes the colour and its white details
// turn black. One filter per (light|dark) × (blue|red); globals.css picks them
// by data-piece / data-pc and the side at the bottom.
const FILL_BLUE = [37, 115, 230];
const FILL_RED = [228, 52, 52];
const PIECE_BLUE = [38, 106, 214];
const PIECE_RED = [214, 44, 44];
const LUM = [0.2126, 0.7152, 0.0722];
function paintMatrix(rgb, dark) {
  const rows = rgb.map((v) => {
    const c = v / 255;
    return dark ? [...LUM.map((l) => -c * l), 0, c] : [...LUM.map((l) => c * l), 0, 0];
  });
  return [...rows, [0, 0, 0, 1, 0]].map((r) => r.map((x) => +x.toFixed(4)).join(' ')).join('  ');
}
const PAINT_FILTERS = [
  ['jq-paint-lb', PIECE_BLUE, false],
  ['jq-paint-db', PIECE_BLUE, true],
  ['jq-paint-lr', PIECE_RED, false],
  ['jq-paint-dr', PIECE_RED, true],
].map(([id, rgb, dark]) => ({ id, values: paintMatrix(rgb, dark) }));
function PaintDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      {PAINT_FILTERS.map((f) => (
        <filter key={f.id} id={f.id} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={f.values} />
        </filter>
      ))}
    </svg>
  );
}
const ringKey = (n) => `${n.pieces.w.join('')}|${n.pieces.b.join('')}`;

// Motion: the square's own paint (last move, rings, the control tint through
// --tint, registered in globals.css so it can transition) eases instead of
// jumping, so after a move you see the control shift rather than blink.
const SQUARE_MOTION = '--tint 320ms ease, box-shadow 200ms ease-out, background-color 200ms ease-out';

const Square = forwardRef(function Square({ children, square, squareColor, style }, ref) {
  const { badge, dots, verdicts, ghost, counts, coords, spot, rings, iconSet, kings, picks } = useContext(SquareCtx);
  const pick = picks && picks[square];
  const n = counts && counts[square];
  const ring = rings && rings.map[square];
  const reach = style?.['--reach'];
  const w = style?.width || 48;
  const lit = spot === square;
  const glow = style?.['--glow'];
  const mark = kings && kings[square];
  return (
    <div
      ref={ref}
      style={{
        ...style,
        position: 'relative',
        backgroundImage: glow ? `linear-gradient(var(--tint), var(--tint)), ${GLOW[glow]}` : 'linear-gradient(var(--tint), var(--tint))',
        transition: SQUARE_MOTION,
      }}
    >
      {children}
      {glow === 'mate' && <span key="flash" className="sq-flash" />}
      {ring && rings.ui === 'rows' && <RingRows key={ringKey(ring)} n={ring} bottom={rings.bottom} set={iconSet} />}
      {ring && rings.ui !== 'rows' && (
        <Ring key={ringKey(ring)} n={ring} bottom={rings.bottom} inset={style?.boxShadow ? 7 : 0} set={rings.ui === 'frames' ? null : iconSet} big={rings.ui === 'tap'} />
      )}
      {reach && <span className={`sq-reach ${reach}`} />}
      {ring?.icon && rings.ui === 'frames' && (
        <span key={ring.icon} className={`sq-threat ${ring.icon[0] === rings.bottom ? 'mine' : 'theirs'}`}>
          <img src={pieceUrl(iconSet, ring.icon)} alt="" />
        </span>
      )}
      {(coords || lit) && (
        <span
          className={`sq-coord ${squareColor === 'white' ? 'on-light' : 'on-dark'}${lit ? ' lit' : ''}`}
          style={{ fontSize: Math.max(8, Math.min(12, Math.round(w * 0.17))) }}
        >
          {square}
        </span>
      )}
      {lit && <span key={square} className="sq-spot" />}
      {ghost && ghost.square === square && <img key={ghost.code} className="sq-ghost" data-pc={ghost.code} src={pieceUrl(iconSet, ghost.code)} alt="" />}
      {dots && dots[square] && !(ghost && ghost.square === square) && (
        <span className={`sq-dot${dots[square] === 'capture' ? ' capture' : ''}${verdicts?.[square] ? ` v-${verdicts[square]}` : ''}`} />
      )}
      {n && (
        <span className="sq-count" style={{ fontSize: Math.max(8, Math.min(13, Math.round(w * 0.2))) }}>
          {/* keyed by value: a number that changes ticks in, the rest stay put */}
          {n.w > 0 && <i key={`w${n.w}`} className="w">{n.w}</i>}
          {n.b > 0 && <i key={`b${n.b}`} className="b">{n.b}</i>}
        </span>
      )}
      {badge && badge.square === square && (
        <span key={badge.key || badge.cls} className="sq-badge">
          <ClassIcon cls={badge.cls} size="100%" title={false} />
        </span>
      )}
      {pick && !(badge && badge.square === square) && (
        <span key={pick.label} className="sq-pick" style={{ background: pick.color, fontSize: Math.max(9, Math.min(13, Math.round(w * 0.22))) }}>{pick.label}</span>
      )}
      {mark && <KingMark key={mark} kind={mark} />}
    </div>
  );
});

// react-chessboard's customPieces for a piece set (user menu → Piezas), built
// once per set: a new object on every render would make it rebuild its piece map
// each time. The built-in set → undefined, react-chessboard draws its own.
const pieceRenderers = {};
function piecesFor(set) {
  if (isBuiltinSet(set)) return undefined;
  if (!pieceRenderers[set]) {
    pieceRenderers[set] = Object.fromEntries(
      PIECE_CODES.map((code) => {
        const backgroundImage = `url(${pieceUrl(set, code)})`;
        const render = ({ squareWidth }) => (
          <div data-pc={code} style={{ width: squareWidth, height: squareWidth, backgroundImage, backgroundSize: 'cover' }} />
        );
        return [code, render];
      })
    );
  }
  return pieceRenderers[set];
}

const toUci = (from, to, piece, fen) => {
  const c = new Chess(fen);
  const p = c.get(from);
  const promo = p && p.type === 'p' && (to[1] === '8' || to[1] === '1') ? 'q' : '';
  return `${from}${to}${promo}`;
};

// fen, orientation        — position + which side is at the bottom
// movable                 — 'w' | 'b' | 'both' | null: who may be moved
// onMove(uci) -> bool     — a legal move was made; return false to refuse it
// lastMove {from,to}      — highlighted, tinted by `tint` (a CSS color) if given
// badge {square,cls,key}  — classification badge
// picks {[sq]: {label,color}} — numbered chips where the engine's top moves go
//                           (Jugar's «Ver las mejores»), the arrow's color
// result                  — how the game ended, marked on the kings (KingMark):
//                           { winner: 'w'|'b'|null, reason } (a resignation or a
//                           timeout the FEN can't tell); undefined = read it from
//                           the FEN (mate, stalemate, bare kings); null = nothing
// arrows [[from,to,color]]
// lines [{from,to,color,knight,kind}] — paths without arrowhead tracing how a
//                           piece reaches a square (MoveLines; kinds in lib/aids.js)
// squareStyles            — extra per-square styles (threat rings…)
// onSquareClick(sq)       — takes over taps (the review inspects squares itself)
// onDeselect()            — a right click on a square: drop what's selected or
//                           inspected (the review keeps its own inspected square)
// inspectedSquare         — the square the review inspects (with onSquareClick),
//                           for the aids that draw on it (ringUi 'tap')
// aids                    — the # aids (lib/aids.js) or null: numbers and tint
//                           from the control map (lib/control.js); without
//                           onSquareClick, a tapped square is inspected here
//                           (rings + lines) and own pieces still move
export function Board({
  fen,
  orientation = 'white',
  movable = null,
  onMove,
  lastMove = null,
  tint = null,
  badge = null,
  picks = null,
  result = undefined,
  arrows = [],
  lines = null,
  squareStyles = null,
  onSquareClick = null,
  onDeselect = null,
  inspectedSquare = null,
  aids = null,
  // 220 ms: slow enough to follow which piece went where, not enough to wait for
  animationDuration = 220,
  id,
}) {
  const [selected, setSelected] = useState(null);
  const [inspected, setInspected] = useState(null); // aids on, no onSquareClick
  const [dragFrom, setDragFrom] = useState(null); // the piece being dragged
  const [hover, setHover] = useState(null); // «¿Y si…?»: the square looked at
  // Right-click arrows: react-chessboard keeps them (and clears them on a click,
  // a move or new `arrows`), but draws them straight; BoardArrows draws them
  // instead, knights in their L. `drawing` is the one being dragged out.
  const [userArrows, setUserArrows] = useState([]);
  const [drawing, setDrawing] = useState(null);
  useEffect(() => { setSelected(null); setInspected(null); setHover(null); }, [fen]);
  useEffect(() => { if (!aids) setInspected(null); }, [aids]);
  // A phone has no hover: there the first tap on a square looks, the second plays.
  const [noHover, setNoHover] = useState(false);
  useEffect(() => { setNoHover(window.matchMedia('(hover: none)').matches); }, []);
  const pieceSet = usePieceSet();

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return null;
    }
  }, [fen]);
  const turn = chess?.turn();
  const kingInfo = useMemo(() => kingState(chess, result), [chess, result]);
  const canMove = (color) => movable === 'both' || movable === color;

  // «¿Y si…?» (aids.whatif, lib/whatIf.js): picking up one of your pieces
  // colours its moves by what they'd do (green wins or threatens, red loses
  // it, orange leaves another piece loose); hovering one (dragging over it, or
  // a first tap on a phone) says why, rings what it touches and shows the piece
  // there. whatifUi: 'dots' (only the colours) · 'preview' (+ that) · 'map'
  // (+ the numbers / colours / frames of the position after the move).
  const wiUi = aids?.whatifUi || 'preview';
  const from = selected || dragFrom;
  const fromPiece = from && chess ? chess.get(from) : null;
  const whatif = !!aids?.whatif && !!onMove && !!fromPiece && fromPiece.color === turn && canMove(fromPiece.color);
  const verdicts = useMemo(() => (whatif ? verdictsFrom(fen, from) : null), [whatif, fen, from]);
  const preview = useMemo(() => {
    if (!verdicts || wiUi === 'dots' || !hover || !verdicts[hover]) return null;
    const r = moveOutcome(fen, from, hover);
    return r && { ...r, from, to: hover, code: fromPiece.color + (r.san.includes('=') ? 'Q' : fromPiece.type.toUpperCase()) };
  }, [verdicts, wiUi, hover, fen, from, fromPiece]);
  useEffect(() => { setHover(null); }, [from]);

  // The aids read the position after the move while it's being looked at
  // ('map'); the pieces stay where they are.
  const mapFen = preview && wiUi === 'map' ? preview.fenAfter : fen;
  const border = aids?.tint && aids.tintStyle === 'border';
  const map = useMemo(() => (aids && (aids.counts || aids.tint) ? (border ? controlDetail(mapFen) : controlMap(mapFen)) : null), [aids, border, mapFen]);
  const counts = aids?.counts ? map : null;
  const tints = aids?.tint && !border ? map : null;
  const fillUi = aids?.fillUi || 'pieces';
  const grey = !!tints && fillUi !== 'soft';
  const paint = grey && fillUi === 'pieces';
  const bottomSide = orientation === 'white' ? 'w' : 'b';
  // Looking at a move hides the tapped square's lines: one question at a time.
  const decor = useMemo(() => (aids && inspected && !preview ? inspectDecor(fen, inspected, aids) : null), [aids, inspected, fen, preview]);
  const coords = aids?.coords === 'all';
  const spot = useSpot();
  // «Bordes»: the ring on every square someone reaches (or only the inspected
  // one, ringUi 'tap'), and for 'frames' in the corner the cheapest enemy piece
  // that would take there — enemy of the piece standing on it, or on an empty
  // square of the side at the top (where could I go?).
  const ringUi = aids?.ringUi || 'icons';
  const focus = onSquareClick ? inspectedSquare : inspected;
  const rings = useMemo(() => {
    if (!border || !map) return null;
    const bottom = orientation === 'white' ? 'w' : 'b';
    const top = bottom === 'w' ? 'b' : 'w';
    let pos = null;
    try { pos = new Chess(mapFen); } catch { /* bad fen: no icons */ }
    const out = {};
    for (const [sq, n] of Object.entries(map)) {
      if (ringUi === 'tap' && sq !== focus) continue;
      const on = pos?.get(sq);
      const enemy = on ? (on.color === 'w' ? 'b' : 'w') : top;
      const first = n.first?.[enemy];
      out[sq] = { w: n.w, b: n.b, pieces: n.pieces, icon: first ? `${enemy}${first.toUpperCase()}` : null };
    }
    return { map: out, bottom, ui: ringUi };
  }, [border, map, orientation, mapFen, ringUi, focus]);

  const dots = useMemo(() => {
    const at = whatif ? from : selected;
    if (!at || !chess) return null;
    const out = {};
    for (const m of chess.moves({ square: at, verbose: true })) out[m.to] = m.captured ? 'capture' : 'move';
    return out;
  }, [whatif, from, selected, chess]);

  const tryMove = useCallback(
    (from, to) => {
      if (!chess || !onMove) return false;
      const uci = toUci(from, to, null, fen);
      const legal = chess.moves({ verbose: true }).some((m) => m.from === from && m.to === to);
      if (!legal) return false;
      return onMove(uci) !== false;
    },
    [chess, fen, onMove]
  );

  const handleClick = useCallback(
    (sq) => {
      if (onSquareClick) return onSquareClick(sq);
      if (!chess) return;
      if (selected && dots && dots[sq]) {
        if (whatif && noHover && wiUi !== 'dots' && hover !== sq) {
          setHover(sq);
          return;
        }
        tryMove(selected, sq);
        setSelected(null);
        return;
      }
      // An own piece is selected (and, with the aids on, inspected too); any
      // other tap inspects the square, or clears it when tapped again.
      const p = chess.get(sq);
      if (movable && p && p.color === turn && canMove(p.color)) {
        const next = sq === selected ? null : sq;
        setSelected(next);
        if (aids) setInspected(next);
        return;
      }
      setSelected(null);
      if (aids) setInspected((cur) => (cur === sq ? null : worthLooking(fen, sq) ? sq : null));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onSquareClick, chess, movable, selected, dots, tryMove, turn, aids, fen, whatif, noHover, wiUi, hover]
  );

  const styles = useMemo(() => {
    const out = {};
    const add = (sq, st) => { out[sq] = { ...(out[sq] || {}), ...st }; };
    if (lastMove) {
      const hl = tint ? `color-mix(in srgb, ${tint} 42%, transparent)` : 'var(--board-hl)';
      const hlFrom = tint ? `color-mix(in srgb, ${tint} 26%, transparent)` : 'var(--board-hl)';
      add(lastMove.from, { backgroundColor: hlFrom });
      add(lastMove.to, { backgroundColor: hl });
    }
    if (selected) add(selected, { backgroundColor: 'rgba(255, 255, 255, 0.28)' });
    if (tints) {
      // Every square someone hits gets a tint: blue for the bottom side, red for
      // the top. A square only one side sees stays faint (each side owns its
      // camp); a contested one mixes the two by how many pieces each brings —
      // 3 v 1 reads almost blue, 2 v 2 purple — and darkens with the crowd.
      // A gradient, not backgroundColor: it layers over the last-move highlight.
      // On the grey board ('pieces' / 'board') the colours can be much
      // stronger: nothing else on it competes with them.
      const bottom = bottomSide;
      const top = bottom === 'w' ? 'b' : 'w';
      const BLUE = grey ? FILL_BLUE : [91, 155, 213];
      const RED = grey ? FILL_RED : [235, 87, 87];
      for (const [sq, n] of Object.entries(tints)) {
        const total = n[bottom] + n[top];
        if (!total) continue;
        const share = n[bottom] / total; // 1 = all ours, 0 = all theirs
        const rgb = BLUE.map((b, i) => Math.round(b * share + RED[i] * (1 - share)));
        const a = grey
          ? n.w && n.b ? Math.min(0.72, 0.5 + 0.06 * (total - 2)) : Math.min(0.46, 0.3 + 0.06 * (total - 1))
          : n.w && n.b ? Math.min(0.42, 0.2 + 0.05 * (total - 2)) : Math.min(0.2, 0.1 + 0.04 * (total - 1));
        // --tint, painted by Square as a gradient (so it layers over the
        // last-move highlight) and transitioned (it's a registered property).
        add(sq, { '--tint': `rgba(${rgb.join(', ')}, ${a.toFixed(2)})` });
      }
    }
    if (aids?.danger && chess) for (const h of hangingPieces(fen)) add(h.square, { boxShadow: band(RED) });
    if (decor) for (const [sq, st] of Object.entries(decor.styles)) add(sq, st);
    if (preview) {
      for (const [sq, m] of Object.entries(preview.marks)) add(sq, { boxShadow: band(m === 'bad' ? RED : GREEN) });
      add(preview.from, { backgroundColor: 'rgba(255, 255, 255, 0.18)' });
    }
    if (squareStyles) for (const [sq, st] of Object.entries(squareStyles)) add(sq, st);
    if (kingInfo?.check) add(kingInfo.check, { '--glow': 'check' });
    if (kingInfo?.mated) add(kingInfo.mated, { '--glow': 'mate' });
    return out;
  }, [lastMove, tint, selected, squareStyles, tints, grey, bottomSide, decor, preview, aids, chess, fen, kingInfo]);
  const allLines = decor?.lines.length ? [...decor.lines, ...(lines || [])] : lines;

  // The corner icons come from the chosen piece set; the built-in one has no
  // files, so Mérida stands in (at that size the two look alike).
  const iconSet = isBuiltinSet(pieceSet) ? 'merida' : pieceSet;
  const ghost = preview ? { square: preview.to, code: preview.code } : null;
  const kings = kingInfo && Object.keys(kingInfo.marks).length ? kingInfo.marks : null;
  const ctx = useMemo(() => ({ badge, dots, verdicts, ghost, counts, coords, spot, rings, iconSet, kings, picks }), [badge, dots, verdicts, ghost?.square, ghost?.code, counts, coords, spot, rings, iconSet, kings, picks]); // eslint-disable-line react-hooks/exhaustive-deps
  // The «¿Y si…?» note sits over the half of the board away from the square.
  const noteTop = preview && (orientation === 'white' ? +preview.to[1] <= 4 : +preview.to[1] >= 5);

  return (
    <SquareCtx.Provider value={ctx}>
      <div
        className={`board-wrap${grey ? ' dominio' : ''}${paint ? ` paint bottom-${bottomSide}` : ''}`}
        onMouseDownCapture={(e) => {
          const sq = e.button === 2 && e.target.closest?.('[data-square]')?.dataset.square;
          if (sq) setDrawing({ from: sq, to: sq });
        }}
        onMouseOverCapture={(e) => {
          if (!drawing || e.buttons !== 2) return;
          const sq = e.target.closest?.('[data-square]')?.dataset.square;
          if (sq && sq !== drawing.to) setDrawing({ from: drawing.from, to: sq });
        }}
        onMouseUpCapture={(e) => { if (e.button === 2) setDrawing(null); }}
        onMouseLeave={() => setDrawing(null)}
      >
        {paint && <PaintDefs />}
        <Chessboard
          id={id}
          position={fen}
          boardOrientation={orientation}
          arePiecesDraggable={!!movable && !!onMove}
          isDraggablePiece={({ piece }) => !!movable && piece[0] === turn && canMove(piece[0])}
          onPieceDragBegin={(piece, sq) => { setSelected(null); setDragFrom(sq); }}
          onPieceDragEnd={() => { setDragFrom(null); setHover(null); }}
          onDragOverSquare={(sq) => setHover(sq)}
          onMouseOverSquare={(sq) => { if (!noHover) setHover(sq); }}
          onMouseOutSquare={() => { if (!noHover && !dragFrom) setHover(null); }}
          onPieceDrop={(from, to) => tryMove(from, to)}
          onSquareClick={handleClick}
          onSquareRightClick={() => { setSelected(null); setInspected(null); if (onDeselect) onDeselect(); }}
          autoPromoteToQueen
          animationDuration={animationDuration}
          customLightSquareStyle={{ backgroundColor: 'var(--board-light)' }}
          customDarkSquareStyle={{ backgroundColor: 'var(--board-dark)' }}
          customSquareStyles={styles}
          customSquare={Square}
          customPieces={piecesFor(pieceSet)}
          customArrows={arrows}
          onArrowsChange={setUserArrows}
          customBoardStyle={{ borderRadius: 0 }}
          customNotationStyle={{ fontSize: 11, fontWeight: 600, fontFamily: 'var(--font-sans)' }}
          showBoardNotation={!coords}
          customDropSquareStyle={{ boxShadow: 'inset 0 0 0 4px rgba(255, 255, 255, 0.55)' }}
        />
        {allLines && allLines.length > 0 && <MoveLines lines={allLines} orientation={orientation} />}
        <BoardArrows arrows={arrows} user={userArrows} drawing={drawing} orientation={orientation} />
        {preview && (
          <div key={`${preview.from}${preview.to}`} className={`whatif-note v-${preview.verdict}${noteTop ? ' top' : ''}`}>
            <span className="san"><Prose text={`⟦${preview.san}⟧`} /></span>
            <span className="say">
              {preview.notes.slice(0, 3).map((n, i) => <span key={i}><Prose text={n} /> </span>)}
              {noHover && <span className="again">{t('Toca otra vez para jugarla.')}</span>}
            </span>
          </div>
        )}
      </div>
    </SquareCtx.Provider>
  );
}

// Vertical eval bar beside the board; the number sits at the winning side's end.
// enter — ease in when it appears (the # panel's «Barra» turns it on and off)
export function EvalBar({ ev, orientation = 'white', enter = false }) {
  const pct = ev ? winPct(ev) : 50;
  const whiteAtBottom = orientation === 'white';
  const whiteBetter = pct >= 50;
  // No sign: which end the number sits at already says who is better.
  // Two digits lose the decimal («12», not «12.4»): it has to fit 14 px.
  const label = ev ? evalText(ev).replace(/^[+-]/, '').replace(/^(\d{2,})\.\d$/, '$1') : '';
  return (
    <div className={`evalbar${enter ? ' enter' : ''}`} title={ev ? evalText(ev) : ''} style={{ alignSelf: 'stretch' }}>
      <div
        className="white-share"
        style={whiteAtBottom ? { height: `${pct}%` } : { height: `${pct}%`, top: 0, bottom: 'auto' }}
      />
      {label && (
        <span
          className="label"
          style={{
            [whiteBetter === whiteAtBottom ? 'bottom' : 'top']: 4,
            color: whiteBetter ? '#2b2b30' : '#ececea',
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}

// Square centre in a 0..8 box, as seen from `orientation` (a1 bottom-left for white).
function centre(sq, orientation) {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  return orientation === 'white' ? [f + 0.5, 7.5 - r] : [7.5 - f, r + 0.5];
}

// Arrows: the `arrows` prop (engine, threats, hints) and the ones drawn with the
// right button, with react-chessboard's look (its own layer is hidden in
// globals.css) but knights in their L — two squares along the long side, then
// one, like the lines of the # aids and the opening diagrams (2026-12-04).
const ARROW_DEFAULT = 'rgb(255, 170, 0)'; // react-chessboard's colour for drawn arrows
const knightJump = (from, to) => {
  const df = Math.abs(from.charCodeAt(0) - to.charCodeAt(0));
  const dr = Math.abs(Number(from[1]) - Number(to[1]));
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
};
function arrowGeometry(from, to, orientation, crowded) {
  const a = centre(from, orientation);
  const b = centre(to, orientation);
  const pts = knightJump(from, to)
    ? [a, Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]], b]
    : [a, b];
  const p = pts[pts.length - 2];
  const len = Math.hypot(b[0] - p[0], b[1] - p[1]);
  const u = [(b[0] - p[0]) / len, (b[1] - p[1]) / len];
  const tip = [b[0] - u[0] * (crowded ? 0.36 : 0.1), b[1] - u[1] * (crowded ? 0.36 : 0.1)];
  const base = [tip[0] - u[0] * 0.36, tip[1] - u[1] * 0.36];
  const n = [-u[1] * 0.25, u[0] * 0.25];
  const f = (q) => `${q[0].toFixed(3)} ${q[1].toFixed(3)}`;
  return {
    d: 'M' + [...pts.slice(0, -1), base].map(f).join(' L'),
    head: [tip, [base[0] + n[0], base[1] + n[1]], [base[0] - n[0], base[1] - n[1]]].map(f).join(' '),
  };
}
function BoardArrows({ arrows, user, drawing, orientation }) {
  const all = [
    ...user.map(([from, to, color]) => ({ from, to, color })),
    ...(arrows || []).map(([from, to, color]) => ({ from, to, color })),
  ].filter((x) => x.from && x.to && x.from !== x.to);
  const live = drawing && drawing.from !== drawing.to ? { from: drawing.from, to: drawing.to, live: true } : null;
  if (!all.length && !live) return null;
  return (
    <svg
      viewBox="0 0 8 8"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 10 }}
    >
      {[...all, ...(live ? [live] : [])].map((x, i) => {
        // Several arrows into one square: shorter, so the heads don't pile up.
        const crowded = !x.live && all.some((y) => y.to === x.to && y.from !== x.from);
        const g = arrowGeometry(x.from, x.to, orientation, crowded);
        const color = x.color || ARROW_DEFAULT;
        return (
          <g key={`${x.from}${x.to}${x.live ? '-live' : i}`} opacity={x.live ? 0.5 : 0.72} fill={color}>
            <path d={g.d} fill="none" stroke={color} strokeWidth={x.live ? 0.18 : 0.2} strokeLinejoin="round" />
            <polygon points={g.head} />
          </g>
        );
      })}
    </svg>
  );
}

// The overlay behind `lines` ({ from, to, color, knight, kind, side, tip }): an
// SVG over the whole board, taps go through it. Thickness says how direct it is
// (kinds in lib/aids.js inspectDecor): a solid thick line hits the square now; a
// dashed, thinner one waits behind another piece; a dotted one is a pawn that can
// walk there without guarding it; a hairline, the piece's colour but fainter, is
// where a piece would go next. Centre to centre, unbroken (on purpose:
// lines that stop short read as dashes). A dark under-stroke keeps them visible
// on light and dark squares. Knights get their L: two squares along the long
// axis, then one — also in the follow-ups. `side` (±1) nudges a line a hair to
// one side of its path: an attacker's and a defender's follow-ups often run over
// the same squares, and on top of each other red and blue turn into one grey line.
const LINE = {
  main: { w: 0.055, under: 0.1, dot: 0.06 },
  xray: { w: 0.034, under: 0.07, dot: 0.045, dash: '0.1 0.075' },
  push: { w: 0.05, under: 0.085, dash: '0.001 0.11' },
  next: { w: 0.022, under: 0.05, shade: 'rgba(0, 0, 0, 0.2)' },
  // The tapped piece's own (aids.own), yellow, out of the square: solid up to
  // the first piece (or a dot where the line ends on an empty square), dashed on
  // to the one behind, dotted for a pawn's pushes.
  own: { w: 0.045, under: 0.085, tip: 0.06 },
  oxray: { w: 0.03, under: 0.065, dash: '0.1 0.075' },
  opush: { w: 0.05, under: 0.085, dash: '0.001 0.11' },
};
const ORDER = { next: 0, push: 1, opush: 1, oxray: 2, xray: 2, own: 2.5, main: 3 }; // drawn bottom to top

function MoveLines({ lines, orientation }) {
  const paths = lines.map(({ from, to, color, knight, kind: k, thin, side, tip }) => {
    const kind = k || (thin ? 'next' : 'main');
    const L = LINE[kind];
    const a = centre(from, orientation);
    const b = centre(to, orientation);
    let pts = [a, b];
    if (knight) pts = [a, Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]], b];
    if (side) {
      const o = side * 0.03;
      const normal = (p, q) => {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [(-(q[1] - p[1]) / l) * o, ((q[0] - p[0]) / l) * o];
      };
      const ns = pts.slice(1).map((q, i) => normal(pts[i], q));
      // Each point moves with the segments it belongs to (a right-angle corner
      // with both, which keeps the L square).
      pts = pts.map((p, i) => {
        const n = [ns[i - 1], ns[i]].filter(Boolean);
        return [p[0] + n.reduce((a, v) => a + v[0], 0), p[1] + n.reduce((a, v) => a + v[1], 0)];
      });
    }
    return { d: 'M' + pts.map((p) => `${p[0]} ${p[1]}`).join(' L'), color, kind, L, start: pts[0], end: tip ? pts[pts.length - 1] : null, key: `${kind}${color}${from}${to}` };
  });
  paths.sort((x, y) => ORDER[x.kind] - ORDER[y.kind]);
  // Motion, in the order it reads: the pieces that hit the square draw
  // themselves from the piece (pathLength = 1, so the dash trick needs no
  // measuring), then the ones waiting behind and the pawns that can walk there
  // fade in, then where they'd go. Keyed by squares: a line that stays on screen
  // doesn't redraw.
  const n = { main: 0, xray: 0, push: 0, next: 0, own: 0, oxray: 0, opush: 0 };
  const mains = Math.min(paths.filter((p) => p.kind === 'main').length, 4);
  const later = 120 + mains * 60;
  const base = { main: 0, own: 0, xray: later, push: later, oxray: later, opush: later, next: 200 + mains * 60 };
  const step = { main: 60, own: 30, xray: 50, push: 50, oxray: 40, opush: 40, next: 14 };
  return (
    <svg
      viewBox="0 0 8 8"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 5 }}
    >
      {paths.map((p) => {
        const delay = base[p.kind] + Math.min(n[p.kind]++, 12) * step[p.kind];
        const draw = !p.L.dash; // dashes can't use the dash trick: they fade in
        const dash = p.L.dash ? { strokeDasharray: p.L.dash } : undefined;
        return (
          <g key={p.key} className={`ml ${p.kind}${draw ? '' : ' fade'}`} style={{ '--d': `${delay}ms` }} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={p.d} pathLength={draw ? 1 : undefined} stroke={p.L.shade || 'rgba(0, 0, 0, 0.35)'} strokeWidth={p.L.under} style={dash} />
            <path d={p.d} pathLength={draw ? 1 : undefined} stroke={p.color} strokeWidth={p.L.w} opacity="0.95" style={dash} />
            {p.L.dot && <circle cx={p.start[0]} cy={p.start[1]} r={p.L.dot} fill={p.color} />}
            {p.end && <circle className="tip" cx={p.end[0]} cy={p.end[1]} r={p.L.tip} fill={p.color} stroke="rgba(0, 0, 0, 0.35)" strokeWidth="0.015" />}
          </g>
        );
      })}
    </svg>
  );
}
