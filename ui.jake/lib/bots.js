// The rivals of /jugar: bots, each one a mascot (components/mascots) with its
// own way of playing, like chess.com's bots. Weakest to strongest, in four
// tiers (TIERS) of rivals of a similar strength but a different style —
// 2026-11-26: «varios bots con ELO parecido pero con estilos distintos, al
// final jugar siempre contra el mismo cansa».
//
// What makes each one itself, all deterministic and in the client:
//   - book   — the openings it likes, as SAN lines from the start. `*` stands
//              for any move of yours, so «e4 * Qh5 * Bc4 * Qxf7#» is the
//              Scholar's mate whatever you answer (it plays its move if it's
//              legal; the first time it isn't, the line is over). Only from the
//              usual starting position.
//   - like   — its tastes, in centipawns: a bonus added to the engine's score of
//              each move before picking (lib/weakBot.js's softmax over the top
//              lines), so a 60 on `knight` makes a knight move that is 60 cp worse
//              as likely as the best one. The traits are `traitsOf` below.
//   - slip   — how often it plays a PLAUSIBLE move without looking at its safety
//              (its typical error). The plausible move follows its tastes too:
//              Urraca's slips are captures, Croac's are knight jumps.
//   - temp   — how much worse moves it still plays (softmax temperature, cp).
//   - ms     — engine time per move (/analysis/position, MultiPV 5).
//   - skill  — instead of all that, Stockfish's own Skill Level (/play/move).
//   - fast   — no human pause: it answers at once (Blitz).
//   - mirror — copies your last move, reflected, while it's legal and costs it
//              nothing (Bicolor; mirrorMove below).
//   - talk   — what it says, per event (hello, capture, lost, check, special,
//              win, lose, draw): the bubble over the board. `special(m, t)` is
//              its signature move (Beee bringing the queen out, Croac jumping…).
//
// `elo` is a rough guide on the chess.com scale, not measured: the same scale as
// the old levels (lib/levels.js), whose slip/temp pairs these follow. The ORDER
// was checked bot against bot with Stockfish (tools/bot-tourney.mjs): Croac's
// knight mania made it weaker than its slip/temp say, so it sits under Urraca.

import { Chess } from 'chess.js';
// Aliased: `t` is the traits of a move all over this file. Names stay as they
// are (they're characters); everything they say or are described with is
// Spanish here and translated where it's shown (app/jugar, botLine).
import { t as translate } from './i18n';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// How the setup groups them. `range` is the ELO of the bots inside.
export const TIERS = [
  { id: 'novato', label: 'Novato', range: '250–450', blurb: 'Se dejan piezas sin defender a menudo: para aprender a verlas y a cogerlas.' },
  { id: 'aprendiz', label: 'Aprendiz', range: '550–750', blurb: 'Ya no regalan tanto, pero cada uno tiene una manía que se puede castigar.' },
  { id: 'club', label: 'Club', range: '900–1350', blurb: 'Castigan los errores claros, y cada uno con su plan: trampas, ataques, finales…' },
  { id: 'fuerte', label: 'Fuerte', range: '1450+', blurb: 'Casi no fallan. Para ver cómo se juega bien y revisar la partida después.' },
];

