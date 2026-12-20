import { Face, INK } from './Face';
import { GOLD, WHITE, Spark, TinyPawn, at } from './parts';

// Animales: most of them have a chess reason to be here (the elephant is where
// the bishop's name comes from, the Dragon and the Hedgehog are real opening
// structures); a few are just good company.

function spikes(cx, cy, R, r, from, to, n) {
  const pts = [];
  for (let i = 0; i <= n * 2; i++) {
    const a = ((from + ((to - from) * i) / (n * 2)) * Math.PI) / 180;
    const rr = i % 2 ? R : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy - rr * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
const ERIZO_OUT = spikes(50, 60, 37, 27, 200, -20, 9);
const ERIZO_IN = spikes(50, 61, 31, 23, 190, -10, 8);

export const ANIMALS = [
  {
    id: 'bubo',
    name: 'Bubo',
    line: 'Búho sabio con el tablero en la barriga. El primo de Duo, pero de ajedrez.',
    draw: ({ mood }) => {
      const B = '#5b9bd5';
      const D = '#3f7cb8';
      return (
        <>
          <g className="mz-flap" style={at(27, 46)}>
            <ellipse cx="21" cy="60" rx="8" ry="17" fill={D} transform="rotate(14 21 60)" />
          </g>
          <g className="mz-flap mz-flap-r" style={at(73, 46)}>
            <ellipse cx="79" cy="60" rx="8" ry="17" fill={D} transform="rotate(-14 79 60)" />
          </g>
          <path d="M24 30L20 9L39 20Z" fill={B} />
          <path d="M76 30L80 9L61 20Z" fill={B} />
          <path d="M50 14C72 14 82 32 82 54C82 76 68 88 50 88C32 88 18 76 18 54C18 32 28 14 50 14Z" fill={B} />
          <circle cx="39" cy="38" r="12.5" fill="#8fbce6" />
          <circle cx="61" cy="38" r="12.5" fill="#8fbce6" />
          <rect x="37" y="58" width="26" height="24" rx="6" fill="#d8e9f8" />
          <g fill="#7fb0e0">
            <rect x="45.67" y="58" width="8.67" height="8" />
            <rect x="37" y="66" width="8.67" height="8" />
            <rect x="54.33" y="66" width="8.67" height="8" />
            <rect x="45.67" y="74" width="8.67" height="8" />
          </g>
          <path d="M45 46h10l-5 7z" fill={GOLD} stroke={GOLD} strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="42" cy="88.5" rx="5" ry="2.6" fill={GOLD} />
          <ellipse cx="58" cy="88.5" rx="5" ry="2.6" fill={GOLD} />
          <Face mood={mood} x={50} y={38} gap={22} s={1.15} eyes="big" mouth={false} lid={B} think={[90, 22]} />
        </>
      );
    },
  },
  {
    id: 'fil',
    name: 'Fil',
    line: '«Al-fil» es «el elefante» en árabe: de ahí viene el nombre del alfil. Lleva su mitra.',
    draw: ({ mood }) => {
      const G = '#9fb0c8';
      const D = '#7e90aa';
      const pink = '#e8b4c4';
      return (
        <>
          <g className="mz-sway" style={at(34, 44)}>
            <ellipse cx="22" cy="46" rx="15" ry="19" fill={G} />
            <ellipse cx="23" cy="47" rx="9.5" ry="13" fill={pink} />
          </g>
          <g className="mz-sway mz-sway-r" style={at(66, 44)}>
            <ellipse cx="78" cy="46" rx="15" ry="19" fill={G} />
            <ellipse cx="77" cy="47" rx="9.5" ry="13" fill={pink} />
          </g>
          <ellipse cx="50" cy="77" rx="22" ry="12" fill={D} />
          <rect x="32" y="78" width="11" height="12" rx="4" fill={D} />
          <rect x="57" y="78" width="11" height="12" rx="4" fill={D} />
          <circle cx="50" cy="46" r="23" fill={G} />
          <path d="M41 60q-2.5 6 2 9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M59 60q2.5 6-2 9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M44 55C43 67 45 77 53 81C59 84 65 80 63 75C58 77 53 72 55 55Z" fill={G} />
          <path d="M45.5 63h8.5M46.5 69h7.5" stroke={D} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M50 11C59 16 61 25 58 30H42C39 25 41 16 50 11Z" fill="#9b7fd4" />
          <circle cx="50" cy="9.5" r="3" fill="#9b7fd4" />
          <path d="M53.5 16l-5 6.5" stroke="#7a5fb5" strokeWidth="2" strokeLinecap="round" />
          <Face mood={mood} x={50} y={44} gap={18} s={0.95} mouth={false} think={[86, 14]} />
        </>
      );
    },
  },
  {
    id: 'draco',
    name: 'Draco',
    line: 'Por la variante del Dragón de la Siciliana. Echa humo cuando piensa.',
    draw: ({ mood }) => {
      const G = '#4cc38a';
      const D = '#33a06e';
      const O = '#f2994a';
      return (
        <>
          <path d="M70 80C86 82 94 72 90 60" stroke={G} strokeWidth="8" fill="none" strokeLinecap="round" />
          <path d="M88 51L97 62L83 62Z" fill={O} />
          <g className="mz-flap" style={at(28, 50)}>
            <path d="M28 46L6 32L10 48L3 56L24 60Z" fill={D} />
          </g>
          <g className="mz-flap mz-flap-r" style={at(72, 50)}>
            <path d="M72 46L94 32L90 48L97 56L76 60Z" fill={D} />
          </g>
          <path d="M44 20L50 8L56 20Z" fill={O} />
          <path d="M33 27L29 11L41 21Z" fill={GOLD} />
          <path d="M67 27L71 11L59 21Z" fill={GOLD} />
          <path d="M50 17C70 17 77 32 76 48C76 70 70 86 50 86C30 86 24 70 24 48C23 32 30 17 50 17Z" fill={G} />
          <ellipse cx="50" cy="68" rx="15" ry="16" fill="#c8f0b0" />
          <path d="M38 62h24M37 69h26M39 76h22" stroke="#a5da8c" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="38" cy="87" rx="7" ry="3.5" fill={D} />
          <ellipse cx="62" cy="87" rx="7" ry="3.5" fill={D} />
          <g fill="#a1a1aa">
            <circle className="mz-steam" cx="40" cy="12" r="2.6" />
            <circle className="mz-steam" style={{ animationDelay: '1.2s' }} cx="60" cy="12" r="2" />
          </g>
          <Face mood={mood} x={50} y={40} gap={17} s={1} mouthY={9} />
        </>
      );
    },
  },
  {
    id: 'erizo',
    name: 'Erizo',
    line: 'El Erizo es una estructura de peones de verdad: se encoge en su sitio, pero pincha.',
    draw: ({ mood }) => {
      const S = '#6e6a8e';
      const S2 = '#8a86ab';
      const F = '#f1dcc0';
      return (
        <>
          <polygon points={ERIZO_OUT} fill={S} strokeLinejoin="round" stroke={S} strokeWidth="2" />
          <polygon points={ERIZO_IN} fill={S2} />
          <circle cx="71" cy="28" r="6.5" fill="#eb5757" />
          <path d="M71 21.5q2-4 5-4" stroke="#4cc38a" strokeWidth="2" fill="none" strokeLinecap="round" />
          <ellipse cx="50" cy="66" rx="22" ry="20" fill={F} />
          <ellipse cx="40" cy="86.5" rx="6" ry="3" fill="#dcc3a3" />
          <ellipse cx="60" cy="86.5" rx="6" ry="3" fill="#dcc3a3" />
          <ellipse cx="50" cy="67" rx="3.2" ry="2.4" fill="#2a2a30" />
          <Face mood={mood} x={50} y={59} gap={15} s={0.9} mouthY={13} ms={0.8} think={[88, 40]} />
        </>
      );
    },
  },
  {
    id: 'ocho',
    name: 'Ocho',
    line: 'Ocho brazos para ocho columnas: controla el tablero entero. Y se ha quedado un peón.',
    draw: ({ mood }) => {
      const C = '#f2767a';
      const legs = [];
      for (let i = 0; i < 7; i++) {
        const x = 25 + i * 7.6;
        const end = i % 2 ? 5 : -5;
        legs.push(
          <g key={i} className="mz-tentacle" style={at(x, 54, { animationDelay: `${i * 0.18}s` })}>
            <path d={`M${x} 52C${x - 3} 64 ${x + 4} 72 ${x + end} 82`} stroke={C} strokeWidth="7" fill="none" strokeLinecap="round" />
          </g>,
        );
      }
      return (
        <>
          {legs}
          <path d="M75 52C83 57 88 66 86 75" stroke={C} strokeWidth="7" fill="none" strokeLinecap="round" />
          <TinyPawn x={86} y={73} />
          <path d="M20 58C18 32 32 12 50 12C68 12 82 32 80 58C80 64 20 64 20 58Z" fill={C} />
          <g fill="#ff9ea1">
            <circle cx="35" cy="25" r="3.4" />
            <circle cx="65" cy="21" r="2.6" />
            <circle cx="70" cy="33" r="2" />
          </g>
          <Face mood={mood} x={50} y={39} gap={16} s={1} mouthY={9} think={[88, 14]} />
        </>
      );
    },
  },
  {
    id: 'frac',
    name: 'Frac',
    line: 'Un pingüino: blanco y negro de serie, como el tablero. Siempre de etiqueta.',
    draw: ({ mood }) => {
      const K = '#2b2f3a';
      const O = '#f2994a';
      return (
        <>
          <g className="mz-flap" style={at(24, 46)}>
            <ellipse cx="19" cy="58" rx="6" ry="15" fill={K} transform="rotate(20 19 58)" />
          </g>
          <g className="mz-flap mz-flap-r" style={at(76, 46)}>
            <ellipse cx="81" cy="58" rx="6" ry="15" fill={K} transform="rotate(-20 81 58)" />
          </g>
          <ellipse cx="40" cy="88" rx="7" ry="3.2" fill={O} />
          <ellipse cx="60" cy="88" rx="7" ry="3.2" fill={O} />
          <path d="M50 12C70 12 80 30 80 54C80 76 68 88 50 88C32 88 20 76 20 54C20 30 30 12 50 12Z" fill={K} />
          <ellipse cx="37" cy="21" rx="3" ry="5" fill="#fff" opacity=".12" transform="rotate(30 37 21)" />
          <path d="M50 32C64 32 70 46 70 60C70 75 62 84 50 84C38 84 30 75 30 60C30 46 36 32 50 32Z" fill={WHITE} />
          <circle cx="42" cy="37" r="10" fill={WHITE} />
          <circle cx="58" cy="37" r="10" fill={WHITE} />
          <path d="M45 44h10l-5 6z" fill={O} stroke={O} strokeWidth="2" strokeLinejoin="round" />
          <path d="M50 60L41 55V65ZM50 60L59 55V65Z" fill="#eb5757" />
          <circle cx="50" cy="60" r="2.4" fill="#c94040" />
          <Face mood={mood} x={50} y={36} gap={16} s={0.9} mouth={false} />
        </>
      );
    },
  },
  {
    id: 'tablas',
    name: 'Tablas',
    line: 'Un panda, blanco y negro y siempre en tablas: no gana, no pierde, no se agobia.',
    draw: ({ mood }) => {
      const K = '#2a2a30';
      return (
        <>
          <circle cx="29" cy="21" r="9" fill={K} />
          <circle cx="71" cy="21" r="9" fill={K} />
          <ellipse cx="50" cy="77" rx="25" ry="14" fill={WHITE} />
          <ellipse cx="36" cy="88" rx="8" ry="4" fill={K} />
          <ellipse cx="64" cy="88" rx="8" ry="4" fill={K} />
          <ellipse cx="50" cy="42" rx="28" ry="25" fill={WHITE} />
          <ellipse cx="39" cy="43" rx="7.5" ry="9.5" fill={K} transform="rotate(25 39 43)" />
          <ellipse cx="61" cy="43" rx="7.5" ry="9.5" fill={K} transform="rotate(-25 61 43)" />
          <ellipse cx="50" cy="53" rx="3.4" ry="2.4" fill={K} />
          <rect x="41" y="68" width="18" height="14" rx="2.5" fill="#ededef" stroke={K} strokeWidth="1.2" />
          <text x="50" y="79" fontSize="11" fontWeight="700" textAnchor="middle" fill={K} fontFamily="var(--font-sans), sans-serif">½</text>
          <ellipse cx="34" cy="74" rx="6.5" ry="9" fill={K} transform="rotate(-35 34 74)" />
          <ellipse cx="66" cy="74" rx="6.5" ry="9" fill={K} transform="rotate(35 66 74)" />
          <Face
            mood={mood}
            x={50}
            y={43}
            gap={22}
            s={0.95}
            eyeInk="#fff"
            pupilInk={K}
            browInk="#8a8a94"
            mouthInk={K}
            mouthY={13}
            ms={0.85}
          />
        </>
      );
    },
  },
  {
    id: 'jaque',
    name: 'Jaque',
    line: 'Gato negro de ojos verdes. Te da jaque cuando menos lo esperas, y luego se lava.',
    draw: ({ mood }) => {
      const K = '#34343e';
      const pink = '#f2a7b8';
      return (
        <>
          <g className="mz-sway" style={at(66, 84)}>
            <path d="M64 84C82 86 90 72 84 60C82 56 78 56 78 60" stroke={K} strokeWidth="7" fill="none" strokeLinecap="round" />
          </g>
          <path d="M33 60C28 72 28 86 34 88H66C72 86 72 72 67 60Z" fill={K} />
          <ellipse cx="42" cy="88" rx="6" ry="3" fill="#44444f" />
          <ellipse cx="58" cy="88" rx="6" ry="3" fill="#44444f" />
          <path d="M22 42L23 13L40 26C46 24 54 24 60 26L77 13L78 42C82 58 68 68 50 68C32 68 18 58 22 42Z" fill={K} />
          <path d="M26 20L27 31L35 25.5Z" fill={pink} />
          <path d="M74 20L73 31L65 25.5Z" fill={pink} />
          <path d="M47 52h6l-3 3z" fill={pink} stroke={pink} strokeWidth="1" strokeLinejoin="round" />
          <path d="M34 54l-12-2M34 58l-12 2M66 54l12-2M66 58l12 2" stroke="#8a8a94" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M37 67h26" stroke="#eb5757" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="50" cy="70" r="2.8" fill={GOLD} />
          <Face
            mood={mood}
            x={50}
            y={42}
            gap={19}
            s={1}
            eyes="cat"
            sclera="#c8f06a"
            eyeInk="#1d1d24"
            arcInk="#c8f06a"
            lid={K}
            browInk="#8a8a94"
            mouthY={15}
            ms={0.8}
            mouthInk="#c8c8d0"
          />
        </>
      );
    },
  },
  {
    id: 'celada',
    name: 'Celada',
    line: 'Zorro de trampas: te ofrece un peón gratis. No es gratis.',
    draw: ({ mood }) => {
      const O = '#f2994a';
      const W = '#fff3e6';
      return (
        <>
          <g className="mz-sway" style={at(62, 80)}>
            <path d="M62 80C80 84 92 72 88 56C86 50 80 48 78 54C80 64 74 72 62 72Z" fill={O} />
            <path d="M88 56C86 50 80 48 78 54C79 58 80 60 82 61C85 61 88 59 88 56Z" fill={W} />
          </g>
          <ellipse cx="50" cy="79" rx="17" ry="11" fill={O} />
          <path d="M50 70C56 70 60 76 58 88H42C40 76 44 70 50 70Z" fill={W} />
          <ellipse cx="42" cy="88.5" rx="5" ry="2.6" fill="#d97a2c" />
          <ellipse cx="58" cy="88.5" rx="5" ry="2.6" fill="#d97a2c" />
          <TinyPawn x={70} y={88} />
          <path d="M50 74L24 48L20 14L38 27C45 25 55 25 62 27L80 14L76 48Z" fill={O} stroke={O} strokeWidth="2" strokeLinejoin="round" />
          <path d="M24 20L26 34L34 28Z" fill="#2a2a30" opacity=".6" />
          <path d="M76 20L74 34L66 28Z" fill="#2a2a30" opacity=".6" />
          <path d="M50 74L26 49C34 51 44 55 50 58C56 55 66 51 74 49Z" fill={W} />
          <ellipse cx="50" cy="61.5" rx="3.2" ry="2.3" fill="#2a2a30" />
          <Face mood={mood} x={50} y={42} gap={17} s={0.95} eyes="sleepy" mouthY={24} ms={0.75} />
        </>
      );
    },
  },
  {
    id: 'muralla',
    name: 'Muralla',
    line: 'Tortuga con el caparazón de tablero. Defensa de hierro: se mete dentro y no hay mate.',
    draw: ({ mood, uid }) => {
      const skin = '#a9d97a';
      const skinD = '#86b85a';
      const rim = '#557d49';
      const dome = 'M10 72C10 46 24 30 41 30C58 30 72 46 72 72Z';
      const sq = [];
      for (let c = 0; c < 7; c++) {
        for (let r = 0; r < 5; r++) {
          sq.push(<rect key={`${c}${r}`} x={10 + c * 9} y={30 + r * 9} width="9" height="9" fill={(c + r) % 2 ? '#6c9a5e' : '#e9d9a8'} />);
        }
      }
      return (
        <>
          <defs>
            <clipPath id={`${uid}-shell`}><path d={dome} /></clipPath>
          </defs>
          <rect x="18" y="68" width="11" height="19" rx="5" fill={skinD} />
          <rect x="52" y="68" width="11" height="19" rx="5" fill={skinD} />
          <path d="M12 70L4 75L14 77Z" fill={skin} />
          <path d="M64 66C67 58 71 53 76 51" stroke={skin} strokeWidth="12" strokeLinecap="round" />
          <circle cx="80" cy="46" r="15" fill={skin} />
          <g clipPath={`url(#${uid}-shell)`}>{sq}</g>
          <path d={dome} fill="none" stroke={rim} strokeWidth="2.5" />
          <rect x="6" y="68" width="70" height="8" rx="4" fill={rim} />
          <Face mood={mood} x={81} y={44} gap={11} s={0.72} mouthY={7} side={0.8} think={[93, 18]} />
        </>
      );
    },
  },
  {
    id: 'bicolor',
    name: 'Bicolor',
    line: 'Un camaleón mitad blancas, mitad negras. Nunca sabe con cuáles le toca jugar.',
    draw: ({ mood }) => {
      const L = '#e9e2d0';
      const K = '#4a4e5c';
      return (
        <>
          <path d="M72 76C86 80 94 70 88 61C84 56 77 60 81 65" stroke={K} strokeWidth="6" fill="none" strokeLinecap="round" />
          <ellipse cx="38" cy="86.5" rx="7" ry="3.2" fill={L} />
          <ellipse cx="62" cy="86.5" rx="7" ry="3.2" fill={K} />
          <path d="M38 33C40 17 50 15 50 15V33Z" fill={L} />
          <path d="M50 15C50 15 60 17 62 33H50Z" fill={K} />
          <circle cx="50" cy="56" r="27" fill={K} />
          <path d="M50 29A27 27 0 0 0 50 83Z" fill={L} />
          <circle cx="26" cy="42" r="11" fill={L} />
          <circle cx="74" cy="42" r="11" fill={K} />
          <Face
            mood={mood}
            x={50}
            y={42}
            gap={48}
            s={1.05}
            eyes="big"
            arcInk="#ff7eb6"
            browInk="#9a9aa6"
            mouthInk="#ff7eb6"
            mouthY={18}
            mw={2}
            ms={0.9}
            think={[88, 14]}
          />
        </>
      );
    },
  },
  {
    id: 'zumba',
    name: 'Zumba',
    line: 'La abeja reina: como la dama, va adonde le da la gana. Y zumba.',
    anim: 'float',
    draw: ({ mood, uid }) => {
      const Y = GOLD;
      const K = '#2a2a30';
      return (
        <>
          <defs>
            <clipPath id={`${uid}-bee`}><ellipse cx="50" cy="56" rx="26" ry="25" /></clipPath>
          </defs>
          <g className="mz-buzz" style={at(42, 36)}>
            <ellipse cx="33" cy="27" rx="10" ry="15" fill="#e6f0ff" opacity=".8" transform="rotate(-30 33 27)" />
          </g>
          <g className="mz-buzz" style={at(58, 36)}>
            <ellipse cx="67" cy="27" rx="10" ry="15" fill="#e6f0ff" opacity=".8" transform="rotate(30 67 27)" />
          </g>
          <path d="M43 31C41 23 38 19 34 17M57 31C59 23 62 19 66 17" stroke={K} strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="34" cy="17" r="2.6" fill={K} />
          <circle cx="66" cy="17" r="2.6" fill={K} />
          <path d="M46 79L50 88L54 79Z" fill={K} />
          <ellipse cx="50" cy="56" rx="26" ry="25" fill={Y} />
          <g clipPath={`url(#${uid}-bee)`} fill={K}>
            <rect x="20" y="65" width="60" height="6" />
            <rect x="20" y="76" width="60" height="6" />
          </g>
          <path d="M40 35L41 25L45.5 29.5L50 22L54.5 29.5L59 25L60 35Z" fill="#f2994a" />
          <Face mood={mood} x={50} y={49} gap={17} s={0.95} mouthY={8} />
        </>
      );
    },
  },
  {
    id: 'beee',
    name: 'Beee',
    line: 'La oveja del Mate del Pastor: si te descuidas, te lo hace en cuatro jugadas.',
    draw: ({ mood }) => {
      const W = '#f4f2ee';
      const S = '#d6d1c7';
      const F = '#4a4458';
      const wool = [
        [50, 56, 22], [32, 47, 12], [68, 47, 12], [30, 63, 12], [70, 63, 12],
        [40, 35, 11], [60, 35, 11], [50, 31, 11], [40, 73, 11], [60, 73, 11],
      ];
      return (
        <>
          <rect x="36" y="76" width="7" height="14" rx="3" fill={F} />
          <rect x="57" y="76" width="7" height="14" rx="3" fill={F} />
          <g fill={S}>{wool.map(([x, y, r]) => <circle key={`s${x}${y}`} cx={x} cy={y + 2} r={r} />)}</g>
          <g fill={W}>{wool.map(([x, y, r]) => <circle key={`w${x}${y}`} cx={x} cy={y} r={r} />)}</g>
          <ellipse cx="33" cy="48" rx="7" ry="3.6" fill={F} transform="rotate(20 33 48)" />
          <ellipse cx="67" cy="48" rx="7" ry="3.6" fill={F} transform="rotate(-20 67 48)" />
          <ellipse cx="50" cy="53" rx="14" ry="17" fill={F} />
          <circle cx="44" cy="36" r="6" fill={W} />
          <circle cx="50" cy="33" r="6.5" fill={W} />
          <circle cx="56" cy="36" r="6" fill={W} />
          <Face
            mood={mood}
            x={50}
            y={50}
            gap={13}
            s={0.75}
            eyes="big"
            arcInk={W}
            lid={F}
            browInk={W}
            mouthInk={W}
            mouthY={10}
            ms={0.8}
          />
        </>
      );
    },
  },
  {
    id: 'ahogado',
    name: 'Ahogado',
    line: 'Un pez en su pecera: no puede moverse y no está en jaque. Eso es ahogado, y son tablas.',
    draw: ({ mood, uid }) => {
      return (
        <>
          <defs>
            <clipPath id={`${uid}-bowl`}><circle cx="50" cy="55" r="33" /></clipPath>
          </defs>
          <circle cx="50" cy="55" r="33" fill="rgba(120,190,255,.08)" />
          <g clipPath={`url(#${uid}-bowl)`}>
            <rect x="10" y="36" width="80" height="60" fill="rgba(91,155,213,.26)" />
            <rect x="10" y="78" width="80" height="20" fill="#e9d9a8" opacity=".55" />
            <path d="M28 80q4-10 3-18M30 80q-5-8-2-14" stroke="#4cc38a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </g>
          <circle cx="50" cy="55" r="33" fill="none" stroke="rgba(200,230,255,.55)" strokeWidth="2.5" />
          <ellipse cx="50" cy="23" rx="15" ry="3.4" fill="none" stroke="rgba(200,230,255,.55)" strokeWidth="2.5" />
          <path d="M28 44C30 36 36 31 42 29" stroke="#fff" strokeWidth="2.5" fill="none" opacity=".35" strokeLinecap="round" />
          <path d="M64 58L77 48L75 58L77 68Z" fill="#d97a2c" />
          <path d="M44 47C48 41 55 41 57 47Z" fill="#d97a2c" />
          <ellipse cx="48" cy="58" rx="17" ry="12" fill="#f2994a" />
          <g fill="#cfe8ff" opacity=".8">
            <circle className="mz-rise" cx="36" cy="48" r="2" />
            <circle className="mz-rise" style={{ animationDelay: '1.1s' }} cx="40" cy="44" r="1.4" />
          </g>
          <Face mood={mood} x={44} y={55} gap={11} s={0.7} mouthY={6} ms={0.7} side={-0.8} think={[86, 16]} />
        </>
      );
    },
  },
  {
    id: 'stocki',
    name: 'Stocki',
    line: 'Stockfish en persona: un pez robot que ya lo ha calculado todo. Lleva su evaluación puesta.',
    draw: ({ mood }) => {
      const M = '#a7b0c2';
      const D = '#7f8aa0';
      const V = '#1d2230';
      const C = '#5ee6d0';
      const evalText = { idle: '+0.3', happy: '+9.9', think: '···', sad: '−3.2', wow: '#2' }[mood] || '+0.3';
      return (
        <>
          <path d="M76 50L95 34V66Z" fill={D} />
          <path d="M84 44v12M89 40v20" stroke={M} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M38 26L45 16H57L62 26Z" fill={D} />
          <path d="M50 17V9" stroke={D} strokeWidth="2.4" strokeLinecap="round" />
          <circle className="mz-led" cx="50" cy="7" r="3.4" fill="#eb5757" />
          <path d="M40 73L46 81H56L60 73Z" fill={D} />
          <rect x="14" y="24" width="66" height="50" rx="20" fill={M} />
          <rect x="22" y="33" width="44" height="24" rx="10" fill={V} />
          <rect x="33" y="61" width="26" height="9" rx="3" fill={V} />
          <text x="46" y="68" fontSize="7" fontWeight="600" textAnchor="middle" fill={C} fontFamily="var(--font-mono), monospace">{evalText}</text>
          <path d="M70 38v14M74 40v10" stroke={D} strokeWidth="2" strokeLinecap="round" />
          <circle cx="19.5" cy="33" r="1.4" fill={D} />
          <circle cx="19.5" cy="65" r="1.4" fill={D} />
          <Face mood={mood} x={44} y={45} gap={16} s={1} eyes="pixel" eyeInk={C} browInk={C} mouth={false} cheeks={false} tear={false} />
        </>
      );
    },
  },
  {
    id: 'calma',
    name: 'Calma',
    line: 'Un caracol que piensa tanto cada jugada que siempre pierde por tiempo.',
    draw: ({ mood }) => {
      const sh = '#f0a868';
      const shD = '#d4864a';
      const B = '#cfe7a1';
      return (
        <>
          <path d="M24 56L20 36M32 55L36 35" stroke={B} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 86C10 74 14 62 22 56C30 52 38 58 38 68V78H84C90 78 92 86 86 86Z" fill={B} />
          <circle cx="60" cy="56" r="24" fill={sh} />
          <g className="mz-spin-slow" style={at(60, 56)}>
            <path d="M60 56a4 4 0 0 1 4 4a8 8 0 0 1-8 8a12 12 0 0 1-12-12a16 16 0 0 1 16-16a20 20 0 0 1 20 20" stroke={shD} strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
          <Face mood={mood} x={28} y={34} gap={16} s={0.7} eyes="big" keepSclera mouthY={29} ms={0.75} cheeks={false} think={[48, 12]} />
        </>
      );
    },
  },
  {
    id: 'croac',
    name: 'Croac',
    line: 'Una rana que salta en L, como el caballo. Nunca ha explicado por qué.',
    anim: 'hop',
    draw: ({ mood }) => {
      const F = '#4cb7e6';
      const D = '#2f93c4';
      return (
        <>
          <ellipse cx="22" cy="80" rx="11" ry="7" fill={D} />
          <ellipse cx="78" cy="80" rx="11" ry="7" fill={D} />
          <path d="M16 64C16 46 30 38 50 38C70 38 84 46 84 64C84 80 70 88 50 88C30 88 16 80 16 64Z" fill={F} />
          <circle cx="33" cy="38" r="12" fill={F} />
          <circle cx="67" cy="38" r="12" fill={F} />
          <ellipse cx="50" cy="75" rx="20" ry="11" fill="#c9ecfb" />
          <g fill={D}>
            <circle cx="24" cy="58" r="3" />
            <circle cx="78" cy="56" r="2.4" />
            <circle cx="73" cy="66" r="1.8" />
          </g>
          <ellipse cx="36" cy="87" rx="7" ry="3" fill={D} />
          <ellipse cx="64" cy="87" rx="7" ry="3" fill={D} />
          <Face mood={mood} x={50} y={37} gap={34} s={1.05} eyes="big" lid={F} mouthY={20} mw={2.2} ms={0.9} think={[90, 18]} />
        </>
      );
    },
  },
  {
    id: 'apurado',
    name: 'Apurado',
    line: 'Un perezoso colgado del reloj: gasta 40 minutos en la jugada 3 y luego va con prisas.',
    draw: ({ mood }) => {
      const fur = '#a8a9b4';
      return (
        <>
          <rect x="4" y="16" width="92" height="7" rx="3.5" fill="#6f7f4a" />
          <ellipse cx="18" cy="14" rx="5.5" ry="2.6" fill="#7fb85a" transform="rotate(-30 18 14)" />
          <ellipse cx="84" cy="26" rx="5.5" ry="2.6" fill="#7fb85a" transform="rotate(30 84 26)" />
          <g className="mz-swing" style={at(50, 19)}>
            <path d="M36 56C30 44 30 30 34 20M64 56C70 44 70 30 66 20" stroke={fur} strokeWidth="9" strokeLinecap="round" fill="none" />
            <path d="M31 17q3 3 1 7M36 16q3 3 1 7M69 17q-3 3-1 7M64 16q-3 3-1 7" stroke="#3a3b44" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <ellipse cx="50" cy="68" rx="21" ry="19" fill={fur} />
            <ellipse cx="40" cy="85" rx="6" ry="4" fill={fur} />
            <ellipse cx="60" cy="85" rx="6" ry="4" fill={fur} />
            <circle cx="50" cy="47" r="18" fill={fur} />
            <ellipse cx="50" cy="50" rx="14" ry="11" fill="#eceae6" />
            <ellipse cx="43" cy="48" rx="5.5" ry="3.6" fill="#7a7c89" transform="rotate(20 43 48)" />
            <ellipse cx="57" cy="48" rx="5.5" ry="3.6" fill="#7a7c89" transform="rotate(-20 57 48)" />
            <ellipse cx="50" cy="53" rx="2.6" ry="1.8" fill="#3a3b44" />
            <path className="mz-sweat" d="M70 36q3 4 0 6q-3-2 0-6z" fill="#7cc4ff" />
            <Face mood={mood} x={50} y={48} gap={14} s={0.7} eyes="sleepy" mouthY={9} ms={0.7} think={[82, 40]} />
          </g>
        </>
      );
    },
  },
  {
    id: 'urraca',
    name: 'Urraca',
    line: 'Le encantan las piezas colgadas: se las lleva todas al nido. Hoy, un peón de oro.',
    draw: ({ mood }) => {
      const K = '#2d3240';
      const B = '#3b5ea8';
      return (
        <>
          <path d="M30 66L8 84L16 88L36 72Z" fill={B} />
          <path d="M44 79v9M54 79v9M41 88h6M51 88h6" stroke="#8a8f9c" strokeWidth="2" strokeLinecap="round" />
          <circle cx="48" cy="54" r="27" fill={K} />
          <ellipse cx="52" cy="65" rx="16" ry="15" fill="#f2f2f4" />
          <path d="M24 52C28 66 40 74 50 72C44 64 40 56 38 48Z" fill={B} />
          <path d="M30 57C34 62 40 66 46 68" stroke="#f2f2f4" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M71 44L88 50L71 55Z" fill="#454a59" stroke="#454a59" strokeWidth="1.5" strokeLinejoin="round" />
          <g className="mz-sway" style={at(85, 51)}>
            <path d="M85 51v5" stroke={GOLD} strokeWidth="1.2" />
            <TinyPawn x={85} y={68} fill={GOLD} k={0.85} />
          </g>
          <Face mood={mood} x={56} y={42} gap={13} s={0.8} eyes="big" arcInk="#f2f2f4" lid={K} browInk="#c8c8d0" mouth={false} side={1} think={[84, 16]} />
        </>
      );
    },
  },
  {
    id: 'calculo',
    name: 'Cálculo',
    line: 'Un hámster calculando variantes sin parar. Muy rápido, y siempre en círculos.',
    draw: ({ mood }) => {
      const H = '#f0b27a';
      const HD = '#d4925a';
      const cream = '#fde6cf';
      const spokes = [];
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        spokes.push(
          <path key={i} d={`M50 50L${(50 + 35 * Math.cos(a)).toFixed(1)} ${(50 + 35 * Math.sin(a)).toFixed(1)}`} stroke="#6c707a" strokeWidth="1.4" />,
        );
      }
      return (
        <>
          <path d="M50 50L30 90M50 50L70 90" stroke="#5a5d66" strokeWidth="3" strokeLinecap="round" />
          <g className="mz-spin" style={at(50, 50)}>
            {spokes}
            <circle cx="50" cy="50" r="36" fill="none" stroke="#8b8f98" strokeWidth="3.5" strokeDasharray="5 2.5" />
          </g>
          <circle cx="50" cy="50" r="3" fill="#5a5d66" />
          <circle cx="39" cy="56" r="4.5" fill={HD} />
          <circle cx="61" cy="56" r="4.5" fill={HD} />
          <ellipse cx="50" cy="69" rx="18" ry="15" fill={H} />
          <ellipse cx="38" cy="72" rx="6" ry="5" fill={cream} />
          <ellipse cx="62" cy="72" rx="6" ry="5" fill={cream} />
          <ellipse cx="50" cy="78" rx="8" ry="5" fill={cream} />
          <ellipse className="mz-run" cx="43" cy="84" rx="3.4" ry="2" fill={HD} />
          <ellipse className="mz-run mz-run-b" cx="57" cy="84" rx="3.4" ry="2" fill={HD} />
          <Face mood={mood} x={50} y={65} gap={12} s={0.75} mouthY={7} ms={0.7} cheeks={false} think={[84, 12]} />
        </>
      );
    },
  },
];

export { INK };
