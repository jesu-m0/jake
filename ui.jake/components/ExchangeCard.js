'use client';

import { useState } from 'react';
import { Chess } from 'chess.js';
import { Icon } from './Icon';
import { Prose, San } from './San';
import { spotProps } from '@/lib/spot';
import { exchangeOn, controlMap } from '@/lib/control';
import { pawnPushesTo } from '@/lib/aids';
import { VALUE } from '@/lib/see';
import { SIDE, materialPhrase } from '@/lib/coach';
import { t, tmap, tp } from '@/lib/i18n';

// The exchange on the square you tap (threat / control-map mode): who bears on
// it, the captures in order, what starting them nets, and the rule of thumb
// that explains it. Plus the counting rules, folded. All from lib/control.js.

const NAMES = tmap({
  wp: 'Peón blanco', wn: 'Caballo blanco', wb: 'Alfil blanco', wr: 'Torre blanca', wq: 'Dama blanca', wk: 'Rey blanco',
  bp: 'Peón negro', bn: 'Caballo negro', bb: 'Alfil negro', br: 'Torre negra', bq: 'Dama negra', bk: 'Rey negro',
});
const pieceName = (p) => NAMES[p.color + p.type];

// The rule of thumb behind the verdict — the first one that applies.
function ruleOf(x) {
  const first = x.steps[0];
  if (!first) return null;
  const target = VALUE[x.piece.type];
  const taker = VALUE[first.piece];
  if (x.count.defend === 0) return t('No tiene defensa: se pierde gratis.');
  if (x.net > 0 && x.played === 1) return t('Está defendida, pero recomer le saldría peor al que defiende.');
  if (x.net > 0 && taker < target) return t('Se come con algo que vale menos que lo que se lleva: gana aunque esté defendida.');
  if (x.net < 0 && taker > target) return t('Se entra con algo que vale más que lo que se lleva, y está defendida.');
  if (x.net > 0 && x.count.attack > x.count.defend) return t('Hay más atacantes que defensores.');
  if (x.net <= 0 && x.count.attack <= x.count.defend) return t('Con el mismo número de piezas, el que defiende come el último.');
  return null;
}

function verdictOf(x, userColor) {
  const you = userColor === x.side;
  const owner = userColor && userColor === x.piece.color;
  const who = you ? t('ti') : SIDE[x.side];
  if (!x.steps.length) {
    return x.count.attack ? t('Solo la ataca el rey, y no puede comerla: está defendida.') : t('Nadie la ataca.');
  }
  const phrase = materialPhrase({ gained: x.gained, lost: x.lost });
  if (x.net === 0 || !phrase) return t('Para {who}, comer es un **cambio igualado**: nadie gana nada.', { who });
  if (x.net < 0) return t('Para {who}, comer **{phrase}**: no conviene.', { who, phrase });
  const turn = x.toMove
    ? you ? t('Te toca: puedes hacerlo ya.') : t('Les toca: pueden hacerlo ya.')
    : owner ? t('Te toca a ti: apártala o defiéndela.') : t('Antes le toca al que defiende: aún puede salvarla.');
  return `${t('Para {who}, comer **{phrase}**.', { who, phrase })} ${turn}`;
}

