'use client';

import { useState } from 'react';
import { t } from '@/lib/i18n';
import { BLUE, LEVELS, RED, YELLOW, faded, levelOf, setAid, setAids, setAidsUi, useAidsUi } from '@/lib/aids';

// The panel the # button opens under the board: what the board shows. One
// choice for every screen (lib/aids.js).
//   danger   — offer «En peligro» (not in Jugar: the coach has its own alerts)
//   showEval — offer the eval bar (every screen with one)
//   routine  — offer «Antes de mover» (Jugar with the coach)
//
// 2026-11-24: «más intuitivo». It was rows of chips with names that
// didn't say what they draw, a legend of a dozen keys at the bottom and the
// «Prueba ·» pickers on top of that. Now it reads like a settings list,
// grouped by WHEN the aid shows (always · when you tap a square · before you
// move): each row is a small drawing of what it adds, a plain name and its
// switch; the key of what it draws appears under the row only while it's on
// (so the legend is never longer than what's on the board). The «Prueba ·»
// pickers fold into «Variantes a prueba» at the end until one is picked.
//
// PREVIEW: two ways to drive the same switches — «Interruptores» (the list)
// and «Niveles» (a five-step ladder on top, the list under «A tu medida»).

const swatch = (background, extra) => (
  <span aria-hidden style={{ width: 11, height: 11, borderRadius: 3, background, ...extra }} />
);
const ring = (color) => swatch('transparent', { boxShadow: `inset 0 0 0 2.5px ${color}` });
const stroke = (color, h) => (
  <span aria-hidden style={{ width: 16, height: h, borderRadius: h, background: color, boxShadow: '0 0 0 0.5px rgba(0, 0, 0, 0.4)' }} />
);
const dashed = (color) => (
  <span aria-hidden style={{ width: 16, height: 2, background: `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 7px)` }} />
);
const dotted = (color) => (
  <span aria-hidden style={{ width: 16, height: 3, background: `radial-gradient(circle, ${color} 1.3px, transparent 1.6px) 0 50% / 5.5px 3px repeat-x` }} />
);
// Nested frames, red outside and blue inside: the «Bordes» key.
const RING_SWATCH = (
  <span
    aria-hidden
    style={{
      width: 13, height: 13, borderRadius: 2, boxSizing: 'border-box',
      border: '2.5px solid rgb(235, 87, 87)',
      boxShadow: 'inset 0 0 0 1px rgba(0, 0, 0, 0.45), inset 0 0 0 3.5px rgb(91, 155, 213)',
    }}
  />
);
// The tapped piece's own marks (lib/aids.js, own): solid ring = could take it,
// dashed = guards it.
const reachRing = (style) => (
  <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', boxSizing: 'border-box', border: `2.5px ${style} ${YELLOW}` }} />
);
const reachDot = <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', background: YELLOW, boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35)' }} />;
// A tiny piece on a disc, as the «Bordes» icons draw it.
const mini = (code, side) => (
  <span className={`sq-threat inline ${side}`} aria-hidden><img src={`/pieces/merida/${code}.svg`} alt="" /></span>
);
// «¿Y si…?»: the three move colours.
const vdot = (c) => <span aria-hidden style={{ width: 7, height: 7, borderRadius: '50%', background: c, boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35)' }} />;
const WHATIF_SWATCH = <span style={{ display: 'inline-flex', gap: 2 }}>{vdot('rgb(127, 184, 90)')}{vdot('rgb(242, 153, 74)')}{vdot('rgb(235, 87, 87)')}</span>;
const MINI_BAR = (
  <span aria-hidden style={{ width: 5, height: 13, borderRadius: 2, background: 'linear-gradient(#2b2b30 45%, #ececea 45%)', boxShadow: '0 0 0 1px var(--border-strong)' }} />
);

// An on/off switch in a row (the same switch as «Entrenador» in Jugar).
function Switch({ on, onClick, label }) {
  return (
    <button type="button" className="aid-switch" role="switch" aria-checked={on} aria-label={label} onClick={onClick}>
      <span className="switch" aria-hidden />
    </button>
  );
}

// Two or three ways to draw one thing, plus «No».
function Choice({ value, options, onPick, label }) {
  return (
    <div className="aid-choice" role="radiogroup" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'active' : ''} onClick={() => onPick(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

// One aid: its drawing, its name, its control; its key underneath while it's on.
function Row({ art, name, on, control, children }) {
  return (
    <div className={`aid-row${on ? ' on' : ''}`}>
      <span className="aid-art" aria-hidden>{art}</span>
      <span className="aid-name">{name}</span>
      <span className="aid-ctl">{control}</span>
      {on && children && <div className="aid-key">{children}</div>}
    </div>
  );
}

function Switches({ aids, danger, showEval, routine, you, bottomName, topName }) {
  const tintMode = !aids.tint ? 'off' : aids.tintStyle === 'border' ? 'border' : 'fill';
  const mine = you ? t('las tuyas') : bottomName;
  const theirs = you ? t('las del rival') : topName;
  const v = { mine, theirs };
  return (
    <>
      <div className="aid-group">{t('Siempre en el tablero')}</div>
      <Row
        art={<span style={{ display: 'inline-flex', gap: 2 }}>{swatch('rgba(91, 155, 213, 0.85)')}{swatch('rgba(163, 121, 150, 0.9)')}{swatch('rgba(235, 87, 87, 0.85)')}</span>}
        name={t('Quién manda en cada casilla')}
        on={tintMode !== 'off'}
        control={(
          <Choice
            label={t('Quién manda en cada casilla')}
            value={tintMode}
            onPick={(v) => setAids(v === 'off' ? { tint: false } : { tint: true, tintStyle: v })}
            options={[['off', t('No')], ['fill', t('Colores')], ['border', t('Marcos')]]}
          />
        )}
      >
        {tintMode === 'border' ? (
          aids.ringUi === 'rows' ? (
            <span>{mini('wN', 'mine')}{mini('bB', 'theirs')}{t('las piezas que llegan: abajo {mine}, arriba {theirs}; la de la esquina come primero', v)}</span>
          ) : (
            <>
              <span>{RING_SWATCH}{aids.ringUi === 'tap' ? t('un marco por pieza que llega: azul {mine}, rojo {theirs}, en la casilla que tocas', v) : t('un marco por pieza que llega: azul {mine}, rojo {theirs}', v)}</span>
              <span>{mini('bN', 'theirs')}{aids.ringUi === 'frames' ? t('la que comería primero') : t('en cada marco, su pieza')}</span>
            </>
          )
        ) : aids.fillUi === 'soft' ? (
          <>
            <span>{swatch('rgba(91, 155, 213, 0.65)')}{t('mandan {who}', { who: mine })}</span>
            <span>{swatch('rgba(235, 87, 87, 0.65)')}{t('mandan {who}', { who: theirs })}</span>
            <span>{swatch('rgba(163, 121, 150, 0.75)')}{t('en disputa')}</span>
          </>
        ) : (
          <>
            <span>{swatch('rgb(37, 115, 230)')}{aids.fillUi === 'pieces' ? t('{who} y sus casillas', { who: mine }) : t('mandan {who}', { who: mine })}</span>
            <span>{swatch('rgb(228, 52, 52)')}{aids.fillUi === 'pieces' ? t('{who} y las suyas', { who: theirs }) : t('mandan {who}', { who: theirs })}</span>
            <span>{swatch('rgb(132, 83, 141)')}{t('en disputa')}</span>
          </>
        )}
      </Row>
      <Row
        art={<span className="sq-count inline"><i className="w">2</i><i className="b">1</i></span>}
        name={t('Cuántas piezas llegan')}
        on={aids.counts}
        control={<Switch label={t('Cuántas piezas llegan')} on={aids.counts} onClick={() => setAid('counts', !aids.counts)} />}
      >
        <span><span className="sq-count inline"><i className="w">2</i><i className="b">1</i></span>{t('en cada casilla: cuántas de {mine} y cuántas de {theirs} pueden ir', v)}</span>
      </Row>
      {danger && (
        <Row
          art={ring(RED)}
          name={t('Piezas en peligro')}
          on={aids.danger}
          control={<Switch label={t('Piezas en peligro')} on={aids.danger} onClick={() => setAid('danger', !aids.danger)} />}
        >
          <span>{ring(RED)}{t('un aro rojo en lo que se puede perder')}</span>
        </Row>
      )}
      <Row
        art={<span className="mono" style={{ fontSize: 10.5, fontWeight: 650 }}>e4</span>}
        name={t('Nombre de cada casilla')}
        on={aids.coords === 'all'}
        control={<Switch label={t('Nombre de cada casilla')} on={aids.coords === 'all'} onClick={() => setAid('coords', aids.coords === 'all' ? 'edges' : 'all')} />}
      />
      {showEval && (
        <Row
          art={MINI_BAR}
          name={t('Barra de quién va ganando')}
          on={aids.eval}
          control={<Switch label={t('Barra de quién va ganando')} on={aids.eval} onClick={() => setAid('eval', !aids.eval)} />}
        />
      )}

      <div className="aid-group">{t('Al tocar una casilla')}</div>
      <Row
        art={<span style={{ display: 'inline-flex', flexDirection: 'column', gap: 3 }}>{stroke(RED, 3)}{stroke(BLUE, 3)}</span>}
        name={t('Quién llega')}
        on={aids.lines !== 'off'}
        control={(
          <Choice
            label={t('Quién llega')}
            value={aids.lines}
            onPick={(v) => setAid('lines', v)}
            options={[['off', t('No')], ['direct', t('Sí')], ['next', t('Y después')]]}
          />
        )}
      >
        <span>{stroke(RED, 3)}{t('ataca')}</span>
        <span>{stroke(BLUE, 3)}{t('defiende')}</span>
        <span title={t('Está detrás de otra pieza en la misma línea (rayos X): entra cuando la de delante se va')}>{dashed(BLUE)}{t('en segunda fila')}</span>
        <span title={t('Un peón que puede avanzar ahí: llega, pero no la defiende (come en diagonal)')}>{dotted(BLUE)}{t('puede ir, no defiende')}</span>
        {aids.lines === 'next' && (
          <span>
            <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>{stroke(faded(RED), 1.5)}{stroke(faded(BLUE), 1.5)}</span>
            {t('adónde iría después')}
          </span>
        )}
      </Row>
      <Row
        art={stroke(YELLOW, 3)}
        name={t('Lo que hace la pieza tocada')}
        on={aids.own}
        control={<Switch label={t('Lo que hace la pieza tocada')} on={aids.own} onClick={() => setAid('own', !aids.own)} />}
      >
        <span>{aids.reachUi === 'squares' ? reachDot : stroke(YELLOW, 3)}{t('adónde llega')}</span>
        <span>{reachRing('solid')}{t('la puede comer')}</span>
        <span>{reachRing('dashed')}{t('la protege')}</span>
      </Row>

      <div className="aid-group">{t('Antes de mover')}</div>
      <Row
        art={WHATIF_SWATCH}
        name={t('¿Y si…? Tus jugadas en colores')}
        on={aids.whatif}
        control={<Switch label={t('¿Y si…?')} on={aids.whatif} onClick={() => setAid('whatif', !aids.whatif)} />}
      >
        <span>{t('al coger una pieza:')}</span>
        <span>{vdot('rgb(127, 184, 90)')}{t('gana o amenaza')}</span>
        <span>{vdot('rgb(242, 153, 74)')}{t('deja otra colgando')}</span>
        <span>{vdot('rgb(235, 87, 87)')}{t('la pierdes')}</span>
      </Row>
      {routine && (
        <Row
          art={<span className="mono" style={{ fontSize: 10, fontWeight: 650 }}>1·4</span>}
          name={t('Las 4 preguntas de cada jugada')}
          on={aids.routine}
          control={<Switch label={t('Las 4 preguntas de cada jugada')} on={aids.routine} onClick={() => setAid('routine', !aids.routine)} />}
        />
      )}
    </>
  );
}

// Five bars, taller as they go: how deep the board looks. Tapping a bar takes
// that level; the label under them says what it adds.
function Ladder({ aids, ignore, onCustom, custom }) {
  const level = levelOf(aids, ignore);
  const [hover, setHover] = useState(null);
  const shown = LEVELS.find((l) => l.id === (hover ?? level));
  return (
    <div className="aids-ladder">
      <div className="ladder-steps" role="radiogroup" aria-label={t('Cuánta ayuda')} onPointerLeave={() => setHover(null)}>
        {LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={level === l.id}
            className={`ladder-step${level !== null && l.id <= level ? ' on' : ''}${level === l.id ? ' current' : ''}`}
            onClick={() => setAids(l.aids)}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(l.id); }}
            title={l.hint}
          >
            <span className="bar" style={{ height: 8 + l.id * 5 }} />
            <span className="n">{l.label}</span>
          </button>
        ))}
      </div>
      <div className="ladder-say">
        <span key={shown?.id || 'custom'}>
          {shown ? <><b>{shown.label}.</b> {shown.hint}.</> : <><b>{t('A tu medida.')}</b> {t('Una mezcla que no es ninguno de los niveles.')}</>}
        </span>
        <button type="button" className="ladder-custom" aria-expanded={custom} onClick={onCustom}>
          {custom ? t('Ocultar detalle') : t('A tu medida')}
        </button>
      </div>
    </div>
  );
}