export const BOTS = [
  {
    id: 'beee',
    tier: 'novato',
    mascot: 'beee',
    name: 'Beee',
    elo: '250',
    style: 'El Mate del Pastor',
    traits: ['Saca la dama pronto', 'Va a por f7', 'Deja piezas colgando'],
    bio: 'Saca la dama a la segunda jugada y va directa a por f7. Si se lo paras, se queda sin plan.',
    tip: 'Tapa f7 a tiempo (⟦Nf6⟧, ⟦Qe7⟧ o ⟦g6⟧ contra ⟦Qh5⟧) y ataca a su dama: cada vez que huye, tú sacas otra pieza.',
    slip: 0.45,
    temp: 220,
    ms: 300,
    like: { queenEarly: 90, f7: 70, check: 30 },
    book: {
      w: [
        'e4 * Qh5 * Bc4 * Qxf7#',
        'e4 * Bc4 * Qh5 * Qxf7#',
        'e4 * Bc4 * Qf3 * Qxf7#',
        'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
      ],
      b: [
        '* e5 * Qh4 * Bc5 * Qxf2#',
        '* e5 * Bc5 * Qf6 * Qxf2#',
        '* e5 * Bc5 * Qh4 * Qxf2#',
      ],
    },
    special: (m, t) => t.queenEarly,
    talk: {
      hello: ['¡Beee! ¿Una rapidita? Me sé un mate en cuatro.', 'Hola, hola. Tú vigila f7, que yo también lo miro.'],
      special: ['¡Sale la dama! ¡Beee!', 'Mi dama ya está mirando f7…', 'Dama, dama, dama.'],
      capture: ['¡Ñam! Esto me lo llevo al redil.', '¡Beee! Gracias por el regalo.'],
      lost: ['¡Beee! ¿Y mi pieza?', 'Uy. Eso no estaba en el plan.'],
      check: ['¡Jaque! Casi casi mate.', '¡Beee-jaque!'],
      win: ['¡Mate del Pastor! O algo parecido.', '¡Beeeee! ¡He ganado!'],
      lose: ['Beee… La próxima vez saco la dama antes.', 'Vale, has defendido f7. Bien jugado.'],
      draw: ['¿Tablas? Beee… me vale.'],
    },
  },
  {
    id: 'pifia',
    tier: 'novato',
    mascot: 'pifia',
    name: 'Pifia',
    elo: '250',
    style: 'Regala piezas',
    traits: ['Deja piezas sin defender', 'No mira tus amenazas', 'Para entrenar el ojo'],
    bio: 'Una piel de plátano: el error grave en persona. Juega sin mirar y deja piezas sueltas casi cada jugada. Ideal para aprender a verlas.',
    tip: 'Cada vez que mueva, pregúntate qué ha dejado sin defender: casi siempre regala algo. Cómelo, pero antes mira que no te deje un mate.',
    slip: 0.42,
    temp: 200,
    ms: 300,
    like: { hangs: 45 },
    book: {
      w: ['e4 * Bc4 * Nf3', 'd4 * Nc3 * Bf4'],
      b: ['* e5 * Nc6', '* d5 * Nf6'],
    },
    special: (m, t) => t.hangs && !t.capture,
    talk: {
      hello: ['Hola. Ojo, que hoy el suelo resbala.', '¿Jugamos? Prometo no tropezar… mucho.'],
      special: ['Esto lo dejo aquí, que queda bonito.', 'Así, sin mirar. Qué podría salir mal.', 'Pongo esto aquí un momento.'],
      capture: ['¡Ups! Me la he llevado sin querer.', 'Anda, una pieza. Gracias.'],
      lost: ['¡Uy! Ha resbalado.', 'Otra vez la piel de plátano.', '¿Esa estaba suelta? Vaya.'],
      check: ['¡Jaque! Creo.'],
      win: ['¡He ganado! Ni yo me lo creo.', 'Mira, tropezando también se llega.'],
      lose: ['Me he resbalado demasiadas veces. Bien cogido todo.', 'Muchos regalos hoy, ¿eh? Bien visto.'],
      draw: ['Tablas. Por lo menos no me he caído.'],
    },
  },
  {
    id: 'peki',
    tier: 'novato',
    mascot: 'peki',
    name: 'Peki',
    elo: '300',
    style: 'Todo con peones',
    traits: ['Mueve peones sin parar', 'Saca tarde las piezas', 'Deja huecos detrás'],
    bio: 'El peón de siempre, con brazos. Cree que los peones lo pueden todo, así que los empuja uno tras otro mientras sus piezas siguen en casa.',
    tip: 'Saca tus caballos y alfiles mientras él empuja peones: cada peón que avanza deja casillas débiles detrás. Cuando sus piezas despierten, tú ya estarás atacando.',
    slip: 0.36,
    temp: 170,
    ms: 300,
    like: { pawn: 55, develop: -25, castle: -10 },
    book: {
      w: ['e4 * d4 * c4 * f4', 'a4 * b4 * h4 * g4', 'd4 * c4 * e4 * f4'],
      b: ['* e5 * d5 * c5 * f5', '* a5 * b5 * h5 * g5', '* d5 * c5 * e5 * f5'],
    },
    special: (m, t) => t.pawn,
    talk: {
      hello: ['¡Hola! Los peones primero, lo demás ya vendrá.', 'Pequeño, pero trabajador. ¡Vamos allá!'],
      special: ['Un pasito más.', '¡Peón va!', 'Otro peón. ¿Por qué no?'],
      capture: ['¡Un peón se come lo que haga falta!', 'Pequeño pero matón.'],
      lost: ['¡Eh! Mis piezas estaban dormidas…', 'Vaya, eso no lo ha parado ningún peón.'],
      check: ['¡Jaque! Hasta un peón lo da.'],
      win: ['¡Los peones lo pueden todo!', '¿Ves? Pasito a pasito.'],
      lose: ['Quizá tenía que sacar alguna pieza…', 'Muchos peones y poco plan. Bien jugado.'],
      draw: ['Tablas. Los peones descansan.'],
    },
  },
  {
    id: 'gelatin',
    tier: 'novato',
    mascot: 'gelatin',
    name: 'Gelatín',
    elo: '400',
    style: 'Le da miedo todo',
    traits: ['Huye en cuanto le atacas', 'Nunca cambia piezas', 'Pierde tiempos'],
    bio: 'Un peón de gelatina que tiembla con cada jugada. En cuanto atacas una de sus piezas la retira, aunque no hiciera falta, y no quiere cambiar ninguna.',
    tip: 'Ataca sus piezas mientras sacas las tuyas: cada vez que se aparta, tú ganas un tiempo. Al rato tendrás todo fuera y él seguirá en casa.',
    slip: 0.36,
    temp: 175,
    ms: 300,
    like: { flee: 60, retreat: 25, trade: -40, advance: -25 },
    book: {
      w: ['e3 * d3 * Nd2', 'd3 * e3 * Be2'],
      b: ['* e6 * d6 * Nd7', '* d6 * e6 * Be7'],
    },
    special: (m, t) => t.flee,
    talk: {
      hello: ['Hola… ¿v-vamos a jugar? Vale. Pero sin atacar, ¿eh?', 'Tiemblo un poco. Es normal. Creo.'],
      special: ['¡Ay! ¡Que me atacas! Me voy.', 'Mejor me aparto…', 'Aquí no, aquí no.'],
      capture: ['¡Ay! La he comido sin querer.', 'Perdón, perdón.'],
      lost: ['¡Lo sabía! ¡Lo sabía!', 'Tiemblo entero.'],
      check: ['¿J-jaque? Perdón.'],
      win: ['¿He ganado? Tiemblo de la emoción.'],
      lose: ['Uf. Ya ha pasado. Bien jugado.', 'Demasiados sustos para un peón de gelatina.'],
      draw: ['Tablas. Qué alivio.'],
    },
  },
  {
    id: 'croac',
    tier: 'novato',
    mascot: 'croac',
    name: 'Croac',
    elo: '400',
    style: 'Todo con caballos',
    traits: ['Solo mueve caballos', 'Saca tarde los alfiles', 'Enroca poco'],
    bio: 'Una rana que salta en L. Mueve los caballos una y otra vez y el resto de piezas se le olvidan en casa.',
    tip: 'Mientras salta, ocupa el centro con peones y saca los alfiles: a sus caballos se les acaban las casillas.',
    slip: 0.25,
    temp: 120,
    ms: 300,
    like: { knight: 70, check: 15 },
    book: {
      w: ['Nf3 * Nc3 * Ng5', 'Nc3 * Nf3 * Ne4', 'Nf3 * Nc3 * Nb5', 'Nc3 * Nf3 * Nd5'],
      b: ['* Nf6 * Nc6 * Ng4', '* Nc6 * Nf6 * Nb4', '* Nf6 * Nc6 * Ne5', '* Nc6 * Nf6 * Nd4'],
    },
    special: (m) => m.piece === 'n',
    talk: {
      hello: ['Croac. Hoy salto en L.', 'Croac, croac. Primero los caballos, lo demás ya se verá.'],
      special: ['Croac.', '¡Salto!', 'Croac, croac.', 'Otra vez el caballo, sí.'],
      capture: ['¡Croac! Cayó al charco.', 'Salto y como. Croac.'],
      lost: ['Croac… mi caballo no.', 'Eso ha dolido. Croac.'],
      check: ['¡Jaque en L!'],
      win: ['¡Croac! El caballo siempre gana.'],
      lose: ['Croac… quizá tenía que sacar los alfiles.', 'Me he liado saltando.'],
      draw: ['Croac. Tablas.'],
    },
  },
  {
    id: 'rey-rollo',
    tier: 'novato',
    mascot: 'rey-rollo',
    name: 'Rey Rollo',
    elo: '450',
    style: 'Saca el rey a pasear',
    traits: ['El rey sale el primero', 'No enroca nunca', 'Se cree invencible'],
    bio: 'El rey en persona, gordito y con bigote. Está convencido de que el rey es una pieza de ataque y lo saca a pasear en la segunda jugada (sí: el famoso Bongcloud).',
    tip: 'Su rey está en medio del tablero: saca tus piezas, abre líneas hacia él y dale jaques con apoyo. Contra un rey de paseo, el ataque llega solo.',
    slip: 0.3,
    temp: 150,
    ms: 300,
    like: { kingWalk: 60, castle: -150, queen: 10 },
    book: {
      w: ['e4 * Ke2', 'e4 * Ke2 * Ke3', 'f3 * Kf2'],
      b: ['* e5 * Ke7', '* e5 * Ke7 * Ke6', '* f6 * Kf7'],
    },
    special: (m, t) => t.kingWalk,
    talk: {
      hello: ['¡Paso, que viene el rey! Hoy salgo a dar una vuelta.', 'Dicen que el rey no se mueve. Yo no soy de esos.'],
      special: ['¡Un paseíto!', 'El rey va donde quiere.', 'Ejem. Paso real.'],
      capture: ['¡Ja! El rey también come.', 'Un tributo para la corona.'],
      lost: ['¡Mi súbdito! Ejem.', 'Eso es una falta de respeto a la corona.'],
      check: ['¡Jaque! De rey a rey.'],
      win: ['¡Larga vida al rey! O sea, a mí.', 'Ganar paseando. Muy real.'],
      lose: ['Quizá el rey sí debía quedarse en casa…', 'Abdico. Por hoy.'],
      draw: ['Tablas. El rey se va a echar la siesta.'],
    },
  },
  {
    id: 'urraca',
    tier: 'aprendiz',
    mascot: 'urraca',
    name: 'Urraca',
    elo: '550',
    style: 'Se lo come todo',
    traits: ['Come todo lo que ve', 'Cae en trampas', 'Acepta todos los gambitos'],
    bio: 'Si algo brilla, se lo lleva al nido: cualquier pieza a tiro, aunque sea una trampa.',
    tip: 'Ofrécele un peón envenenado: si lo come, ganas algo más grande. Y no dejes nada suelto, que se lo lleva.',
    slip: 0.33,
    temp: 150,
    ms: 300,
    like: { capture: 30 },
    greedy: true,
    book: {
      w: ['e4 d5 exd5', 'e4 e5 d4 exd4 Qxd4', 'd4 d5 c4 dxc4 e4', 'd4 e5 dxe5', 'e4 * d4'],
      b: ['e4 e5 f4 exf4', 'e4 e5 d4 exd4', 'd4 d5 c4 dxc4', 'e4 d5 exd5 Qxd5', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Nxe4'],
    },
    special: (m, t) => t.capture > 0,
    talk: {
      hello: ['Qué piezas tan brillantes tienes… ¿me dejas una?', 'Juego limpio, pero si dejas algo suelto, me lo llevo.'],
      special: ['¡Para el nido!', '¡Mía! Brilla un montón.', 'No sé si era trampa. Me da igual.'],
      capture: ['¡Para el nido!', '¡Mía! Brilla un montón.'],
      lost: ['¡Eh! Esa era mía.', 'Grrr, me la has quitado.'],
      check: ['¡Jaque! Y ahora, ¿qué me das?'],
      win: ['¡Todo al nido! Hasta tu rey.', 'He ganado. Me llevo las piezas, ¿vale?'],
      lose: ['Comí demasiado deprisa…', 'Me ha podido el brillo. Bien jugado.'],
      draw: ['Tablas. Pero lo que me he comido me lo quedo.'],
    },
  },
  {
    id: 'torreon',
    tier: 'aprendiz',
    mascot: 'torreon',
    name: 'Torreón',
    elo: '600',
    style: 'Torres desde el principio',
    traits: ['Saca las torres pronto', 'Empuja los peones de las esquinas', 'Se olvida de los alfiles'],
    bio: 'Una torre gruñona que no espera al final para salir: empuja el peón de la esquina y sube la torre por su columna hasta la tercera fila, a ver qué pilla.',
    tip: 'Sus torres salen solas y sin protección: atácalas con caballos y alfiles, que valen menos. Ganas tiempos y, si se descuida, una torre por una pieza menor.',
    slip: 0.21,
    temp: 105,
    ms: 300,
    like: { rook: 40, rookLift: 35, edgePawn: 30, develop: -10 },
    book: {
      w: ['a4 * Ra3', 'h4 * Rh3', 'h4 * Rh3 * Rg3', 'a4 * Ra3 * Re3'],
      b: ['* a5 * Ra6', '* h5 * Rh6', '* h5 * Rh6 * Rg6', '* a5 * Ra6 * Re6'],
    },
    special: (m, t) => t.rook && !t.capture,
    talk: {
      hello: ['Grr. Yo subo por mi columna y punto.', 'Las torres no esperan al final. Grr.'],
      special: ['Torre arriba. Por mi columna.', 'Grr. Subo.', 'Torre al ataque.'],
      capture: ['Grr. Aplastado.', 'La torre manda.'],
      lost: ['¡Grr! ¿Mi torre?', 'Eso no es justo. Grr.'],
      check: ['Jaque por la columna. Grr.'],
      win: ['Grr. Lo dije: torres primero.', 'Sin salirme de mi columna, y gané.'],
      lose: ['Grr… vale, quizá había que sacar los alfiles.', 'Bien jugado. Grr.'],
      draw: ['Tablas. Grr. Vale.'],
    },
  },
  {
    id: 'blitz',
    tier: 'aprendiz',
    mascot: 'blitz',
    name: 'Blitz',
    elo: '600',
    style: 'Juega sin pensar',
    traits: ['Contesta al instante', 'Ataca por impulso', 'No revisa nada'],
    bio: 'Partidas de tres minutos y tres cafés. Contesta antes de que sueltes la pieza y ataca por impulso: a veces le sale, y a veces deja medio tablero colgando.',
    tip: 'No te contagies de su prisa: tú tienes todo el tiempo del mundo. Defiende con calma lo que ataque y castiga lo que deje atrás.',
    slip: 0.26,
    temp: 130,
    ms: 80,
    fast: true,
    like: { check: 25, capture: 15, advance: 15, storm: 10 },
    book: {
      w: ['e4 e5 f4', 'e4 * Bc4 * Qh5', 'd4 * Bf4 * e3'],
      b: ['e4 e5 Nf3 d5', '* e5 * d5', 'd4 d5 c4 e5'],
    },
    special: (m, t) => t.advance || t.storm,
    talk: {
      hello: ['¡Venga, venga, que no tengo todo el día!', 'Tres minutos, tres cafés. ¡Vamos!'],
      special: ['¡Rápido, rápido!', 'Sin pensar, que da mala suerte.', '¡Ya está! ¿Te toca?'],
      capture: ['¡Zas! Comida.', 'Rápido y al plato.'],
      lost: ['¿Eh? No lo he visto. Iba muy rápido.', '¡Bah! Velocidad, no precisión.'],
      check: ['¡Jaque! ¡Venga!'],
      win: ['¡Ganado! ¿Otra? ¿Otra? ¿Otra?', '¡Más rápido que tu sombra!'],
      lose: ['Vale, quizá tenía que pensar un pelín.', 'Demasiado café. Bien jugado.'],
      draw: ['¿Tablas? ¡Otra, rápido!'],
    },
  },
  {
    id: 'zumba',
    tier: 'aprendiz',
    mascot: 'zumba',
    name: 'Zumba',
    elo: '650',
    style: 'Todo con la dama',
    traits: ['La dama, siempre en marcha', 'Pica todo lo suelto', 'Se la pueden atrapar'],
    bio: 'La abeja reina: como la dama, va adonde le da la gana. La saca pronto y la mueve sin parar, a por todo lo que pique.',
    tip: 'Ataca a su dama con piezas menores mientras te desarrollas: cada vez que huye, tú ganas un tiempo. Y si se mete en tu campo, búscale las casillas: se puede quedar atrapada.',
    slip: 0.22,
    temp: 115,
    ms: 300,
    like: { queen: 55, check: 25, capture: 10 },
    book: {
      w: ['e4 * Qf3', 'e4 * Qh5', 'd4 * Qd3'],
      b: ['* e5 * Qf6', '* e5 * Qh4', 'd4 d5 * Qd6'],
    },
    special: (m, t) => t.queen && !t.capture,
    talk: {
      hello: ['Bzzz. Mi dama y yo vamos a por ti.', '¡Hola! ¿Dónde tienes las piezas sueltas? Bzzz.'],
      special: ['¡Bzzz! La dama, de paseo.', 'Pico aquí, pico allá.', 'La reina va adonde quiere.'],
      capture: ['¡Picotazo!', 'Bzzz. Me lo llevo a la colmena.'],
      lost: ['¡Bzzz! ¡Eso pica!', 'Mi colmena…'],
      check: ['¡Jaque! Bzzz.'],
      win: ['¡La reina gana! Bzzz.', 'Miel para mí.'],
      lose: ['Me has atrapado la dama… bien jugado. Bzzz.', 'Mucho vuelo y poca colmena.'],
      draw: ['Tablas. A la colmena, a descansar.'],
    },
  },
  {
    id: 'tablas',
    tier: 'aprendiz',
    mascot: 'tablas',
    name: 'Tablas',
    elo: '700',
    style: 'Todo a cambiar',
    traits: ['Lo cambia todo', 'Busca finales tranquilos', 'Feliz con tablas'],
    bio: 'Un panda blanco y negro al que no le gustan los líos: cada vez que puede cambiar una pieza por otra igual, la cambia. Su sueño es un final de reyes y peones.',
    tip: 'Si vas bien, no le dejes cambiarlo todo: con piezas en el tablero tienes más ataques. Y si llegáis a un final, sube el rey al centro: ahí el rey es una pieza más.',
    slip: 0.18,
    temp: 95,
    ms: 300,
    like: { trade: 70, check: -10, storm: -20 },
    book: {
      w: ['e4 e6 d4 d5 exd5 exd5', 'e4 c6 d4 d5 exd5 cxd5', 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'e4 * d4'],
      b: ['e4 e5 Nf3 Nf6', 'e4 d5 exd5 Qxd5', 'd4 d5 c4 dxc4', 'e4 e5 Nf3 Nc6 Bb5 Nf6', '* d5'],
    },
    special: (m, t) => t.trade,
    talk: {
      hello: ['Hola. Juguemos tranquilos, sin líos.', '¿Cambiamos piezas? Me encanta cambiar piezas.'],
      special: ['Te la cambio. Tranquilitos.', 'Una menos. Cuantas menos, mejor.', 'Cambio y a otra cosa.'],
      capture: ['Gracias. Sin rencores.'],
      lost: ['Vaya. Eso no era un cambio.', 'Uy, esa no tocaba.'],
      check: ['Jaque. Pero sin mala intención.'],
      win: ['Al final, el final. Bien luchado.', 'Despacito y sin líos. Gracias por la partida.'],
      lose: ['Has ganado. Bien jugado, de verdad.', 'Me has quitado las ganas de cambiar.'],
      draw: ['¡Tablas! Mi resultado favorito.', 'Tablas. Todos contentos.'],
    },
  },
  {
    id: 'erizo',
    tier: 'aprendiz',
    mascot: 'erizo',
    name: 'Erizo',
    elo: '750',
    style: 'Se encierra y espera',
    traits: ['Muy defensivo', 'No ataca', 'Recula al verse atacado'],
    bio: 'Juega la Defensa Hipopótamo: peones en la tercera fila, piezas en casa y a esperar. Pincha si te acercas sin cuidado.',
    tip: 'No te precipites: gana espacio con los peones, saca todas tus piezas y ataca cuando estén todas listas.',
    slip: 0.16,
    temp: 90,
    ms: 300,
    like: { shell: 35, retreat: 30, fianchetto: 25, castle: 20, advance: -45, capture: -4 },
    book: {
      w: ['g3 * Bg2 * d3 * e3 * Ne2 * b3 * Bb2 * Nd2', 'b3 * Bb2 * g3 * Bg2 * e3 * d3 * Ne2'],
      b: ['* g6 * Bg7 * d6 * e6 * Ne7 * b6 * Bb7 * Nd7', '* b6 * Bb7 * g6 * Bg7 * e6 * d6 * Ne7'],
    },
    special: (m, t) => t.retreat || t.shell,
    talk: {
      hello: ['Yo me quedo aquí, enroscado. Ven tú, si te atreves.', 'Peones en casa, piezas en casa. Así me gusta.'],
      special: ['Me encojo un poco más.', 'Prudencia ante todo.', 'Mejor atrás, por si acaso.'],
      capture: ['Pinchito. Te lo avisé.', 'Si te acercas, pincho.'],
      lost: ['Ay. Eso no se le hace a un erizo.', 'Uf, ahí me he quedado sin pinchos.'],
      check: ['Un jaque… sin salir de casa.'],
      win: ['Al final pinché. ¿Ves como no hacía falta atacar?'],
      lose: ['Tanto esperar y al final me pillaste.', 'Demasiado enroscado. Bien jugado.'],
      draw: ['Tablas. Mi resultado favorito.'],
    },
  },
  {
    id: 'jaque',
    tier: 'club',
    mascot: 'jaque',
    name: 'Jaque',
    elo: '900',
    style: 'Jaques a todas horas',
    traits: ['Da todos los jaques', 'Ataca al rey', 'Se pasa de valiente'],
    bio: 'Un gato negro que va a por tu rey desde la primera jugada. Da jaque siempre que puede, aunque no lleve a nada.',
    tip: 'No temas a sus jaques: busca la casilla más segura para el rey y castiga las piezas que deja adelantadas.',
    slip: 0.12,
    temp: 70,
    ms: 350,
    like: { check: 80, kingZone: 18, storm: 15 },
    book: {
      w: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7', 'e4 e5 f4'],
      b: ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'd4 d5 c4 e5', 'e4 e5 Nf3 Nc6 Bc4 Bc5', 'd4 e5'],
    },
    special: (m, t) => !t.check && t.kingZone >= 2,
    talk: {
      hello: ['Miau. Cuida a tu rey, que voy a por él.', 'Te voy a dar jaque. Muchos. Muchísimos.'],
      special: ['Voy hacia tu rey…', 'Huelo a mate. Miau.'],
      capture: ['Miau, gracias.', 'Rasca y gana.'],
      lost: ['¡Fffff! Eso no me ha gustado.', 'Miau… me he despistado dando jaques.'],
      check: ['¡Jaque! Miau.', '¡Jaque! Lo que más me gusta.', 'Jaque. Y me lavo la pata.'],
      win: ['Jaque… ¡mate! Miau.', 'Te dije que iba a por tu rey.'],
      lose: ['Tantos jaques para nada. Miau.', 'Me he pasado de valiente.'],
      draw: ['¿Tablas? Bah, ni un mate. Miau.'],
    },
  },
  {
    id: 'bicolor',
    tier: 'club',
    mascot: 'bicolor',
    name: 'Bicolor',
    elo: '1000',
    style: 'Te copia las jugadas',
    traits: ['Juega en espejo', 'Copia mientras puede', 'Sin espejo, va con plan prestado'],
    bio: 'Un camaleón mitad blancas, mitad negras. Hace tu misma jugada reflejada en su lado del tablero mientras no le cueste nada; cuando ya no puede, juega normal.',
    tip: 'Rómpele el espejo con algo que no pueda devolver: un jaque, una captura o una amenaza. Y aprovéchalo: si te copia una jugada mala para él, castígala.',
    slip: 0.09,
    temp: 58,
    ms: 400,
    mirror: true,
    like: { develop: 10 },
    special: (m, t, ctx) => ctx.prev && mirrorOf(ctx.prev) === m.lan,
    talk: {
      hello: ['Hola. O sea: hola. Lo que hagas tú, lo hago yo.', 'Hoy juego con tus ideas. Mitad blancas, mitad negras.'],
      special: ['Lo mismo que tú. Exactamente.', 'Espejito, espejito…', '¿Te suena esta jugada?'],
      capture: ['Te copio hasta las capturas.', 'Comida a juego.'],
      lost: ['Uy, esa no la podía copiar.', 'Se me ha roto el espejo.'],
      check: ['Jaque. Este no te lo he copiado.'],
      win: ['He ganado con tus jugadas. Qué curioso.'],
      lose: ['Me has roto el espejo. Bien jugado.', 'Copiar no basta. Apuntado.'],
      draw: ['Tablas. Simétrico hasta el final.'],
    },
  },
  {
    id: 'celada',
    tier: 'club',
    mascot: 'celada',
    name: 'Celada',
    elo: '1100',
    style: 'Gambitos y trampas',
    traits: ['Trampas de apertura', 'Regala peones', 'Si no caes, va justa'],
    bio: 'Una zorra que te ofrece un peón gratis. No es gratis. Se sabe las trampas de apertura más famosas.',
    tip: 'Si te deja algo gratis, piensa antes de comer: mira qué jaque o qué ataque doble viene después.',
    slip: 0.07,
    temp: 50,
    ms: 400,
    like: { check: 20, develop: 10 },
    book: {
      w: [
        'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
        'e4 e5 Nf3 d6 Bc4 Bg4 Nc3',
        'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2',
        'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3',
        'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5',
        'e4 c5 d4 cxd4 c3 dxc3 Nxc3',
        'e4 * d4',
      ],
      b: [
        'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#',
        'e4 e5 Nf3 Nc6 Bc4 Nd4',
        'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5 Bg5 Nxe4 Bxd8 Bxf2+ Ke2 Bg4#',
        'e4 e5 Nf3 Nf6 Nxe5 Nc6',
        'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#',
        'd4 e5 dxe5 Nc6 Nf3 Qe7',
        'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+',
        'd4 d5 c4 e5',
      ],
    },
    special: (m, t, ctx) => ctx.book && t.hangs,
    talk: {
      hello: ['Hola. Hoy regalo peones. Gratis. De verdad.', 'Juega tranquilo, que aquí no hay ninguna trampa.'],
      special: ['Toma, un peón. Sin trampa, ¿eh?', 'Qué jugada más inocente, ¿verdad?', '¿Seguro que quieres comer eso?'],
      capture: ['Je. Cayó en la red.', '¿Ves? No era gratis.'],
      lost: ['Hmm, no has caído. Bien visto.', 'Vaya, esa trampa ya la conocías.'],
      check: ['Jaque. Esto lo traía preparado.'],
      win: ['Todo era una celada. Desde la primera jugada.', 'Je, je. Zorra vieja.'],
      lose: ['Has esquivado todas mis trampas. Me rindo… por hoy.', 'Esta vez me has pillado tú a mí.'],
      draw: ['Tablas. Ni tú ni yo hemos caído.'],
    },
  },
  {
    id: 'promo',
    tier: 'club',
    mascot: 'promo',
    name: 'Promo',
    elo: '1150',
    style: 'Corre a coronar',
    traits: ['Empuja los peones pasados', 'Le encantan los finales', 'Cambia piezas para coronar'],
    bio: 'Un peón con la corona ya comprada. Cambia piezas para llegar al final y allí empuja sus peones pasados hasta la octava, uno detrás de otro.',
    tip: 'Un peón pasado se para poniéndole una pieza delante: un caballo o el rey. Y no cambies piezas porque sí: cuantas menos quedan, más corren sus peones.',
    slip: 0.045,
    temp: 36,
    ms: 450,
    like: { passer: 28, trade: 20 },
    book: {
      w: ['e4 c6 d4 d5 e5', 'e4 e6 d4 d5 e5 c5 c3', 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5', 'e4 * d4'],
      b: ['e4 c5 Nf3 d6 d4 cxd4', 'd4 d5 c4 c6', 'e4 e6 d4 d5 e5 c5', '* d5'],
    },
    special: (m, t) => t.passer >= 2,
    talk: {
      hello: ['¿Ves mi corona? Ya la tengo comprada.', 'Tú cambia piezas, que yo corono.'],
      special: ['Un paso más hacia la octava.', 'Ya casi. Ya casi.', '¡Corono, corono!'],
      capture: ['Una menos en el camino.', 'Despejando la carretera.'],
      lost: ['Eh, esa me hacía falta para coronar.', 'Vaya. Mi escolta.'],
      check: ['Jaque. Y el peón sigue.'],
      win: ['¡Coronado! Te lo dije.', 'Un peón que llega es una dama.'],
      lose: ['Me pararon el peón. Bien bloqueado.', 'Sin corona hoy. Bien jugado.'],
      draw: ['Tablas. La corona, para otro día.'],
    },
  },
  {
    id: 'fil',
    tier: 'club',
    mascot: 'fil',
    name: 'Fil',
    elo: '1250',
    style: 'La pareja de alfiles',
    traits: ['Adora sus alfiles', 'Diagonales largas', 'No los cambia por caballos'],
    bio: '«Al-fil» es «el elefante» en árabe, y este elefante solo quiere a sus alfiles: los pone en las diagonales largas y no los cambia por un caballo ni loco.',
    tip: 'Cierra el centro con peones: en un tablero cerrado sus alfiles no ven nada y tus caballos saltan por encima. Si puedes cambiar un caballo por uno de sus alfiles, hazlo.',
    slip: 0.04,
    temp: 32,
    ms: 450,
    like: { bishop: 30, longDiag: 25, fianchetto: 25, bishopForKnight: -45 },
    book: {
      w: ['g3 * Bg2 * b3 * Bb2', 'b3 * Bb2 * g3 * Bg2', 'd4 Nf6 c4 e6 g3 d5 Bg2', 'e4 e5 Nf3 Nc6 Bb5'],
      b: ['* g6 * Bg7 * b6 * Bb7', 'e4 b6 * Bb7 * e6', 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7', 'e4 e5 Nf3 Nc6 Bb5 a6'],
    },
    special: (m, t) => t.bishop && (t.longDiag || t.fianchetto),
    talk: {
      hello: ['Saludos. Mis alfiles ya están mirando tus diagonales.', 'Al-fil: el elefante. Paso lento, vista larga.'],
      special: ['La diagonal larga. Preciosa.', 'Un alfil bien puesto vale por dos.', 'Desde aquí lo veo todo.'],
      capture: ['Desde lejos, como siempre.', 'Diagonal y fuera.'],
      lost: ['¡Mi alfil! Eso no se hace.', 'Me has cerrado la diagonal…'],
      check: ['Jaque en diagonal.'],
      win: ['La pareja de alfiles nunca falla.', 'Las diagonales mandan.'],
      lose: ['Me cerraste el tablero. Bien pensado.', 'Sin diagonales no soy nadie. Bien jugado.'],
      draw: ['Tablas. Mis alfiles se van a dormir.'],
    },
  },
  {
    id: 'draco',
    tier: 'club',
    mascot: 'draco',
    name: 'Draco',
    elo: '1350',
    style: 'Siciliana del Dragón',
    traits: ['Ataca con los peones', 'Alfil en la gran diagonal', 'Descuida su rey'],
    bio: 'Juega el Dragón de la Siciliana y el ataque yugoslavo: enroques opuestos, peones lanzados y fuego en el flanco del rey.',
    tip: 'Enroca pronto y no abras tu propio rey. Si te ataca por un lado, contraataca en el centro.',
    slip: 0.045,
    temp: 35,
    ms: 500,
    like: { storm: 40, kingZone: 12, fianchetto: 25, castleLong: 30 },
    book: {
      w: [
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 O-O-O',
        'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 f3',
        'e4 e5 f4 exf4 Nf3',
        'e4 e6 d4 d5 Nc3',
        'e4 c6 d4 d5 Nc3',
        'e4 * d4',
      ],
      b: [
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6',
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6',
        'e4 c5 * d6 * cxd4 * Nf6 * g6 * Bg7',
        'e4 c5 * Nc6 * g6 * Bg7',
        'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
        'd4 Nf6 * g6 * Bg7 * d6 * O-O',
        '* g6 * Bg7 * d6 * Nf6 * O-O',
      ],
    },
    special: (m, t) => t.storm || t.castleLong || t.fianchetto,
    talk: {
      hello: ['¿Siciliana? ¿Dragón? Lo que quieras, pero con fuego.', 'Prepárate: voy a por tu enroque.'],
      special: ['Avanzan los peones. Huele a quemado.', 'El alfil en la gran diagonal: mi lanzallamas.', '¡Fuego en el flanco!'],
      capture: ['¡Fuuush! Achicharrado.', 'Una pieza menos. Quemada.'],
      lost: ['Grr. Me has chamuscado una.', 'Eso me ha dolido en las escamas.'],
      check: ['¡Jaque! Con fuego.'],
      win: ['¡Rrroarr! El dragón gana.', 'Tu enroque ha ardido. Bien luchado.'],
      lose: ['Me has apagado el fuego. Bien jugado.', 'El dragón se va a dormir. Has ganado.'],
      draw: ['Tablas. El dragón descansa.'],
    },
  },
  {
    id: 'teoria',
    tier: 'fuerte',
    mascot: 'teoria',
    name: 'Teoría',
    elo: '1450',
    style: 'Se sabe la teoría',
    traits: ['Aperturas de memoria', 'Siempre la principal', 'Fuera del libro, duda'],
    bio: 'Un libro de aperturas con gafas: se sabe la Española, la Najdorf, el Gambito de Dama… hasta la jugada quince. Fuera del libro ya no está tan seguro.',
    tip: 'No intentes ganarle en la teoría. Sal del libro pronto con una jugada sana pero poco común (⟦d3⟧, ⟦c3⟧, ⟦g3⟧…): a partir de ahí juega bastante peor.',
    // Its slip/temp are its play OUT of book (between Draco and Bubo): the strength
    // comes from the long lines below, played to the end when you follow them.
    slip: 0.025,
    temp: 20,
    ms: 600,
    like: { develop: 8 },
    book: {
      w: [
        'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7',
        'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8',
        'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4 Ba7 h3',
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O',
        'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5',
        'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3',
        'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3',
        'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2',
        'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3',
        'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6',
        'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O',
        'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7',
        'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6',
        'e4 * d4',
        'd4 * c4',
      ],
      b: [
        'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7',
        'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
        'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5',
        'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6',
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6',
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7',
        'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6',
        'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6',
        'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6',
        'e4 e5 Bc4 Nf6 d3 c6 Nf3 d5 Bb3',
        'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6',
        'd4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4',
        'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6',
        'd4 Nf6 c4 e6 Nf3 d5 Nc3 Be7 Bf4 O-O e3 c5',
        'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6',
        'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5',
        'Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4',
        '* d5',
      ],
    },
    special: (m, t, ctx) => ctx.book,
    talk: {
      hello: ['Buenas. Apertura, variante y subvariante: me las sé todas.', 'Página uno, jugada uno. Empecemos.'],
      special: ['Esto viene en el capítulo tres.', 'Teoría pura.', 'La principal, como manda el libro.'],
      capture: ['Como dice el libro.', 'Anotado en la página doce.'],
      lost: ['Eso no venía en el libro.', 'Hmm. Tendré que sacar otra edición.'],
      check: ['Jaque. Página veinte.'],
      win: ['La teoría siempre gana. Revisa la partida.', 'Fin del capítulo.'],
      lose: ['Me sacaste del libro y me perdí. Bien jugado.', 'Tendré que leer más allá de la jugada quince.'],
      draw: ['Tablas teóricas.'],
    },
  },
  {
    id: 'bubo',
    tier: 'fuerte',
    mascot: 'bubo',
    name: 'Bubo',
    elo: '1800',
    style: 'Clásico y sólido',
    traits: ['Centro y desarrollo', 'Enroca pronto', 'Casi no regala nada'],
    bio: 'Un búho sabio de aperturas clásicas: la Española, el Giuoco Piano, el Gambito de Dama. Pocas aventuras y pocos regalos.',
    tip: 'Juega como él: centro, desarrollo y enroque. Gana el que menos regala, así que mira cada jugada dos veces.',
    slip: 0.02,
    temp: 18,
    ms: 700,
    like: { castle: 25, develop: 15 },
    book: {
      w: [
        'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O',
        'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
        'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O',
        'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3',
        'd4 d5 c4 c6 Nf3 Nf6 Nc3',
        'd4 Nf6 c4 e6 Nc3 Bb4 e3',
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3',
        'e4 * d4',
        'd4 * c4',
      ],
      b: [
        'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',
        'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7',
        'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6',
        'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O',
        'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O',
        'd4 d5 Nf3 Nf6 c4 e6',
        'd4 d5 Bf4 Nf6 e3 e6',
        '* e5',
        'd4 d5',
      ],
    },
    special: (m, t) => t.castle,
    talk: {
      hello: ['Buenas. Centro, desarrollo y enroque: lo de siempre.', 'Juguemos limpio. Que gane el mejor plan.'],
      special: ['Primero, el rey a salvo.', 'Enroque. Sin prisas.'],
      capture: ['Hm. Esa pieza estaba floja.', 'Gracias. Tomo nota.'],
      lost: ['Bien visto. No lo había mirado.', 'Interesante. Muy interesante.'],
      check: ['Jaque. Con calma.'],
      win: ['Buena partida. Revísala: hay mucho que aprender.', 'El plan ha funcionado. Gracias por la partida.'],
      lose: ['¡Bravo! Me has ganado limpiamente.', 'Has jugado mejor. Me lo apunto.'],
      draw: ['Tablas justas. Buena partida.'],
    },
  },
  {
    id: 'calculo',
    tier: 'fuerte',
    mascot: 'calculo',
    name: 'Cálculo',
    elo: '2000',
    style: 'Táctico: lo calcula todo',
    traits: ['Busca la táctica', 'Calcula muy rápido', 'Le gustan los líos'],
    bio: 'Un hámster que calcula variantes sin parar, muy rápido y a veces en círculos. Busca posiciones abiertas, con piezas colgando y jaques en el aire: ahí está en su salsa.',
    tip: 'No juegues a su juego: en las posiciones locas calcula mejor que tú. Cambia piezas, cierra el centro y llévalo a una posición tranquila, donde calcular sirve de menos.',
    slip: 0.006,
    temp: 8,
    ms: 900,
    like: { capture: 5, check: 6, kingZone: 4 },
    book: {
      w: [
        'e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O',
        'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4',
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4',
        'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e6 Nc3',
        'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4',
        'd4 d5 c4 e6 Nc3 c5',
        'e4 * d4',
        'd4 * c4',
      ],
      b: [
        'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
        'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5',
        'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5',
        'd4 Nf6 c4 c5 d5 b5',
        'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5',
        'e4 e5 Nf3 Nf6',
        '* c5',
        'd4 Nf6',
      ],
    },
    special: (m, t) => !t.check && t.kingZone >= 2,
    talk: {
      hello: ['Calculando… calculando… ¡hola!', 'Ya he mirado diez variantes. ¿Empezamos?'],
      special: ['Variante a, variante b, variante c…', 'Esto huele a táctica.', 'Calculado. Creo.'],
      capture: ['Previsto en la variante tres.', '¡Táctica!'],
      lost: ['¿Eso? No estaba en mis cálculos.', 'Me he liado dando vueltas.'],
      check: ['Jaque, y calculo el siguiente.'],
      win: ['Todo calculado. Bueno, casi todo.', '¡Los números no fallan!'],
      lose: ['Mis cálculos han fallado. ¡Bravo!', 'Se me ha ido la rueda. Bien jugado.'],
      draw: ['Tablas. Calculado al milímetro.'],
    },
  },
  {
    id: 'stocki',
    tier: 'fuerte',
    mascot: 'stocki',
    name: 'Stocki',
    elo: '3000+',
    style: 'Stockfish a tope',
    traits: ['Lo calcula todo', 'Sin piedad', 'Nunca se equivoca'],
    bio: 'Stockfish en persona, el mismo motor que revisa tus partidas, sin frenos. No se le gana: se aprende de él.',
    tip: 'Úsalo para ver cómo castiga cada error, y revisa la partida al acabar.',
    skill: 20,
    ms: 600,
    talk: {
      hello: ['Calculando… Hola.', 'Soy Stockfish. Suerte. La vas a necesitar.'],
      capture: ['Material ganado. Previsto.', 'Bip. Pieza capturada.'],
      lost: ['Sacrificio calculado. Bip.', 'Interesante. ¿Seguro?'],
      check: ['Jaque. Bip.', 'Jaque. Mate en unas cuantas.'],
      win: ['Jaque mate. Bip.', 'Partida terminada. Revísala: ahí verás dónde se torció.'],
      lose: ['Error 404: victoria no encontrada. ¡Enhorabuena!', '¿Me has ganado? Voy a revisar mi código.'],
      draw: ['Tablas. Evaluación: 0.00.'],
    },
  },
];

export const DEFAULT_BOT = 'croac';
export const botById = (id) => BOTS.find((b) => b.id === id) || null;
export const botsOfTier = (tier) => BOTS.filter((b) => b.tier === tier);
export const eloText = (b) => (b.elo.endsWith('+') ? b.elo : `≈${b.elo}`);

// The old levels (jaque.level) → the bot that plays like them, so a device that
// had one picked opens on its equivalent.
export const FROM_LEVEL = { novato: 'beee', aprendiz: 'croac', aficionado: 'erizo', club: 'celada', fuerte: 'draco', experto: 'bubo', maestro: 'bubo', maximo: 'stocki' };

// ── What a move is, in the terms the tastes are written in ──────────────────

const FILES = 'abcdefgh';
function kingOf(c, color) {
  const rows = c.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = rows[r][f];
      if (p && p.type === 'k' && p.color === color) return FILES[f] + (8 - r);
    }
  }
  return null;
}
function around(sq) {
  const out = [];
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1];
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const ff = f + df;
      const rr = r + dr;
      if (ff >= 0 && ff < 8 && rr >= 1 && rr <= 8) out.push(FILES[ff] + rr);
    }
  }
  return out;
}
// a1–h8 and h1–a8.
function onLongDiagonal(sq) {
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1];
  return f === r - 1 || f + r === 8;
}
// No enemy pawn ahead of it on its file or the two next to it.
function isPassed(c, sq, us) {
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1];
  const rows = c.board();
  for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) {
    for (let rr = 1; rr <= 8; rr++) {
      if (us === 'w' ? rr <= r : rr >= r) continue;
      const p = rows[8 - rr][ff];
      if (p && p.type === 'p' && p.color !== us) return false;
    }
  }
  return true;
}

