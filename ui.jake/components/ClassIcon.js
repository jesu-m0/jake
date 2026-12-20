import { CLASS_META } from '@/lib/format';

// The round classification badge (chess.com review style): class color +
// a white glyph. Same badge on the board's destination square, in the move
// list, in the coach and in the summary — one visual language everywhere.
// Color is never alone: the glyph differs per class too.

const TEXT = { brilliant: '!!', great: '!', inaccuracy: '?!', mistake: '?', blunder: '??' };

// Stroke glyphs drawn on the 24-grid, shrunk into the badge.
const GLYPH = {
  best: <path d="M12 4.6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.9l5-.7z" fill="#fff" stroke="none" />,
  excellent: (
    <g fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" transform="translate(4.2 4.2) scale(0.65)">
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </g>
  ),
  good: <path d="M7.5 12.4l3 3 6-6.2" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />,
  book: (
    <g fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" transform="translate(4.8 5) scale(0.6)">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </g>
  ),
  forced: <path d="M7 12h9.5M13 8l4 4-4 4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />,
  miss: <path d="M8.3 8.3l7.4 7.4M15.7 8.3l-7.4 7.4" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />,
};

export function ClassIcon({ cls, size = 18, title, style }) {
  const meta = CLASS_META[cls];
  if (!meta) return null;
  const text = TEXT[cls];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={title || meta.label}
      style={{ flex: 'none', display: 'block', ...style }}
    >
      {title !== false && <title>{title || meta.label}</title>}
      <circle cx="12" cy="12" r="12" fill={`var(${meta.cssVar})`} />
      {text ? (
        <text
          x="12"
          y="16.4"
          textAnchor="middle"
          fontSize={text.length > 1 ? 12.5 : 14}
          fontWeight="800"
          letterSpacing={text.length > 1 ? '-0.6' : '0'}
          fill="#fff"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {text}
        </text>
      ) : (
        GLYPH[cls]
      )}
    </svg>
  );
}