// PREVIEW: one «Prueba» row per open question; each goes once one is picked.
function Trial({ label, value, onPick, options }) {
  return (
    <div className="aids-preview">
      <span>{t('Prueba · {what}', { what: label })}</span>
      <div className="tabs tabs-xs" role="radiogroup">
        {options.map(([id, text]) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'active' : ''} onClick={() => onPick(id)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AidsPanel({ aids, orientation, userColor = null, danger = true, showEval = true, routine = false }) {
  const ui = useAidsUi();
  const [custom, setCustom] = useState(false);
  const bottom = orientation === 'white' ? 'w' : 'b';
  const you = userColor === bottom;
  const name = (c) => (c === 'w' ? t('las blancas') : t('las negras'));
  const ignore = [...(danger ? [] : ['danger']), ...(showEval ? [] : ['eval'])];
  const list = (
    <Switches aids={aids} danger={danger} showEval={showEval} routine={routine} you={you} bottomName={name(bottom)} topName={name(bottom === 'w' ? 'b' : 'w')} />
  );
  const trials = [
    <Trial key="panel" label={t('panel')} value={ui} onPick={setAidsUi} options={[['switches', t('Lista')], ['levels', t('Niveles')]]} />,
    aids.tint && aids.tintStyle !== 'border' && (
      <Trial key="fill" label={t('colores')} value={aids.fillUi} onPick={(v) => setAid('fillUi', v)} options={[['pieces', t('Tablero gris + piezas')], ['board', t('Solo tablero gris')], ['soft', t('Como antes')]]} />
    ),
    aids.tint && aids.tintStyle === 'border' && (
      <Trial
        key="ring"
        label={t('marcos')}
        value={aids.ringUi}
        onPick={(v) => setAid('ringUi', v)}
        options={[['frames', t('Marcos')], ['icons', t('Marcos con piezas')], ['rows', t('Piezas en fila')], ['tap', t('Solo al tocar')]]}
      />
    ),
    aids.whatif && (
      <Trial key="whatif" label={t('¿y si…?')} value={aids.whatifUi} onPick={(v) => setAid('whatifUi', v)} options={[['dots', t('Solo colores')], ['preview', t('Colores + aviso')], ['map', t('Colores + aviso + mapa')]]} />
    ),
    routine && aids.routine && (
      <Trial key="routine" label={t('4 preguntas')} value={aids.routineUi} onPick={(v) => setAid('routineUi', v)} options={[['ask', t('Toca para ver')], ['tell', t('Respuestas a la vista')]]} />
    ),
    aids.own && (
      <Trial key="own" label={t('la pieza')} value={aids.reachUi} onPick={(v) => setAid('reachUi', v)} options={[['rays', t('Rayos')], ['squares', t('Casillas')]]} />
    ),
  ].filter(Boolean);
  return (
    <div className={`aids-panel ui-${ui}`}>
      {ui === 'levels' ? (
        <>
          <Ladder aids={aids} ignore={ignore} custom={custom} onCustom={() => setCustom((c) => !c)} />
          {custom && list}
        </>
      ) : list}
      <details className="aids-trials">
        <summary>{t('Variantes a prueba')} <span className="muted">({trials.length})</span></summary>
        {trials}
      </details>
    </div>
  );
}
