# Tableros con textura

Los tableros «Con textura» del menú de la cuenta → **Tablero y piezas**
(`lib/boardThemes.js`). Son las imágenes de tablero de
[lichess](https://github.com/lichess-org/lila/tree/master/public/images/board)
(commit `bd2a337`, 2026-12-01), copiadas tal cual con otro nombre. Según el
`COPYING.md` de lila, `public/images/board` es de «the lila authors and
pirouetti», **AGPLv3+** (salvo `svg/chessboart.svg`, que no se usa). Las de
chess.com no se pueden usar: tienen copyright.

| Fichero | En el menú | Original en lila |
|---|---|---|
| `walnut.jpg` | Nogal | `wood4.jpg` |
| `oak.jpg` | Roble | `wood3.jpg` |
| `teak.jpg` | Teca | `wood.jpg` |
| `maple.jpg` | Arce | `maple.jpg` |
| `cherry.jpg` | Cerezo | `maple2.jpg` |
| `marble.jpg` | Mármol | `blue-marble.jpg` |
| `jade.jpg` | Jade | `marble.jpg` |
| `stone.jpg` | Piedra | `olive.jpg` |
| `metal.jpg` | Metal | `metal.jpg` |
| `ice.jpg` | Hielo | `blue3.jpg` |
| `canvas.jpg` | Lienzo | `canvas2.jpg` |
| `leather.jpg` | Cuero | `leather.jpg` |
| `vinyl.png` | Vinilo | `green-plastic.png` |
| `lilac.png` | Lila | `purple-diag.png` |
| `candy.png` | Chuche | `pink-pyramid.png` |

Cada imagen es **el tablero entero** (8×8, a8 clara arriba a la izquierda): con
las negras abajo no hay que girarla, porque la esquina de abajo a la izquierda es
oscura en los dos sentidos. Los `*.thumb.jpg` son las muestras del menú: las
cuatro primeras casillas de las dos filas de arriba, a 128×64 (se hacen con PIL:
`crop` de 4×2 casillas + `resize` LANCZOS, calidad 82).

**Añadir uno**: copia la imagen aquí, haz su muestra y añade una línea a `BOARDS`
en `lib/boardThemes.js` con `img`, y `light`/`dark` = el color medio de sus
casillas claras y oscuras (lo que usan la notación del borde y las muestras de
piezas). Fuera se quedaron `wood2`, `grey`, `blue2` (apagadas, casi iguales a
otras), `horsey` (necesita sus propias imágenes de resaltado) y `ncf-board`.
