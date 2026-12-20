import { Face } from './Face';
import { GOLD, GOLD_D, Spark, at } from './parts';

// Piezas: the six chess pieces with a face, plus four that play with them.

export const PIECES = [
  {
    id: 'peki',
    name: 'Peki',
    line: 'El peón de siempre, con brazos. Pequeño, pero el que más trabaja.',
    draw: ({ mood }) => {
      const G = '#7fb85a';
      const D = '#5a8a3c';
      return (
        <>
          <g className="mz-sway" style={at(36, 60)}>
            <ellipse cx="33" cy="66" rx="5" ry="7.5" fill={D} transform="rotate(30 33 66)" />
          </g>
          <ellipse cx="67" cy="66" rx="5" ry="7.5" fill={D} transform="rotate(-30 67 66)" />
          <path d="M41 52h18l8 27H33z" fill={G} />
          <rect x="35" y="49" width="30" height="7" rx="3.5" fill={D} />
          <circle cx="50" cy="34" r="18" fill={G} />
          <ellipse cx="42" cy="25" rx="3.5" ry="5.5" fill="#fff" opacity=".22" transform="rotate(35 42 25)" />
          <rect x="24" y="77" width="52" height="13" rx="6.5" fill={D} />
          <Face mood={mood} x={50} y={33} gap={13} s={0.9} mouthY={8} />
        </>
      );
    },
  },
  {
    id: 'torreon',
    name: 'Torreón',
    line: 'Gruñón pero leal: no se mueve de su columna ni aunque se lo pidas.',
    draw: ({ mood }) => {
      const S = '#8e9bb0';
      const D = '#6b778b';
      return (
        <>
          <path d="M32 34h36l3 44H29z" fill={S} />
          <rect x="26" y="26" width="48" height="10" rx="2" fill={S} />
          <rect x="26" y="13" width="12" height="15" rx="2" fill={S} />
          <rect x="44" y="13" width="12" height="15" rx="2" fill={S} />
          <rect x="62" y="13" width="12" height="15" rx="2" fill={S} />
          <rect x="29" y="35" width="42" height="3.5" fill={D} />
          <path d="M35 66h7M59 70h7M37 74h5M58 47h6" stroke={D} strokeWidth="2" strokeLinecap="round" />
          <rect x="21" y="76" width="58" height="14" rx="6" fill={D} />
          <Face mood={mood} x={50} y={51} gap={17} s={1} brows="grumpy" mouthY={10} />
        </>
      );
    },
  },
  {
    id: 'brinco',
    name: 'Brinco',
    line: 'El caballo: nunca va recto. Salta por encima de todo y cae donde no lo esperas.',
    draw: ({ mood }) => {
      const W = '#f0e6d6';
      const M = '#8b6fd6';
      return (
        <>
          <g fill={M}>
            <circle cx="39" cy="30" r="7" />
            <circle cx="33" cy="41" r="7.5" />
            <circle cx="30" cy="53" r="7.5" />
            <circle cx="30" cy="65" r="7" />
            <circle cx="47" cy="21" r="5.5" />
          </g>
          <path d="M48 26L46 8L58 20Z" fill={W} />
          <path d="M49.5 21L48.5 13L54.5 19Z" fill="#f2a7b8" />
          <path d="M34 80C30 66 30 50 36 38C42 26 52 18 62 18C70 18 78 24 82 34C85 42 84 50 78 53C73 56 66 54 62 50C60 58 63 70 68 80Z" fill={W} />
          <ellipse cx="78.5" cy="41" rx="1.5" ry="2.2" fill="#c9bba3" />
          <rect x="22" y="78" width="56" height="12" rx="6" fill="#6f56b8" />
          <Face mood={mood} x={62} y={33} gap={12} s={0.85} mouthY={13} ms={0.75} side={1} think={[88, 12]} />
        </>
      );
    },
  },
  {
    id: 'ladino',
    name: 'Ladino',
    line: 'El alfil. Solo ve en diagonal, así que lo mira todo de lado.',
    draw: ({ mood }) => {
      const P = '#9b7fd4';
      const D = '#7a5fb5';
      return (
        <>
          <path d="M41 60h18l8 19H33z" fill={P} />
          <rect x="35" y="56" width="30" height="7" rx="3.5" fill={D} />
          <path d="M50 16C67 26 71 44 63 57H37C29 44 33 26 50 16Z" fill={P} />
          <circle cx="50" cy="13" r="5" fill={P} />
          <path d="M57 23L48 32" stroke={D} strokeWidth="3.4" strokeLinecap="round" />
          <rect x="24" y="77" width="52" height="13" rx="6.5" fill={D} />
          <Face mood={mood} x={50} y={45} gap={12} s={0.85} mouthY={8} tilt={-12} />
        </>
      );
    },
  },
  {
    id: 'dama',
    name: 'Dama',
    line: 'La reina: va adonde quiere y lo sabe. Pestañas incluidas.',
    draw: ({ mood }) => {
      const P = '#e46aa0';
      const D = '#c24d82';
      return (
        <>
          <path d="M41 64h18l9 15H32z" fill={P} />
          <rect x="35" y="60" width="30" height="7" rx="3.5" fill={D} />
          <path d="M32 30h36c0 16-5 26-9 32H41c-4-6-9-16-9-32z" fill={P} />
          <path d="M30 33L31 17L41 26L50 12L59 26L69 17L70 33Z" fill={GOLD} />
          <circle cx="31" cy="16" r="3.4" fill={GOLD} />
          <circle cx="50" cy="11" r="3.6" fill={GOLD} />
          <circle cx="69" cy="16" r="3.4" fill={GOLD} />
          <circle cx="50" cy="27" r="2.4" fill="#ff9ec7" />
          <rect x="30" y="30" width="40" height="4" rx="2" fill={GOLD_D} />
          <rect x="22" y="77" width="56" height="13" rx="6.5" fill={D} />
          <Face mood={mood} x={50} y={45} gap={13} s={0.85} lashes mouthY={8} />
        </>
      );
    },
  },
  {
    id: 'rey-rollo',
    name: 'Rey Rollo',
    line: 'El rey: gordito, con bigote y muy poco amigo de moverse. Si cae él, cae todo.',
    draw: ({ mood }) => {
      const B = '#5b8bd9';
      const D = '#3f6bb5';
      return (
        <>
          <rect x="22" y="76" width="56" height="14" rx="7" fill={D} />
          <ellipse cx="50" cy="58" rx="28" ry="25" fill={B} />
          <ellipse cx="50" cy="70" rx="16" ry="10" fill="#8fb0e8" opacity=".5" />
          <rect x="47.5" y="7" width="5" height="19" rx="2" fill={GOLD} />
          <rect x="42" y="11" width="16" height="5" rx="2" fill={GOLD} />
          <path d="M34 38L35 26L42 31L50 23L58 31L65 26L66 38Z" fill={GOLD} />
          <rect x="33" y="34" width="34" height="6" rx="2" fill={GOLD_D} />
          <Face mood={mood} x={50} y={47} gap={17} s={1} mouthY={15} />
          <path d="M50 55C46 51 39 51 36 56C40 55 45 58 50 57C55 58 60 55 64 56C61 51 54 51 50 55Z" fill="#f4efe6" />
        </>
      );
    },
  },
  {
    id: 'promo',
    name: 'Promo',
    line: 'Un peón que sueña con llegar al final y coronar. Ya se ha comprado la corona.',
    draw: ({ mood }) => {
      const T = '#3fb6a8';
      const D = '#2b8f84';
      return (
        <>
          <path d="M41 54h18l8 25H33z" fill={T} />
          <rect x="35" y="51" width="30" height="7" rx="3.5" fill={D} />
          <circle cx="50" cy="35" r="18" fill={T} />
          <g transform="rotate(16 52 18)">
            <path d="M40 21L41 10L46 15L51 7L56 15L61 10L62 21Z" fill={GOLD} />
            <rect x="40" y="19" width="22" height="4" rx="1.5" fill={GOLD_D} />
          </g>
          <rect x="24" y="77" width="52" height="13" rx="6.5" fill={D} />
          <Spark x={76} y={14} r={5} fill={GOLD} />
          <Spark x={24} y={22} r={3.5} fill={GOLD} delay={0.9} />
          <Face mood={mood} x={50} y={36} gap={13} s={0.9} eyes="sleepy" mouthY={8} think={[82, 30]} />
        </>
      );
    },
  },
  {
    id: 'doblados',
    name: 'Los Doblados',
    line: 'Dos peones en la misma columna: inseparables… y un poco débiles.',
    draw: ({ mood }) => {
      const I = '#e9e2d0';
      const D = '#c8bea6';
      const B = '#a99f87';
      return (
        <>
          <path d="M42 67h16l7 12H35z" fill={I} />
          <rect x="38" y="62" width="24" height="6" rx="3" fill={D} />
          <circle cx="50" cy="52" r="12" fill={I} />
          <rect x="26" y="77" width="48" height="13" rx="6.5" fill={B} />
          <Face mood={mood} x={50} y={52} gap={10} s={0.7} mouthY={6} think={null} />
          <g className="mz-sway" style={at(50, 42)}>
            <path d="M44 31h12l4 7H40z" fill={I} />
            <rect x="41" y="28" width="18" height="5" rx="2.5" fill={D} />
            <circle cx="50" cy="20" r="10" fill={I} />
            <rect x="37" y="37" width="26" height="6" rx="3" fill={B} />
            <Face mood={mood} x={50} y={20} gap={8} s={0.58} mouthY={5} think={[72, 10]} />
          </g>
        </>
      );
    },
  },
  {
    id: 'enroque',
    name: 'Enroque',
    line: 'Torre y rey, siempre abrazados. Cambian de sitio de un salto y nadie sabe cómo.',
    shadow: 38,
    draw: ({ mood }) => {
      const R = '#f2767a';
      const RD = '#d4565b';
      const K = '#f2c94c';
      const KD = '#d4a93a';
      return (
        <>
          <rect x="13" y="24" width="8" height="10" rx="1.5" fill={R} />
          <rect x="23.5" y="24" width="8" height="10" rx="1.5" fill={R} />
          <rect x="34" y="24" width="8" height="10" rx="1.5" fill={R} />
          <rect x="13" y="32" width="29" height="7" rx="1.5" fill={R} />
          <path d="M16 39h23l2 36H14z" fill={R} />
          <rect x="10" y="74" width="35" height="16" rx="6" fill={RD} />
          <rect x="65.5" y="7" width="5" height="17" rx="2" fill={KD} />
          <rect x="61" y="11" width="14" height="5" rx="2" fill={KD} />
          <path d="M54 27h28c0 22-6 35-8 47H62c-2-12-8-25-8-47z" fill={K} />
          <rect x="53" y="24" width="30" height="6" rx="2" fill={KD} />
          <rect x="50" y="74" width="36" height="16" rx="6" fill={KD} />
          <path d="M37 60Q47 54 57 58" stroke={R} strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M59 65Q49 71 39 67" stroke={K} strokeWidth="5" fill="none" strokeLinecap="round" />
          <Face mood={mood} x={27.5} y={52} gap={10} s={0.65} mouthY={7} think={null} />
          <Face mood={mood} x={68} y={42} gap={11} s={0.7} mouthY={7} think={[90, 12]} />
        </>
      );
    },
  },
  {
    id: 'gelatin',
    name: 'Gelatín',
    line: 'Un peón de gelatina. Tiembla con cada jugada, la suya y la tuya.',
    shadow: 34,
    draw: ({ mood }) => {
      const L = '#b6e36b';
      const D = '#93c94a';
      return (
        <>
          <ellipse cx="50" cy="86" rx="34" ry="6" fill="#d8dde6" />
          <ellipse cx="50" cy="85" rx="26" ry="3.5" fill="#b9c0cc" />
          <g className="mz-wobble" style={at(50, 85)}>
            <g opacity=".93">
              <path d="M36 50C38 62 30 74 26 85H74C70 74 62 62 64 50Z" fill={L} />
              <rect x="34" y="46" width="32" height="7" rx="3.5" fill={D} />
              <circle cx="50" cy="33" r="16" fill={L} />
            </g>
            <ellipse cx="43" cy="27" rx="3.5" ry="6" fill="#fff" opacity=".5" transform="rotate(35 43 27)" />
            <path d="M33 80C34 72 37 64 39 57" stroke="#fff" strokeWidth="2.5" opacity=".35" strokeLinecap="round" fill="none" />
            <circle cx="59" cy="70" r="2" fill="#fff" opacity=".45" />
            <circle cx="47" cy="77" r="1.4" fill="#fff" opacity=".45" />
            <Face mood={mood} x={50} y={34} gap={12} s={0.85} mouthY={8} />
          </g>
        </>
      );
    },
  },
];
