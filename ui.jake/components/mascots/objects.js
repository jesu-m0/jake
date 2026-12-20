import { Face, INK } from './Face';
import { GOLD, WHITE, Spark, starPoints, at } from './parts';

// Objetos (things that live around a chess game) and Sin sentido (the ones
// that are here because they're funny).

const STAR = starPoints(50, 54, 36, 17);
const RAYS = [-150, -120, -90, -60, -30].map((deg) => {
  const a = (deg * Math.PI) / 180;
  const p = (r) => `${(50 + r * Math.cos(a)).toFixed(1)} ${(40 + r * Math.sin(a)).toFixed(1)}`;
  return `M${p(32)}L${p(39)}`;
});

export const OBJECTS = [
  {
    id: 'tictac',
    name: 'Tic-Tac',
    line: 'El reloj de ajedrez: sus dos esferas son los ojos. Pulsa un botón, luego el otro, sin parar.',
    draw: ({ mood }) => {
      const body = '#3a4152';
      const D = '#2a3040';
      const ticks = [];
      for (const cx of [32, 68]) {
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          const r0 = i % 3 ? 11.2 : 10;
          ticks.push(
            <path
              key={`${cx}${i}`}
              d={`M${(cx + r0 * Math.cos(a)).toFixed(1)} ${(56 + r0 * Math.sin(a)).toFixed(1)}L${(cx + 12.4 * Math.cos(a)).toFixed(1)} ${(56 + 12.4 * Math.sin(a)).toFixed(1)}`}
              stroke="#9aa0ab"
              strokeWidth={i % 3 ? 0.8 : 1.4}
            />,
          );
        }
      }
      return (
        <>
          <g className="mz-press">
            <rect x="27" y="22" width="10" height="12" rx="2" fill="#a1a1aa" />
            <rect x="24" y="18" width="16" height="6" rx="3" fill="#eb5757" />
          </g>
          <g className="mz-press mz-press-b">
            <rect x="63" y="22" width="10" height="12" rx="2" fill="#a1a1aa" />
            <rect x="60" y="18" width="16" height="6" rx="3" fill="#5b9bd5" />
          </g>
          <rect x="12" y="32" width="76" height="54" rx="10" fill={body} />
          <rect x="12" y="32" width="76" height="7" rx="3.5" fill="#4a5266" />
          <circle cx="32" cy="56" r="15.5" fill={D} />
          <circle cx="68" cy="56" r="15.5" fill={D} />
          <Face
            mood={mood}
            x={50}
            y={56}
            gap={36}
            s={1.95}
            pupil={0.55}
            eyes="big"
            sclera="#f4f4f6"
            keepSclera
            browInk="#c8c8d0"
            mouthInk="#c8c8d0"
            mouthY={22}
            ms={0.8}
            cheeks={false}
            tear={false}
            think={[90, 16]}
          />
          {mood !== 'happy' && ticks}
          <path d="M44 42l4.5 1.8-4.5 1.8z" fill="#eb5757" />
        </>
      );
    },
  },
  {
    id: 'e4',
    name: 'E4',
    line: 'Una casilla, la más famosa: la de la primera jugada. Siempre en el centro de todo.',
    draw: ({ mood }) => {
      const L = '#dee3e6';
      const D = '#8ca2ad';
      return (
        <>
          <path d="M40 80v7M60 80v7" stroke="#6f8692" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="38" cy="89" rx="4.5" ry="2.4" fill="#5b6f7a" />
          <ellipse cx="62" cy="89" rx="4.5" ry="2.4" fill="#5b6f7a" />
          <path d="M24 58C18 58 14 54 13 48" stroke={D} strokeWidth="4" strokeLinecap="round" fill="none" />
          <g className="mz-wave-arm" style={at(76, 56)}>
            <path d="M76 56C84 52 86 44 84 36" stroke={D} strokeWidth="4" strokeLinecap="round" fill="none" />
          </g>
          <rect x="22" y="30" width="56" height="54" rx="9" fill={D} />
          <rect x="22" y="26" width="56" height="52" rx="9" fill={L} />
          <text x="28" y="38" fontSize="8" fontWeight="600" fill={D} fontFamily="var(--font-mono), monospace">e4</text>
          <Face mood={mood} x={50} y={50} gap={18} s={1} mouthY={10} think={[88, 18]} />
        </>
      );
    },
  },
  {
    id: 'tabi',
    name: 'Tabi',
    line: 'Un tablero con patas que se va de paseo. Lleva las casillas puestas.',
    draw: ({ mood }) => {
      const sq = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          sq.push(<rect key={`${r}${c}`} x={22 + c * 14} y={20 + r * 14} width="14" height="14" fill={(r + c) % 2 ? '#316549' : '#ebece8'} />);
        }
      }
      return (
        <>
          <g className="mz-step"><path d="M38 82v7" stroke="#173a2a" strokeWidth="4.5" strokeLinecap="round" /></g>
          <g className="mz-step mz-step-b"><path d="M62 82v7" stroke="#173a2a" strokeWidth="4.5" strokeLinecap="round" /></g>
          <rect x="18" y="20" width="64" height="66" rx="8" fill="#173a2a" />
          <rect x="18" y="16" width="64" height="64" rx="8" fill="#1f4a36" />
          {sq}
          <Face mood={mood} x={50} y={41} gap={20} s={1.05} eyes="big" halo="#ebece8" browInk="#17171c" mouthY={17} think={[90, 12]} />
        </>
      );
    },
  },
  {
    id: 'brilli',
    name: 'Brilli',
    line: 'La jugada brillante (!!) hecha piedra preciosa. Sale muy poco, y cuando sale, brilla.',
    draw: ({ mood }) => {
      const T = '#26c2a3';
      return (
        <>
          <path d="M30 30H70L84 46L50 88L16 46Z" fill={T} stroke={T} strokeWidth="2" strokeLinejoin="round" />
          <path d="M30 30L38 46H62L70 30Z" fill="#7ce8d1" />
          <path d="M30 30L16 46H38Z" fill="#4fd6ba" />
          <path d="M70 30L84 46H62Z" fill="#17a689" />
          <path d="M16 46H38L50 88Z" fill="#1fb395" />
          <path d="M84 46H62L50 88Z" fill="#0f8a72" />
          <Spark x={82} y={22} r={6} />
          <Spark x={18} y={24} r={4} delay={0.7} />
          <Spark x={80} y={72} r={3.5} delay={1.4} />
          <Face mood={mood} x={50} y={52} gap={16} s={0.9} mouthY={8} think={null} />
        </>
      );
    },
  },
  {
    id: 'pifia',
    name: 'Pifia',
    line: 'Una piel de plátano: el error grave (??) en persona. Resbala sin que nadie la empuje.',
    draw: ({ mood }) => {
      const P = '#f5d547';
      const PD = '#d9b52f';
      return (
        <>
          <path d="M47 24C47 19 49 15 50 12C51 15 53 19 53 24Z" fill="#8a7a3a" />
          <path d="M38 34C38 22 62 22 62 34L63 66H37Z" fill="#fff4c9" />
          <path d="M37 60C28 64 20 74 14 86C22 89 30 84 36 76C38 70 40 66 42 64Z" fill={P} />
          <path d="M63 60C72 64 80 74 86 86C78 89 70 84 64 76C62 70 60 66 58 64Z" fill={P} />
          <path d="M36 58H64V66C56 70 44 70 36 66Z" fill={P} />
          <path d="M42 64C40 74 44 84 50 90C56 84 60 74 58 64Z" fill={PD} />
          <circle cx="15" cy="86" r="2" fill="#7a6a3a" />
          <circle cx="85" cy="86" r="2" fill="#7a6a3a" />
          <Face mood={mood} x={50} y={40} gap={12} s={0.8} mouthY={8} />
        </>
      );
    },
  },
  {
    id: 'teoria',
    name: 'Teoría',
    line: 'Un libro de aperturas que se las sabe todas de memoria. Lleva gafas, claro.',
    draw: ({ mood }) => {
      const C = '#5b6fd6';
      const D = '#4357b8';
      return (
        <>
          <g className="mz-sway" style={at(61, 82)}>
            <path d="M58 81V94L61 91L64 94V81Z" fill="#eb5757" />
          </g>
          <rect x="30" y="20" width="50" height="64" rx="5" fill="#f4f2ee" />
          <path d="M77 26V80M74 24V82" stroke="#d8d4cc" strokeWidth="1" />
          <rect x="22" y="16" width="52" height="66" rx="6" fill={C} />
          <rect x="22" y="16" width="9" height="66" rx="4" fill={D} />
          <rect x="37" y="23" width="30" height="9" rx="2" fill={GOLD} />
          <text x="52" y="30" fontSize="6.5" fontWeight="700" textAnchor="middle" fill={D} fontFamily="var(--font-mono), monospace">1.e4 e5</text>
          <Face mood={mood} x={52} y={51} gap={18} s={0.9} mouthY={12} think={[90, 14]} />
          <g fill="rgba(255,255,255,.12)" stroke={INK} strokeWidth="2">
            <circle cx="43" cy="51" r="7.5" />
            <circle cx="61" cy="51" r="7.5" />
          </g>
          <path d="M50.5 50Q52 48 53.5 50" stroke={INK} strokeWidth="2" fill="none" />
        </>
      );
    },
  },
  {
    id: 'racha',
    name: 'Racha',
    line: 'La llama de la racha: cuantos más días seguidos entrenas, más grande se hace.',
    draw: ({ mood }) => (
      <>
        <g className="mz-flicker" style={at(50, 88)}>
          <path d="M50 8C60 24 80 36 80 58C80 76 66 88 50 88C34 88 20 76 20 58C20 44 30 36 34 24C38 34 42 38 46 38C44 28 46 18 50 8Z" fill="#f2994a" />
          <path d="M50 34C58 44 70 52 70 64C70 77 61 84 50 84C39 84 30 77 30 64C30 56 36 50 39 44C41 50 44 52 47 52C46 46 47 40 50 34Z" fill={GOLD} />
        </g>
        <Face mood={mood} x={50} y={64} gap={14} s={0.85} mouthY={8} />
      </>
    ),
  },
  {
    id: 'estrellita',
    name: 'Estrellita',
    line: 'La tercera estrella de un nivel de puzles: la que más cuesta y la que más presume.',
    draw: ({ mood }) => (
      <>
        <g className="mz-tilt" style={at(50, 56)}>
          <polygon points={STAR} fill={GOLD} stroke={GOLD} strokeWidth="8" strokeLinejoin="round" />
          <ellipse cx="38" cy="38" rx="3" ry="5" fill="#fff" opacity=".35" transform="rotate(35 38 38)" />
          <Face mood={mood} x={50} y={55} gap={14} s={0.85} mouthY={8} />
        </g>
        <Spark x={86} y={20} r={5} fill={GOLD} />
        <Spark x={14} y={30} r={3.5} fill={GOLD} delay={1} />
      </>
    ),
  },
  {
    id: 'abandono',
    name: 'Abandono',
    line: 'Una bandera blanca. Abandona en cuanto le dan el primer jaque, eso sí, con mucha dignidad.',
    shadow: 18,
    draw: ({ mood }) => (
      <>
        <rect x="22" y="12" width="5" height="78" rx="2.5" fill="#a1a1aa" />
        <circle cx="24.5" cy="11" r="4" fill={GOLD} />
        <g className="mz-wave" style={at(27, 34)}>
          <path d="M27 16C42 10 58 24 84 16V54C58 62 42 48 27 54Z" fill={WHITE} />
          <path d="M57 19C61 30 61 44 57 55" stroke="#d4d4dc" strokeWidth="2" fill="none" />
          <Face mood={mood} x={55} y={34} gap={14} s={0.8} mouthY={8} think={[90, 10]} />
        </g>
      </>
    ),
  },
  {
    id: 'apertura',
    name: 'Apertura',
    line: 'Un pollito saliendo del huevo: todo empieza por la apertura.',
    draw: ({ mood }) => {
      const Y = '#ffd95c';
      const YD = '#f2c94c';
      const S = '#f4efe6';
      return (
        <>
          <circle cx="50" cy="45" r="21" fill={Y} />
          <path d="M48 25C46 19 48 15 52 14C50 18 52 21 54 24Z" fill={YD} />
          <g transform="rotate(-14 50 27)">
            <path d="M33 30L38 34L44 28L50 34L56 28L62 33L67 30C65 18 35 18 33 30Z" fill={S} />
          </g>
          <ellipse cx="29" cy="58" rx="5" ry="8" fill={YD} transform="rotate(35 29 58)" />
          <ellipse cx="71" cy="58" rx="5" ry="8" fill={YD} transform="rotate(-35 71 58)" />
          <path d="M22 58L30 52L37 60L44 52L51 60L58 52L65 60L72 52L78 58C80 76 68 88 50 88C32 88 20 76 22 58Z" fill={S} />
          <g fill="#ddd5c6">
            <circle cx="36" cy="74" r="2.4" />
            <circle cx="63" cy="78" r="1.8" />
            <circle cx="57" cy="68" r="1.4" />
          </g>
          <path d="M46.5 47h7l-3.5 4.5z" fill="#f2994a" stroke="#f2994a" strokeWidth="1.5" strokeLinejoin="round" />
          <Face mood={mood} x={50} y={40} gap={14} s={0.85} mouth={false} think={[84, 18]} />
        </>
      );
    },
  },
  {
    id: 'idea',
    name: 'Idea',
    line: 'La bombilla que se enciende cuando ves la jugada buena. Tarda, pero se enciende.',
    anim: 'float',
    draw: ({ mood }) => (
      <>
        <g className="mz-glow" fill="#ffe27a">
          <circle cx="50" cy="40" r="35" opacity=".06" />
          <circle cx="50" cy="40" r="30" opacity=".08" />
        </g>
        <g className="mz-glow" stroke="#ffe27a" strokeWidth="3" strokeLinecap="round">
          {RAYS.map((d) => <path key={d} d={d} />)}
        </g>
        <path d="M50 14C65 14 76 25 76 40C76 50 70 56 64 62C61 65 60 68 60 70H40C40 68 39 65 36 62C30 56 24 50 24 40C24 25 35 14 50 14Z" fill="#ffe27a" />
        <path d="M33 35C34 28 39 23 45 21" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".7" />
        <rect x="39" y="69" width="22" height="6" rx="2" fill="#a1a1aa" />
        <rect x="40" y="75" width="20" height="5" rx="2" fill="#7a7a84" />
        <rect x="41" y="80" width="18" height="5" rx="2" fill="#a1a1aa" />
        <path d="M45 85h10l-2 4h-6z" fill="#7a7a84" />
        <Face mood={mood} x={50} y={40} gap={16} s={0.95} mouthY={10} think={null} />
      </>
    ),
  },
  {
    id: 'mate',
    name: 'Mate',
    line: 'Jaque mate… y un mate, para celebrarlo. Viene con su bombilla.',
    draw: ({ mood }) => {
      const T = '#3fa796';
      return (
        <>
          <path d="M33 34C26 44 22 54 22 64C22 80 34 90 50 90C66 90 78 80 78 64C78 54 74 44 67 34Z" fill={T} />
          <path d="M24 70C36 75 64 75 76 70" stroke={GOLD} strokeWidth="3" fill="none" />
          <g fill={GOLD}>
            <circle cx="34" cy="79" r="1.4" />
            <circle cx="50" cy="81" r="1.4" />
            <circle cx="66" cy="79" r="1.4" />
          </g>
          <rect x="31" y="30" width="38" height="7" rx="3.5" fill="#c9ced8" />
          <ellipse cx="50" cy="31" rx="15" ry="3" fill="#7fb85a" />
          <path d="M56 32L71 8" stroke="#c9ced8" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M69 9l6-3" stroke="#c9ced8" strokeWidth="3" strokeLinecap="round" />
          <g stroke="#a1a1aa" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7">
            <path className="mz-steam" d="M42 24c-3-4 3-6 0-10" />
            <path className="mz-steam" style={{ animationDelay: '1.4s' }} d="M50 22c-3-4 3-6 0-10" />
          </g>
          <Face mood={mood} x={50} y={52} gap={17} s={0.95} mouthY={9} think={[88, 30]} />
        </>
      );
    },
  },
  {
    id: 'blitz',
    name: 'Blitz',
    line: 'Partidas de tres minutos y tres cafés. No duerme desde 2019.',
    anim: 'jitter',
    draw: ({ mood }) => {
      const M = '#eb5757';
      const D = '#c94040';
      return (
        <>
          <path d="M72 46C86 46 86 70 72 70" stroke={M} strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M24 32H74L71 80C71 85 67 88 62 88H36C31 88 27 85 27 80Z" fill={M} />
          <ellipse cx="49" cy="32" rx="25" ry="5" fill={D} />
          <ellipse cx="49" cy="32.5" rx="21.5" ry="3.6" fill="#6b4430" />
          <path d="M52 66l-6 8.5h5l-3 8 9-10.5h-5l3-6z" fill="#fff" opacity=".9" />
          <g stroke="#a1a1aa" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7">
            <path className="mz-steam" d="M40 24c-3-4 3-6 0-10" />
            <path className="mz-steam" style={{ animationDelay: '0.9s' }} d="M50 22c-3-4 3-6 0-10" />
            <path className="mz-steam" style={{ animationDelay: '1.8s' }} d="M60 24c-3-4 3-6 0-10" />
          </g>
          {(mood === 'idle' || mood === 'think' || mood === 'sad') && (
            <path d="M35 57q5 2.4 10 0M53 57q5 2.4 10 0" stroke={D} strokeWidth="1.5" fill="none" strokeLinecap="round" />
          )}
          <Face mood={mood} x={49} y={50} gap={18} s={1} mouthY={9} think={[88, 16]} />
        </>
      );
    },
  },
];

