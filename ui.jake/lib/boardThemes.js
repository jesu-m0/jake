// Board themes (user menu → Tablero y piezas), the ONE list: the menu's swatches
// and the CSS that paints the board both come from here. Plain data on purpose —
// app/layout.js (a server component) prints boardCss() into <head>, so the
// saved theme is right on the first paint, and it can't import React hooks.
// The picker's store is lib/boards.js.
//
// Plain boards are two colours. Textured ones are a picture of the whole board
// from lichess (public/boards/, AGPLv3+ — see the README there): Board.js puts
// it behind the squares and the squares go see-through. Their light/dark are the
// picture's average colours, for what still needs a flat colour (the rim
// notation, the piece swatches, the puzzle charts).

const HL = 'rgba(255, 213, 79, 0.5)';
const HL_WOOD = 'rgba(155, 199, 0, 0.42)'; // lichess's green, the one that reads on wood

export const BOARD_GROUPS = [
  { id: 'plain', label: 'Lisos' },
  { id: 'texture', label: 'Con textura' },
];

export const BOARDS = [
  { id: 'slate', label: 'Pizarra', light: '#dee3e6', dark: '#8ca2ad', hl: 'rgba(255, 213, 79, 0.45)' },
  { id: 'green', label: 'Verde', light: '#ebecd0', dark: '#739552' },
  { id: 'wood', label: 'Madera', light: '#f0d9b5', dark: '#b58863', hl: HL_WOOD },
  { id: 'blue', label: 'Azul', light: '#eae9d2', dark: '#4b7399' },
  { id: 'purple', label: 'Morado', light: '#efeff1', dark: '#8476ba' },
  { id: 'teal', label: 'Turquesa', light: '#e1ece8', dark: '#5f9b93' },
  { id: 'red', label: 'Rojo', light: '#f5dbc3', dark: '#bb5746' },
  { id: 'tournament', label: 'Torneo', light: '#ebece8', dark: '#316549' },
  { id: 'graphite', label: 'Grafito', light: '#c4c4c9', dark: '#82828a' },
  { id: 'lime', label: 'Lima', light: '#ffffdd', dark: '#86a666' },
  { id: 'sky', label: 'Cielo', light: '#e6f1fb', dark: '#6aa1d8' },
  { id: 'mint', label: 'Menta', light: '#e6f4ec', dark: '#6fb894' },
  { id: 'orange', label: 'Naranja', light: '#fce4b2', dark: '#d08b18' },
  { id: 'pink', label: 'Rosa', light: '#fbe3ea', dark: '#e38aa7' },
  { id: 'grape', label: 'Uva', light: '#9f90b0', dark: '#7d4a8d' },
  { id: 'khaki', label: 'Caqui', light: '#ececec', dark: '#c1c18e' },

  { id: 'walnut', label: 'Nogal', img: 'walnut.jpg', light: '#c3a36f', dark: '#7e5532', hl: HL_WOOD },
  { id: 'oak', label: 'Roble', img: 'oak.jpg', light: '#bdb4ab', dark: '#8b6b45', hl: HL_WOOD },
  { id: 'teak', label: 'Teca', img: 'teak.jpg', light: '#d7a257', dark: '#965220', hl: HL_WOOD },
  { id: 'maple', label: 'Arce', img: 'maple.jpg', light: '#dfbd90', dark: '#b97642', hl: HL_WOOD },
  { id: 'cherry', label: 'Cerezo', img: 'cherry.jpg', light: '#dfc59d', dark: '#ac765c', hl: HL_WOOD },
  { id: 'marble', label: 'Mármol', img: 'marble.jpg', light: '#e4e0d6', dark: '#959da9' },
  { id: 'jade', label: 'Jade', img: 'jade.jpg', light: '#829883', dark: '#647a63' },
  { id: 'stone', label: 'Piedra', img: 'stone.jpg', light: '#aca593', dark: '#837b69' },
  { id: 'metal', label: 'Metal', img: 'metal.jpg', light: '#c6c6c6', dark: '#8d8d8d' },
  { id: 'ice', label: 'Hielo', img: 'ice.jpg', light: '#c6cfd9', dark: '#5485b0' },
  { id: 'canvas', label: 'Lienzo', img: 'canvas.jpg', light: '#cbcedf', dark: '#71809b' },
  { id: 'leather', label: 'Cuero', img: 'leather.jpg', light: '#cecdc4', dark: '#bf8b13', hl: HL_WOOD },
  { id: 'vinyl', label: 'Vinilo', img: 'vinyl.png', light: '#eff5b2', dark: '#5a935d' },
  { id: 'lilac', label: 'Lila', img: 'lilac.png', light: '#e2d7ed', dark: '#977cb2' },
  { id: 'candy', label: 'Chuche', img: 'candy.png', light: '#ededbe', dark: '#f17675' },
].map((b) => ({ ...b, group: b.img ? 'texture' : 'plain' }));

export const DEFAULT_BOARD = 'slate';
export const BOARD_KEY = 'jake-board';

export const boardThumb = (b) => (b.img ? `/boards/${b.img.replace(/\.\w+$/, '')}.thumb.jpg` : null);

// The rules for every theme. The default's colours are also on :root in
// globals.css, so a page without data-board still has a board.
export function boardCss() {
  return BOARDS.map((b) => {
    const sel = `html[data-board='${b.id}']`;
    let css = `${sel}{--board-light:${b.light};--board-dark:${b.dark};--board-hl:${b.hl || HL}}`;
    // «Colores» (.dominio) turns any board grey: the picture stays out of it.
    if (b.img) {
      css += `${sel} .board-wrap:not(.dominio) [data-boardid]{background:url(/boards/${b.img}) 0 0/100% 100%}`;
      css += `${sel} .board-wrap:not(.dominio) [data-square-color]{background-color:transparent!important}`;
    }
    return css;
  }).join('\n');
}