export function ExchangeCard({ fen, square, userColor = null }) {
  const [rules, setRules] = useState(false);
  const x = square ? exchangeOn(fen, square) : null;

  let body;
  if (!square) {
    body = <p className="muted" style={{ fontSize: 13 }}>{t('Toca una pieza del tablero para calcular el cambio.')}</p>;
  } else if (!x) {
    let piece = null;
    try {
      piece = new Chess(fen).get(square) || null;
    } catch { /* bad fen: treat as empty */ }
    const n = controlMap(fen)[square] || { w: 0, b: 0 };
    // The pawn that can walk here (the dotted line): it gets there, but a pawn
    // takes diagonally, so it doesn't count — the usual beginner surprise.
    const pushes = piece ? [] : pawnPushesTo(fen, square);
    body = (
      <p className="secondary" style={{ fontSize: 13, lineHeight: 1.5 }}>
        {piece ? t('El rey no se cambia: si lo atacan, es jaque.') : !n.w && !n.b ? t('Casilla vacía: nadie la controla todavía.') : t('Casilla vacía. La controlan {w} y {b}.', { w: tp(n.w, '{n} pieza blanca', '{n} piezas blancas'), b: tp(n.b, '{n} negra', '{n} negras') })}
        {pushes.map((p) => (
          <span key={p.from} style={{ display: 'block', marginTop: 4 }}>
            {p.color === 'w' ? t('El peón blanco de') : t('El peón negro de')} <span className="spot-ref" {...spotProps(p.from)}>{p.from}</span> {t('puede ir, pero no la defiende: los peones avanzan recto y comen en diagonal.')}
          </span>
        ))}
      </p>
    );
  } else {
    const rule = ruleOf(x);
    const faded = x.steps.length > x.played;
    body = (
      <>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          <b style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{pieceName(x.piece)}</b>
          {' · '}{tp(x.count.attack, '{n} ataca', '{n} atacan')}{' · '}{tp(x.count.defend, '{n} defiende', '{n} defienden')}
        </div>
        {x.steps.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 10px', fontSize: 14 }}>
            {x.steps.map((s, i) => (
              <San
                key={i}
                san={s.san}
                style={{ opacity: i < x.played ? 1 : 0.35 }}
              />
            ))}
            {faded && <span className="muted" style={{ fontSize: 11.5 }}>{t('en gris: seguir ya no conviene')}</span>}
          </div>
        )}
        <p style={{ fontSize: 13.5, lineHeight: 1.5 }}><Prose text={verdictOf(x, userColor)} /></p>
        {rule && <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.45 }}>{rule}</p>}
      </>
    );
  }

  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px 0' }}>
        <span className="caption">{square ? t('Cambio en {sq}', { sq: square }) : t('Cambios')}</span>
        <button
          className="btn btn-sm btn-ghost"
          style={{ marginLeft: 'auto', height: 24, padding: '0 6px', fontSize: 12 }}
          onClick={() => setRules((r) => !r)}
          aria-expanded={rules}
        >
          {t('Cómo se cuenta')}
          <Icon name="chevron-down" size={14} style={{ transform: rules ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease' }} />
        </button>
      </div>
      <div style={{ padding: '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {body}
        {rules && <CountingRules />}
      </div>
    </div>
  );
}

const RULES = tmap([
  ['Primero el valor.', 'Si comes con algo que vale menos que lo que te llevas, ganas aunque esté defendida (un peón que come un caballo).'],
  ['Luego cuenta.', 'Con piezas parecidas, más atacantes que defensores gana la pieza. Con el mismo número, no: el que defiende come el último, así que empezar no gana nada, y si entras con la pieza cara, pierdes.'],
  ['De la más barata a la más cara.', 'Peón, caballo o alfil, torre, dama. El rey, el último y solo si nadie puede recomer.'],
  ['Nadie está obligado a seguir.', 'Cada uno para en cuanto el siguiente cambio le haga perder.'],
]);

export function CountingRules() {
  return (
    <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12.5, lineHeight: 1.5 }}>
      <div className="mono muted" style={{ fontSize: 11.5 }}>{t('peón 1 · caballo 3 · alfil 3 · torre 5 · dama 9')}</div>
      {RULES.map(([head, text], i) => (
        <div key={i} style={{ display: 'flex', gap: 8 }}>
          <span className="mono muted" style={{ flex: 'none' }}>{i + 1}</span>
          <span className="secondary"><b style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{head}</b> {text}</span>
        </div>
      ))}
      <div className="muted" style={{ fontSize: 11.5 }}>
        {t('Los números del tablero ya cuentan las baterías (dos torres en fila, dama tras alfil) y descuentan las piezas clavadas a su rey, que no pueden comer.')}
      </div>
    </div>
  );
}