export const ODD = [
  {
    id: 'pixel',
    name: 'Píxel',
    line: 'Hecho de cuadraditos, como el de Claude. Lleva una corona de píxeles, por si acaso.',
    draw: ({ mood }) => {
      const C = '#d97757';
      const D = '#b85c3e';
      return (
        <g shapeRendering="crispEdges">
          <g className="mz-step">
            <rect x="27" y="66" width="7" height="13" fill={D} />
            <rect x="57" y="66" width="7" height="13" fill={D} />
          </g>
          <g className="mz-step mz-step-b">
            <rect x="37" y="66" width="7" height="13" fill={D} />
            <rect x="67" y="66" width="7" height="13" fill={D} />
          </g>
          <rect x="14" y="46" width="8" height="10" fill={C} />
          <rect x="78" y="46" width="8" height="10" fill={C} />
          <rect x="22" y="36" width="56" height="32" fill={C} />
          <g fill={GOLD}>
            <rect x="38" y="29" width="24" height="7" />
            <rect x="38" y="22" width="5" height="7" />
            <rect x="47.5" y="19" width="5" height="10" />
            <rect x="57" y="22" width="5" height="7" />
          </g>
          <rect x="47.5" y="30.5" width="5" height="4" fill="#eb5757" />
          <Face mood={mood} x={50} y={51} gap={22} s={1.15} eyes="pixel" mouth={false} cheeks={false} tear={false} think={[88, 20]} />
        </g>
      );
    },
  },
  {
    id: 'seton',
    name: 'Setón',
    line: '¿Es un peón o es una seta? Ni ella lo sabe.',
    draw: ({ mood }) => (
      <>
        <path d="M37 48H63C65 62 67 76 70 86C70 88 68 90 66 90H34C32 90 30 88 30 86C33 76 35 62 37 48Z" fill="#f4ead8" />
        <path d="M12 46C12 22 30 10 50 10C70 10 88 22 88 46C88 53 12 53 12 46Z" fill="#eb5757" />
        <path d="M16 48C30 53 70 53 84 48C80 53 20 53 16 48Z" fill="#c94040" />
        <g fill="#fff">
          <circle cx="30" cy="30" r="5" />
          <circle cx="50" cy="19" r="4.5" />
          <circle cx="70" cy="30" r="5.5" />
          <circle cx="41" cy="40" r="3" />
          <circle cx="62" cy="42" r="2.6" />
          <circle cx="21" cy="42" r="2.4" />
        </g>
        <Face mood={mood} x={50} y={65} gap={14} s={0.85} mouthY={9} think={[90, 56]} />
      </>
    ),
  },
  {
    id: 'pinchos',
    name: 'Pinchos',
    line: 'Un cactus que juega siempre a la defensiva. No le abraces.',
    draw: ({ mood }) => {
      const G = '#56b870';
      return (
        <>
          <path d="M34 54H26C22 54 20 51 20 47V36" stroke={G} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M66 46H74C78 46 80 43 80 39V30" stroke={G} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="34" y="18" width="32" height="58" rx="16" fill={G} />
          <path d="M36 30l-3-1M64 34l3-1M36 62l-3 1M64 64l3 1M17 40l-3-1M83 33l3-1M24 57l-1 3M76 49l1 3" stroke="#e8f5d0" strokeWidth="1.4" strokeLinecap="round" />
          <g fill="#ff7eb6">
            <circle cx="46" cy="15" r="3.4" />
            <circle cx="54" cy="15" r="3.4" />
            <circle cx="50" cy="11.5" r="3.4" />
            <circle cx="47" cy="19.5" r="3.4" />
            <circle cx="53" cy="19.5" r="3.4" />
          </g>
          <circle cx="50" cy="16" r="2.4" fill={GOLD} />
          <rect x="26" y="70" width="48" height="8" rx="2.5" fill="#e07a5f" />
          <path d="M30 78H70L66 90H34Z" fill="#c4614a" />
          <Face mood={mood} x={50} y={44} gap={13} s={0.85} mouthY={9} think={[90, 16]} />
        </>
      );
    },
  },
  {
    id: 'tempo',
    name: 'Tempo',
    line: 'Una gota de gelatina morada que siempre gana un tiempo. Nadie sabe qué pieza es.',
    draw: ({ mood }) => (
      <g className="mz-squish" style={at(50, 88)}>
        <path d="M12 88C8 62 24 30 50 30C76 30 92 62 88 88Z" fill="#a78bfa" />
        <ellipse cx="33" cy="47" rx="5" ry="8" fill="#fff" opacity=".35" transform="rotate(35 33 47)" />
        <circle cx="72" cy="74" r="3" fill="#c9b8ff" opacity=".7" />
        <circle cx="26" cy="78" r="2" fill="#c9b8ff" opacity=".7" />
        <Face mood={mood} x={50} y={58} gap={20} s={1.05} mouthY={10} think={[88, 22]} />
      </g>
    ),
  },
  {
    id: 'vision',
    name: 'Visión',
    line: 'Un solo ojo enorme que ve el tablero entero a la vez. Un poco inquietante.',
    draw: ({ mood }) => {
      const B = '#7c6fd9';
      const D = '#6152c2';
      return (
        <>
          <path d="M37 28L33 12L45 23Z" fill={D} />
          <path d="M63 28L67 12L55 23Z" fill={D} />
          <ellipse cx="20" cy="62" rx="5" ry="8" fill={D} transform="rotate(20 20 62)" />
          <ellipse cx="80" cy="62" rx="5" ry="8" fill={D} transform="rotate(-20 80 62)" />
          <ellipse cx="38" cy="88" rx="8" ry="3.6" fill={D} />
          <ellipse cx="62" cy="88" rx="8" ry="3.6" fill={D} />
          <circle cx="50" cy="56" r="32" fill={B} />
          <ellipse cx="50" cy="81" rx="13" ry="5" fill="#9a8ff0" opacity=".6" />
          <Face mood={mood} x={50} y={49} s={2.05} eyes="big" single iris="#26c2a3" lid={B} keepSclera mouthY={23} ms={1} think={[90, 14]} />
        </>
      );
    },
  },
  {
    id: 'colgada',
    name: 'Colgada',
    line: 'El fantasma de la dama que dejaste colgada. Vuelve en cada partida para recordártelo.',
    anim: 'float',
    draw: ({ mood }) => (
      <>
        <path d="M22 56C16 58 12 54 12 50M78 56C84 58 88 54 88 50" stroke="#eef0f6" strokeWidth="6" strokeLinecap="round" fill="none" />
        <path d="M22 50C22 26 36 14 50 14C64 14 78 26 78 50V82Q72 90 66 82Q60 74 54 82Q48 90 42 82Q36 74 30 82Q26 88 22 82Z" fill="#eef0f6" opacity=".95" />
        <path d="M28 46C28 34 34 26 42 22" stroke="#fff" strokeWidth="3" fill="none" opacity=".7" strokeLinecap="round" />
        <g transform="rotate(-14 42 16)">
          <path d="M32 18L33 8L38 13L42 6L46 13L51 8L52 18Z" fill={GOLD} />
          <circle cx="33" cy="7.5" r="1.8" fill={GOLD} />
          <circle cx="42" cy="5.5" r="1.8" fill={GOLD} />
          <circle cx="51" cy="7.5" r="1.8" fill={GOLD} />
        </g>
        <Face mood={mood} x={50} y={44} gap={16} s={0.95} mouthY={10} cheekColor="#c9b8ff" />
      </>
    ),
  },
  {
    id: 'tostada',
    name: 'Tostada',
    line: 'Una tostada. No tiene nada que ver con el ajedrez. Le gusta mirar.',
    draw: ({ mood }) => {
      const crust = '#d9a05b';
      return (
        <>
          <path d="M24 60C18 62 13 58 12 54M76 60C82 62 87 58 88 54" stroke={crust} strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M40 86v3M60 86v3" stroke={crust} strokeWidth="4" strokeLinecap="round" />
          <path d="M24 42C14 40 12 22 28 18C36 10 64 10 72 18C88 22 86 40 76 42V82C76 86 74 88 70 88H30C26 88 24 86 24 82Z" fill={crust} />
          <path d="M29 42C21 40 20 26 31 23C38 16 62 16 69 23C80 26 79 40 71 42V80C71 82 70 83 68 83H32C30 83 29 82 29 80Z" fill="#f3d29a" />
          <g transform="rotate(-8 50 34)">
            <rect x="40" y="27" width="20" height="13" rx="3" fill="#ffe27a" />
            <rect x="40" y="36" width="20" height="4" rx="2" fill={GOLD} />
          </g>
          <path d="M44 40v5a2 2 0 0 0 4 0v-5Z" fill="#ffe27a" />
          <Face mood={mood} x={50} y={58} gap={16} s={0.9} mouthY={10} think={[90, 20]} />
        </>
      );
    },
  },
];
