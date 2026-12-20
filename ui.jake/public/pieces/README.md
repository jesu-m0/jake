# Piezas del tablero

Los juegos de piezas del menú de la cuenta → **Tablero y piezas** (`lib/pieces.js`).
Son los ficheros de [lichess](https://github.com/lichess-org/lila/tree/master/public/piece),
copiados tal cual (sin modificar): los nueve primeros del commit `63ce123`
(2026-11-19) y los demás del `bd2a337` (2026-12-01). Cada uno conserva su
licencia, que **no es la de Jake** (AGPL-3.0): las NC («non-commercial») no se
pueden usar con ánimo de lucro. Si vas a usar Jake así, quita esas carpetas y
sus entradas de `lib/pieces.js`.

| Carpeta | En el menú | Autor | Licencia |
|---|---|---|---|
| `cburnett` | Clásicas | [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett) | [GPLv2+](https://www.gnu.org/licenses/gpl-2.0.txt) |
| `merida` | Mérida | Armando Hernandez Marroquin | [GPLv2+](https://www.gnu.org/licenses/gpl-2.0.txt) |
| `alpha` | Alpha | Eric Bentzen | «free for personal non commercial use» |
| `maestro` | Maestro | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `staunty` | Staunty | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `cardinal` | Cardinal | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `california` | California | [Jerry S.](https://sites.google.com/view/jerrychess/home) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `fresca` | Fresca | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `pixel` | Píxel | therealqtpi | [AGPLv3+](https://www.gnu.org/licenses/agpl-3.0.txt) |
| `leipzig` | Leipzig | Armando Hernandez Marroquin | «freeware» |
| `chess7` | Chess7 | [Style-7](http://www.styleseven.com/) | «freeware» |
| `companion` | Companion | David L. Brown | «freeware» |
| `icpieces` | IC | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `monarchy` | Monarquía | [slither77](https://github.com/slither77) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) — son `.webp`, no SVG |
| `caliente` | Caliente | [avi](https://github.com/avi-0/caliente) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `gioco` | Gioco | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `tatiana` | Tatiana | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `cooke` | Cooke | [fejfar](https://github.com/fejfar) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `chessnut` | Chessnut | [Alexis Luengas](https://github.com/LexLuengas) | [Apache 2.0](https://github.com/LexLuengas/chessnut-pieces/blob/master/LICENSE.txt) |
| `fantasy` | Fantasía | [Maurizio Monge](https://github.com/maurimo/chess-art) | [MIT](https://github.com/maurimo/chess-art/blob/main/LICENSE) |
| `spatial` | Espacial | [Maurizio Monge](https://github.com/maurimo/chess-art) | [MIT](https://github.com/maurimo/chess-art/blob/main/LICENSE) |
| `celtic` | Celta | [Maurizio Monge](https://github.com/maurimo/chess-art) | [MIT](https://github.com/maurimo/chess-art/blob/main/LICENSE) |
| `dubrovny` | Dubrovny | sadsnake1 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `papercut` | Papel | [Nikolay Anzarov](https://nikoichu.itch.io/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `minimal-warmth` | Mínimas | [blunder_reign](https://lichess.org/@/blunder_reign) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `totoy` | Totoy | Kosal Sen | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `rhosgfx` | Rhos | [RhosGFX](https://rhosgfx.itch.io/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `horsey` | Horsey | cham, michael1241 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| `xkcd` | xkcd | [Randall Munroe](https://xkcd.com/about) | [CC BY-NC-SA 2.5](https://xkcd.com/license.html) |

`cburnett` solo trae los dos caballos: en el tablero, las «Clásicas» son las que
ya lleva dentro react-chessboard (el mismo diseño), y esta carpeta solo sirve para
la muestra del menú.

**Añadir un juego**: copia los 12 ficheros (`wP wN wB wR wQ wK bP bN bB bR bQ bK`) de
`lila/public/piece/<nombre>/` a una carpeta con el mismo nombre, añade una línea a
`PIECE_SETS` en `lib/pieces.js` (con su `group`, y `ext` si no son SVG) y otra a
esta tabla con el autor y la licencia que indica el `COPYING.md` de lila. Antes, mira que se lean en una casilla clara (las
blancas sin contorno desaparecen sobre el tablero Pizarra) y que el SVG no traiga
`<script>` ni referencias externas: se sirve desde el dominio de Jake. (Los de
`minimal-warmth` traen un `<foreignObject>` vacío de Illustrator: es inofensivo.)

**Descartados** (2026-12-01, con el resto de lila delante): `governor`, `kosal`,
`reillycraig` y `riohacha` no tienen licencia en el `COPYING.md`; `pirouetti` y
`chessboart`, blancas que casi desaparecen en una casilla clara; `letter`,
`shapes`, `disguised`, `kiwen-suwi`, `anarcandy` y `mono`, piezas que no se
reconocen a primera vista (un principiante tiene que saber qué es cada una);
`shahi-ivory-brown`, figuras del shatranj (el alfil es un elefante); `firi`,
negras doradas; `mpchess`, casi igual que las Clásicas.
