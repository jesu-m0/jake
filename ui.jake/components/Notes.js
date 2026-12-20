'use client';

// «Notas» — comments pinned on the UI itself (2026-12-04, for the review before
// Jake goes open source). The admin taps the tab on the right edge, then taps any
// part of the app (a button, a card, a square) and writes a couple of words.
// Each note keeps where it was left — page, a CSS path, the element's tag and
// text, its class chain, phone or desktop — so whoever reads it finds the code
// without a description. Read them on the server with
// `docker exec jake-api node src/tools/notes.js`; replies written there show
// up under each note here.
//
// While picking, a transparent overlay sits over the whole app: the app never
// sees the taps (no move played, no link followed), and the element under the
// finger is found with elementsFromPoint. Dragging still scrolls the page; the
// mouse wheel is passed on to the panel under the cursor.
//
// Only accounts with `notes` in /me load this file (app/providers.js).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Icon } from './Icon';
import './notes.css';

const UI = { 'data-notes-ui': '' };
const QUICK = ['No sé qué hace', 'Sobra', 'Muy pequeño', 'Muy grande', 'Lo pondría en otro sitio', 'No se lee bien', 'Me gusta así'];
const INTERACTIVE = 'button, a, [role="button"], [role="tab"], [role="menuitem"], [role="switch"], [role="option"], label, input, select, textarea, summary';
// Classes that come and go with state: left out of the CSS path so the pin
// still finds the element when it's no longer active/open/selected.
const STATE = /^(active|on|off|open|closed|selected|current|hover|focus|disabled|quiet|ended|show|hidden|is-|has-)/;