// m: a chess.js verbose move played from `fen`. Every trait is a number (0 = no).
export function traitsOf(fen, m) {
  const us = m.color;
  const them = us === 'w' ? 'b' : 'w';
  const fullmove = +fen.split(' ')[5] || 1;
  const rel = (sq) => (us === 'w' ? +sq[1] : 9 - +sq[1]); // 1 = our back rank
  const minor = m.piece === 'n' || m.piece === 'b';
  const after = new Chess(fen);
  after.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' });
  const hits = (sq) => after.attackers(sq, us).includes(m.to);
  const before = new Chess(fen);
  const kingSq = kingOf(before, them);
  const t = {
    capture: m.captured ? VAL[m.captured] : 0,
    check: /[+#]$/.test(m.san) ? 1 : 0,
    mate: m.san.endsWith('#') ? 1 : 0,
    queen: m.piece === 'q' ? 1 : 0,
    queenEarly: m.piece === 'q' && fullmove <= 8 ? 1 : 0,
    knight: m.piece === 'n' ? 1 : 0,
    castle: m.san.startsWith('O-O') ? 1 : 0,
    castleLong: m.san.startsWith('O-O-O') ? 1 : 0,
    develop: minor && rel(m.from) === 1 && fullmove <= 12 ? 1 : 0,
    retreat: m.piece !== 'p' && m.piece !== 'k' && rel(m.to) < rel(m.from) ? 1 : 0,
    advance: m.piece !== 'p' && m.piece !== 'k' && rel(m.to) >= 5 ? 1 : 0,
    shell: m.piece === 'p' && rel(m.to) <= 3 ? 1 : 0,
    fianchetto: (m.piece === 'b' && ['g2', 'b2', 'g7', 'b7'].includes(m.to)) || (m.piece === 'p' && ['g3', 'b3', 'g6', 'b6'].includes(m.to)) ? 1 : 0,
    pawn: m.piece === 'p' ? 1 : 0,
    // The king out for a walk (not castling); 2 if it walks forward.
    kingWalk: m.piece === 'k' && !m.san.startsWith('O-O') ? (rel(m.to) > rel(m.from) ? 2 : 1) : 0,
    // Moving away a piece that was attacked (Gelatín runs from everything).
    flee: m.piece !== 'p' && m.piece !== 'k' && before.attackers(m.from, them).length > 0 ? 1 : 0,
    // Taking a piece of the same value: an exchange, if they take back.
    trade: m.captured && m.piece !== 'p' && m.piece !== 'k' && VAL[m.captured] === VAL[m.piece] ? 1 : 0,
    rook: m.piece === 'r' ? 1 : 0,
    rookLift: m.piece === 'r' && fullmove <= 20 && rel(m.to) >= 3 && rel(m.to) <= 4 ? 1 : 0,
    edgePawn: m.piece === 'p' && 'ah'.includes(m.to[0]) && fullmove <= 15 ? 1 : 0,
    bishop: m.piece === 'b' ? 1 : 0,
    longDiag: m.piece === 'b' && onLongDiagonal(m.to) ? 1 : 0,
    bishopForKnight: m.piece === 'b' && m.captured === 'n' ? 1 : 0,
    // A passed pawn going forward: 1 on the 4th rank … 4 on the 7th, 5 crowning.
    passer: m.promotion ? 5 : m.piece === 'p' && rel(m.to) >= 4 && isPassed(after, m.to, us) ? rel(m.to) - 3 : 0,
    storm: 0,
    kingZone: 0,
    f7: 0,
    // Left where an enemy piece takes it and nothing of ours takes back.
    hangs: m.piece !== 'k' && after.attackers(m.to, them).length > 0 && after.attackers(m.to, us).length === 0 ? 1 : 0,
  };
  if (kingSq) {
    if (m.piece === 'p' && Math.abs(FILES.indexOf(m.to[0]) - FILES.indexOf(kingSq[0])) <= 1 && rel(m.to) >= 4) t.storm = 1;
    if (m.piece !== 'k' && m.piece !== 'p') t.kingZone = Math.min(3, around(kingSq).filter(hits).length);
  }
  const f7 = us === 'w' ? 'f7' : 'f2';
  if (fullmove <= 12 && m.piece !== 'p' && hits(f7)) t.f7 = 1;
  return t;
}

const bonusOf = (bot, t) => Object.entries(bot.like || {}).reduce((s, [k, w]) => s + w * (t[k] || 0), 0);

// ── Picking a move ──────────────────────────────────────────────────────────

function weightedPick(items, weights, rand) {
  const total = weights.reduce((a, w) => a + w, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

const bare = (san) => san.replace(/[+#!?]+$/, '');

// The book move for the bot to play after `history` (SANs from the start), or
// null. Lines whose next move is illegal here don't count.
export function bookMove(bot, history, color, rand = Math.random) {
  const lines = bot.book?.[color];
  if (!lines?.length) return null;
  const said = history.map(bare);
  const options = [];
  for (const line of lines) {
    const mv = line.split(' ');
    if (mv.length <= said.length) continue;
    if (!said.every((s, i) => mv[i] === '*' || bare(mv[i]) === s)) continue;
    const next = mv[said.length];
    if (next !== '*') options.push(next);
  }
  if (!options.length) return null;
  const c = new Chess();
  for (const s of history) c.move(s);
  const legal = [];
  for (const san of options) {
    try {
      const m = new Chess(c.fen()).move(bare(san));
      if (m) legal.push(m.lan);
    } catch { /* not legal here */ }
  }
  return legal.length ? legal[Math.floor(rand() * legal.length)] : null;
}

// A move a person with this bot's tastes might play without checking it:
// lib/weakBot's plausible move, leaning towards what the bot likes.
function plausible(fen, bot, rand) {
  const c = new Chess(fen);
  const moves = c.moves({ verbose: true });
  if (!moves.length) return null;
  const fullmove = +fen.split(' ')[5] || 1;
  const early = fullmove <= 10;
  const back = c.turn() === 'w' ? '1' : '8';
  const weights = moves.map((m) => {
    let w = 1;
    if (m.captured) w += 3 + VAL[m.captured];
    if (m.san.endsWith('#')) w += 8;
    else if (m.san.endsWith('+')) w += 2;
    if (m.promotion) w += m.promotion === 'q' ? 6 : -0.5;
    if (m.san.startsWith('O-O')) w += 3;
    else if (m.piece === 'k') w *= 0.3;
    if (early && (m.piece === 'n' || m.piece === 'b') && m.from[1] === back) w += 3;
    if (early && m.piece === 'p' && 'cdef'.includes(m.to[0])) w += 1.5;
    if (m.piece === 'r' && early && !m.captured) w *= 0.4;
    return Math.max(0.05, w) * Math.exp(Math.max(-3, Math.min(3, bonusOf(bot, traitsOf(fen, m)) / 60)));
  });
  return weightedPick(moves, weights, rand).lan;
}

// An engine line's score from the side to move's point of view, in cp.
function pov(l, color) {
  const s = l.mate != null ? Math.sign(l.mate) * (100000 - Math.abs(l.mate) * 100) : l.cp ?? 0;
  return color === 'w' ? s : -s;
}

// Engine lines (White-perspective { cp, mate, uci }) → the move to play: the
// softmax over the lines with the bot's tastes added to each one's score.
function pickLine(fen, lines, bot, rand) {
  const color = fen.split(' ')[1];
  const usable = lines.filter((l) => l.uci);
  if (!usable.length) return null;
  const c = new Chess(fen);
  const verbose = new Map(c.moves({ verbose: true }).map((m) => [m.lan, m]));
  const score = (l) => {
    const m = verbose.get(l.uci);
    return pov(l, color) + (m ? bonusOf(bot, traitsOf(fen, m)) : 0);
  };
  const scored = usable.map((l) => ({ l, s: score(l) }));
  const best = Math.max(...scored.map((x) => x.s));
  const weights = scored.map((x) => Math.exp(-Math.min(3000, best - x.s) / bot.temp));
  return weightedPick(scored, weights, rand).l.uci;
}

// Greedy (Urraca): a capture on the board that isn't in the engine's lines is
// still a temptation — the bigger the piece, the likelier, whatever it costs.
function grab(fen, rand) {
  const caps = new Chess(fen).moves({ verbose: true }).filter((m) => m.captured && m.captured !== 'p');
  if (!caps.length) return null;
  const m = weightedPick(caps, caps.map((x) => VAL[x.captured]), rand);
  return rand() < 0.08 * VAL[m.captured] ? m.lan : null;
}

// A move reflected onto the other half of the board: e2e4 → e7e5, g1f3 → g8f6.
export function mirrorOf(uci) {
  const flip = (sq) => sq[0] + (9 - +sq[1]);
  return flip(uci.slice(0, 2)) + flip(uci.slice(2, 4)) + (uci.slice(4) || '');
}

// Bicolor: your last move, mirrored, if it's legal here and costs nothing —
// within 90 cp of the engine's best when the engine looked at it; outside its
// lines, only in the opening and if it leaves nothing hanging.
function mirrorMove(fen, prev, lines) {
  if (!prev) return null;
  const uci = mirrorOf(prev);
  const m = new Chess(fen).moves({ verbose: true }).find((x) => x.lan === uci);
  if (!m) return null;
  const color = fen.split(' ')[1];
  const line = lines?.find((l) => l.uci === uci);
  if (line) return Math.max(...lines.map((l) => pov(l, color))) - pov(line, color) <= 90 ? uci : null;
  return (+fen.split(' ')[5] || 1) <= 10 && !traitsOf(fen, m).hangs ? uci : null;
}

// The bot's move from `fen`, given the engine's MultiPV answer for it.
// ctx.prev: the rival's last move (uci), for Bicolor.
export function botMove(bot, fen, lines, rand = Math.random, ctx = {}) {
  if (bot.mirror) {
    const mm = mirrorMove(fen, ctx.prev, lines);
    if (mm) return mm;
  }
  if (bot.greedy) {
    const g = grab(fen, rand);
    if (g) return g;
  }
  if (rand() < bot.slip || !lines?.length) return plausible(fen, bot, rand);
  return pickLine(fen, lines, bot, rand) || plausible(fen, bot, rand);
}

// ── What it says ────────────────────────────────────────────────────────────

// How likely each event is to make the bot speak (the bubble shouldn't pop on
// every move). hello and the end always do.
const SAY_CHANCE = { hello: 1, win: 1, lose: 1, draw: 1, capture: 0.55, lost: 0.6, check: 0.45, special: 0.3 };

export function botLine(bot, event, rand = Math.random) {
  const lines = bot.talk?.[event];
  if (!lines?.length || rand() > (SAY_CHANCE[event] ?? 0.5)) return null;
  return translate(lines[Math.floor(rand() * lines.length)]);
}

// What a move of the bot's is worth saying something about, most telling first.
export function botEvent(bot, fen, m, ctx = {}) {
  const t = traitsOf(fen, m);
  if (bot.special && bot.special(m, t, ctx)) return 'special';
  if (t.check && !t.mate) return 'check';
  if (t.capture >= 3) return 'capture';
  return null;
}