const PAGES = [
  [/^\/$/, 'Partidas'],
  [/^\/game\//, 'Revisión'],
  [/^\/jugar/, 'Jugar'],
  [/^\/entrenar\/aperturas/, 'Entrenar · Aperturas'],
  [/^\/entrenar\/errores/, 'Entrenar · Errores'],
  [/^\/entrenar\/rush/, 'Entrenar · Rush'],
  [/^\/entrenar\/finales/, 'Entrenar · Finales'],
  [/^\/entrenar/, 'Entrenar'],
  [/^\/puzles\/nivel/, 'Puzles · nivel'],
  [/^\/puzles\/ver/, 'Puzles · repaso'],
  [/^\/puzles/, 'Puzles'],
  [/^\/analisis/, 'Análisis'],
  [/^\/insights/, 'Progreso'],
  [/^\/aperturas/, 'Mis aperturas'],
  [/^\/mascotas/, 'Mascotas'],
];

const pathOnly = (p) => String(p || '').split('?')[0];
function pageName(p) {
  const path = pathOnly(p);
  const hit = PAGES.find(([re]) => re.test(path));
  const id = path.match(/\/(\d+)$/);
  return hit ? `${hit[1]}${id ? ` #${id[1]}` : ''}` : path;
}

function ago(t) {
  const s = Math.max(0, Date.now() / 1000 - t);
  if (s < 60) return 'ahora';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(t * 1000).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

const isUi = (el) => !!(el && el.closest && el.closest('[data-notes-ui]'));

// Topmost element of the app under a point, skipping this layer.
function elementAt(x, y) {
  for (const el of document.elementsFromPoint(x, y)) {
    if (!isUi(el) && el !== document.documentElement && el !== document.body) return el;
  }
  return null;
}

// What a tap means: the square, button or link it landed in, not the icon
// path inside it. «Más grande» climbs from there.
function promote(el) {
  if (!el) return el;
  const square = el.closest('[data-square]');
  if (square) return square;
  const hit = el.closest(INTERACTIVE);
  if (hit && !isUi(hit)) return hit;
  if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) return el.ownerSVGElement || el;
  return el;
}

function cssPath(el) {
  const parts = [];
  for (let n = el; n && n.nodeType === 1 && n !== document.body && parts.length < 7; n = n.parentElement) {
    if (n.id && /^[a-z][\w-]*$/i.test(n.id) && !/\d{2,}/.test(n.id)) {
      parts.unshift(`#${n.id}`);
      break;
    }
    let part = n.localName;
    if (n.dataset && n.dataset.square) {
      part += `[data-square="${n.dataset.square}"]`;
    } else {
      const cls = [...n.classList].filter((c) => /^[a-z][\w-]*$/i.test(c) && !STATE.test(c)).slice(0, 2);
      part += cls.map((c) => `.${c}`).join('');
      const parent = n.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.localName === n.localName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(n) + 1})`;
      }
    }
    parts.unshift(part);
  }
  return parts.join(' > ');
}

const words = (el) =>
  (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('alt') ||
    el.getAttribute('placeholder') || el.innerText || el.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();

function labelOf(el) {
  if (el.dataset && el.dataset.square) return `Casilla ${el.dataset.square}`;
  const tag = el.localName;
  const role = el.getAttribute('role');
  const kind =
    tag === 'button' || role === 'button' ? 'Botón'
    : tag === 'a' ? 'Enlace'
    : role === 'tab' ? 'Pestaña'
    : role === 'switch' || (tag === 'input' && /checkbox|radio/.test(el.type)) ? 'Interruptor'
    : /^(input|textarea|select)$/.test(tag) ? 'Campo'
    : tag === 'svg' ? 'Dibujo'
    : tag === 'img' ? 'Imagen'
    : /^h[1-6]$/.test(tag) ? 'Título'
    : /^(p|span|strong|em|small)$/.test(tag) ? 'Texto'
    : 'Zona';
  const w = words(el);
  return w ? `${kind} «${w.length > 48 ? `${w.slice(0, 46)}…` : w}»` : kind;
}

// The opening tag (svg path data and long inline styles trimmed) + its text.
function htmlOf(el) {
  let open = el.cloneNode(false).outerHTML;
  const close = `</${el.localName}>`;
  if (open.endsWith(close)) open = open.slice(0, -close.length);
  open = open.replace(/\sd="[^"]*"/g, '').replace(/(\sstyle="[^"]{0,160})[^"]*"/, '$1…"');
  const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  return text ? `${open} ${text}` : open;
}

// Class names of the element and the parents that have any: what grep finds.
function classesOf(el) {
  const out = [];
  for (let n = el; n && n !== document.body && out.length < 6; n = n.parentElement) {
    const cls = [...(n.classList || [])].filter((c) => !c.startsWith('__'));
    if (cls.length) out.push(`${n.localName}.${cls.join('.')}`);
  }
  return out.join(' < ');
}

function snapshot(el) {
  return { el, label: labelOf(el), selector: cssPath(el), html: htmlOf(el), classes: classesOf(el) };
}

// How much of the bottom of the layout viewport the on-screen keyboard covers
// (iOS keeps fixed elements where they were and puts the keyboard on top).
function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const on = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    on();
    return () => {
      vv.removeEventListener('resize', on);
      vv.removeEventListener('scroll', on);
    };
  }, []);
  return inset;
}

// A frame that follows an element around (scroll, layout changes, animations).
function Box({ el, hover }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!el) return undefined;
    let raf;
    const tick = () => {
      const box = ref.current;
      if (box) {
        const r = el.isConnected ? el.getBoundingClientRect() : null;
        if (!r || (!r.width && !r.height)) box.style.display = 'none';
        else {
          box.style.display = '';
          box.style.transform = `translate(${r.left}px, ${r.top}px)`;
          box.style.width = `${r.width}px`;
          box.style.height = `${r.height}px`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [el]);
  if (!el) return null;
  return <div ref={ref} className={`nt-box${hover ? ' hover' : ''}`} aria-hidden />;
}

// Numbered dots on the elements that already have a note on this page.
function Pins({ notes, onOpen }) {
  const refs = useRef({});
  useEffect(() => {
    let raf;
    const tick = () => {
      for (const n of notes) {
        const pin = refs.current[n.id];
        if (!pin) continue;
        let el = null;
        try { el = document.querySelector(n.selector); } catch { el = null; }
        const r = el && !isUi(el) ? el.getBoundingClientRect() : null;
        if (!r || (!r.width && !r.height)) {
          pin.style.display = 'none';
          continue;
        }
        pin.style.display = '';
        const x = Math.min(window.innerWidth - 26, Math.max(4, r.right - 12));
        const y = Math.min(window.innerHeight - 26, Math.max(4, r.top - 10));
        pin.style.transform = `translate(${x}px, ${y}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [notes]);
  return notes.map((n, i) => (
    <button
      key={n.id}
      ref={(b) => { refs.current[n.id] = b; }}
      className="nt-pin"
      title={n.text}
      onClick={() => onOpen(n.id)}
    >
      {i + 1}
    </button>
  ));
}

function NoteItem({ note, here, focused, onGo, onToggle, onDelete }) {
  const [confirm, setConfirm] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (focused && ref.current) ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focused]);
  useEffect(() => {
    if (!confirm) return undefined;
    const t = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(t);
  }, [confirm]);
  return (
    <li ref={ref} className={`nt-item${note.status === 'done' ? ' done' : ''}${focused ? ' focused' : ''}`}>
      <div className="nt-item-top">
        <span className="nt-item-target">{note.target || 'Toda la pantalla'}</span>
        <span className="nt-item-meta">{ago(note.created_at)}{note.device ? ` · ${note.device}` : ''}</span>
      </div>
      <p className="nt-item-text">{note.text}</p>
      {note.reply && (
        <p className="nt-reply">
          <Icon name={note.status === 'done' ? 'check' : 'note'} size={13} />
          <span>{note.reply}</span>
        </p>
      )}
      <div className="nt-item-actions">
        {!here && <button onClick={() => onGo(note)}>Ir a la pantalla</button>}
        <button onClick={() => onToggle(note)}>{note.status === 'done' ? 'Reabrir' : 'Hecha'}</button>
        <button
          className={confirm ? 'danger' : ''}
          onClick={() => (confirm ? onDelete(note) : setConfirm(true))}
        >
          {confirm ? '¿Seguro? Borrar' : 'Borrar'}
        </button>
      </div>
    </li>
  );
}

function NotesList({ notes, pathname, focusId, onClose, onGo, onToggle, onDelete }) {
  const [showDone, setShowDone] = useState(false);
  const groups = useMemo(() => {
    const visible = notes.filter((n) => showDone || n.status !== 'done' || n.id === focusId);
    const by = new Map();
    for (const n of visible) {
      const key = pathOnly(n.path);
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(n);
    }
    const keys = [...by.keys()].sort((a, b) => (a === pathname ? -1 : b === pathname ? 1 : 0));
    return keys.map((k) => ({ path: k, notes: by.get(k) }));
  }, [notes, pathname, showDone, focusId]);
  const open = notes.filter((n) => n.status !== 'done').length;
  const done = notes.length - open;

  return (
    <>
      <div className="nt-backdrop" onClick={onClose} />
      <section className="nt-list" role="dialog" aria-label="Notas">
        <header className="nt-list-head">
          <div>
            <h2>Notas</h2>
            <span>{open} abierta{open === 1 ? '' : 's'}{done ? ` · ${done} hecha${done === 1 ? '' : 's'}` : ''}</span>
          </div>
          <button className="nt-icon" aria-label="Cerrar" onClick={onClose}><Icon name="x" size={18} /></button>
        </header>
        <div className="nt-list-body">
          {!groups.length && (
            <p className="nt-empty">
              Aún no hay notas. Toca la pestaña del borde derecho, luego lo que quieras comentar, y escribe un par de palabras.
            </p>
          )}
          {groups.map((g) => (
            <div key={g.path} className="nt-group">
              <h3>{g.path === pathname ? 'En esta pantalla' : pageName(g.path)}</h3>
              <ul>
                {g.notes.map((n) => (
                  <NoteItem
                    key={n.id}
                    note={n}
                    here={g.path === pathname}
                    focused={n.id === focusId}
                    onGo={onGo}
                    onToggle={onToggle}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
            </div>
          ))}
          {done > 0 && (
            <button className="nt-showdone" onClick={() => setShowDone((v) => !v)}>
              {showDone ? 'Ocultar las hechas' : `Ver las hechas (${done})`}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

export default function NotesLayer() {
  const pathname = usePathname();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [notes, setNotes] = useState([]);
  const [mode, setMode] = useState('off'); // off | pick | write | list
  const [hover, setHover] = useState(null);
  const [target, setTarget] = useState(null); // snapshot() or null = whole screen
  const [stack, setStack] = useState([]); // smaller targets, for «Más pequeño»
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [focusId, setFocusId] = useState(null);
  const [barDown, setBarDown] = useState(false); // the bar covers the header: it can move down
  const rootRef = useRef(null);
  const overlayRef = useRef(null);
  const textRef = useRef(null);
  const kb = useKeyboardInset();

  useEffect(() => {
    setMounted(true);
    api('/notes').then((r) => setNotes(r.notes || [])).catch(() => {});
  }, []);

  // Changing page ends picking (the elements are gone).
  useEffect(() => {
    setMode((m) => (m === 'pick' || m === 'write' ? 'off' : m));
    setTarget(null);
    setHover(null);
  }, [pathname]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.action ? 4000 : 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const exit = useCallback(() => {
    setMode('off');
    setTarget(null);
    setStack([]);
    setHover(null);
    setFocusId(null);
  }, []);

  // Esc closes whatever is open. Keys typed in the note never reach the app's
  // own shortcuts (e, m, arrows…): they stop at the layer's root.
  useEffect(() => {
    if (mode === 'off') return undefined;
    const onKey = (e) => { if (e.key === 'Escape') exit(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, exit]);

  const pageNotes = useMemo(
    () => notes.filter((n) => pathOnly(n.path) === pathname && n.status !== 'done'),
    [notes, pathname],
  );
  const pinNotes = useMemo(() => pageNotes.filter((n) => n.selector), [pageNotes]);
  const openCount = notes.filter((n) => n.status !== 'done').length;

  const pick = useCallback((x, y) => {
    const el = promote(elementAt(x, y));
    if (!el) return;
    setTarget(snapshot(el));
    setStack([]);
    setHover(null);
    setMode('write');
  }, []);

  // Wheel over the overlay: scroll the panel under the cursor (the page itself
  // scrolls on its own).
  useEffect(() => {
    const ov = overlayRef.current;
    if (!ov) return undefined;
    const onWheel = (e) => {
      for (let n = elementAt(e.clientX, e.clientY); n && n !== document.body; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1) {
          e.preventDefault();
          n.scrollBy({ top: e.deltaY, left: e.deltaX });
          return;
        }
      }
    };
    ov.addEventListener('wheel', onWheel, { passive: false });
    return () => ov.removeEventListener('wheel', onWheel);
  }, [mode]);

  // Keys typed inside the layer: Esc / Ctrl+Enter here, never the app's shortcuts.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const stop = (e) => e.stopPropagation();
    root.addEventListener('keydown', stop);
    root.addEventListener('keyup', stop);
    root.addEventListener('keypress', stop);
    return () => {
      root.removeEventListener('keydown', stop);
      root.removeEventListener('keyup', stop);
      root.removeEventListener('keypress', stop);
    };
  }, [mounted]);

  useEffect(() => {
    // Desktop: straight to typing. Phone: the quick answers stay in view until
    // the field is tapped (the keyboard would cover them).
    if (mode === 'write' && textRef.current && window.matchMedia('(pointer: fine)').matches) {
      textRef.current.focus();
    }
  }, [mode]);

  const grow = () => {
    const parent = target && target.el.parentElement;
    if (!parent || parent === document.body || isUi(parent)) return;
    setStack((s) => [...s, target]);
    setTarget(snapshot(parent));
  };
  const shrink = () => {
    if (!stack.length) return;
    setTarget(stack[stack.length - 1]);
    setStack((s) => s.slice(0, -1));
  };

  const addQuick = (q) => {
    setText((t) => (t.trim() ? `${t.trim().replace(/[.,;]$/, '')}. ${q}` : q));
  };

  async function save() {
    const body = text.trim();
    if (!body || saving) return;
    setSaving(true);
    try {
      const { note } = await api('/notes', {
        method: 'POST',
        body: {
          path: window.location.pathname + window.location.search,
          text: body,
          device: window.matchMedia('(max-width: 720px)').matches ? 'móvil' : 'escritorio',
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          ...(target
            ? { selector: target.selector, target: target.label, html: target.html, classes: target.classes }
            : { target: 'Toda la pantalla' }),
        },
      });
      setNotes((ns) => [note, ...ns]);
      setText('');
      exit();
      setToast({ text: 'Nota guardada', action: 'Otra' });
    } catch (e) {
      setToast({ text: e.message || 'No se pudo guardar' });
    } finally {
      setSaving(false);
    }
  }

  const toggle = async (n) => {
    try {
      const { note } = await api(`/notes/${n.id}`, { method: 'PATCH', body: { status: n.status === 'done' ? 'open' : 'done' } });
      setNotes((ns) => ns.map((x) => (x.id === note.id ? note : x)));
    } catch (e) {
      setToast({ text: e.message || 'No se pudo cambiar' });
    }
  };
  const remove = async (n) => {
    try {
      await api(`/notes/${n.id}`, { method: 'DELETE' });
      setNotes((ns) => ns.filter((x) => x.id !== n.id));
    } catch (e) {
      setToast({ text: e.message || 'No se pudo borrar' });
    }
  };
  const go = (n) => {
    exit();
    router.push(n.path);
  };

  if (!mounted) return null;

  // Where the note card goes: away from what it's about.
  let writeAtTop = false;
  if (mode === 'write' && target && target.el.isConnected) {
    const r = target.el.getBoundingClientRect();
    writeAtTop = r.top + r.height / 2 > window.innerHeight * 0.55;
  }

  const picking = mode === 'pick' || mode === 'write';

  return createPortal(
    <div ref={rootRef} className="nt-root" {...UI}>
      {mode === 'off' && (
        <button className="nt-handle" aria-label="Dejar una nota" title="Dejar una nota" onClick={() => setMode('pick')}>
          <Icon name="note" size={16} />
          {pageNotes.length > 0 && <b>{pageNotes.length}</b>}
        </button>
      )}

      {picking && (
        <div
          ref={overlayRef}
          className="nt-overlay"
          onPointerMove={(e) => {
            if (mode !== 'pick' || e.pointerType !== 'mouse') return;
            const el = promote(elementAt(e.clientX, e.clientY));
            setHover((h) => (h === el ? h : el));
          }}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => pick(e.clientX, e.clientY)}
          onContextMenu={(e) => e.preventDefault()}
        />
      )}

      {mode === 'pick' && <Box el={hover} hover />}
      {mode === 'write' && target && <Box el={target.el} />}
      {mode === 'pick' && (
        <Pins
          notes={pinNotes}
          onOpen={(id) => { setFocusId(id); setMode('list'); }}
        />
      )}

      {mode === 'pick' && (
        <div className={`nt-bar${barDown ? ' down' : ''}`}>
          <span className="nt-hint">Toca lo que quieras comentar</span>
          <div className="nt-bar-actions">
            <button
              className="nt-icon"
              aria-label={barDown ? 'Subir esta barra' : 'Bajar esta barra'}
              title={barDown ? 'Subir esta barra' : 'Bajar esta barra (para comentar lo que tapa)'}
              onClick={() => setBarDown((v) => !v)}
            >
              <Icon name="flip" size={15} />
            </button>
            <button onClick={() => { setTarget(null); setStack([]); setMode('write'); }}>Toda la pantalla</button>
            <button onClick={() => setMode('list')}>
              Mis notas{openCount ? ` · ${openCount}` : ''}
            </button>
            <button className="nt-icon" aria-label="Salir" onClick={exit}><Icon name="x" size={16} /></button>
          </div>
        </div>
      )}

      {mode === 'write' && (
        <section
          className={`nt-write${writeAtTop ? ' top' : ''}`}
          style={writeAtTop ? undefined : { bottom: `calc(${kb + 8}px + env(safe-area-inset-bottom))` }}
          aria-label="Nueva nota"
        >
          <div className="nt-target">
            <span className="nt-target-label" title={target ? target.selector : ''}>
              {target ? target.label : 'Toda la pantalla'}
            </span>
            {target && (
              <div className="nt-zoom">
                <button className="nt-icon" title="Más pequeño" aria-label="Más pequeño" disabled={!stack.length} onClick={shrink}>
                  <Icon name="shrink" size={15} />
                </button>
                <button className="nt-icon" title="Más grande (lo que lo contiene)" aria-label="Más grande" onClick={grow}>
                  <Icon name="expand" size={15} />
                </button>
              </div>
            )}
          </div>
          <div className="nt-chips">
            {QUICK.map((q) => (
              <button key={q} onClick={() => addQuick(q)}>{q}</button>
            ))}
          </div>
          <textarea
            ref={textRef}
            value={text}
            rows={2}
            maxLength={2000}
            placeholder="¿Qué le pasa? Con dos palabras basta"
            onChange={(e) => setText(e.target.value)}
            onKeyDownCapture={(e) => {
              // (The layer's root stops keys before they reach window, so Esc
              // is handled here too.)
              if (e.key === 'Escape') exit();
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
            }}
          />
          <div className="nt-write-foot">
            <span className="nt-tip">{target ? 'Toca otra cosa para cambiarla' : 'Sobre la pantalla entera'}</span>
            <button className="nt-btn" onClick={exit}>Cancelar</button>
            <button className="nt-btn primary" disabled={!text.trim() || saving} onClick={save}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </section>
      )}

      {mode === 'list' && (
        <NotesList
          notes={notes}
          pathname={pathname}
          focusId={focusId}
          onClose={exit}
          onGo={go}
          onToggle={toggle}
          onDelete={remove}
        />
      )}

      {toast && (
        <div className="nt-toast" role="status">
          <span>{toast.text}</span>
          {toast.action && (
            <button onClick={() => { setToast(null); setMode('pick'); }}>{toast.action}</button>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
