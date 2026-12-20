'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Chess } from 'chess.js';
import { api } from '@/lib/api';
import { Icon } from './Icon';
import { Rich } from './Rich';
import { t, tp } from '@/lib/i18n';

// "Importar partida": paste a PGN, get the full review. This is THE way in for
// games chess.com's public API never lists — the ones against its bots — and
// for games from anywhere else. The PGN is parsed here first, so the user sees
// who played what before sending it, and picks their color if the names don't
// say it.

function parse(text, username) {
  const txt = text.trim();
  if (!txt) return null;
  try {
    const c = new Chess();
    c.loadPgn(txt.replace(/\r\n?/g, '\n').split(/\n\s*\n(?=\[Event )/)[0]);
    const h = c.getHeaders ? c.getHeaders() : c.header();
    const moves = c.history().length;
    if (moves < 2) return { error: t('Esa partida no tiene jugadas suficientes.') };
    const clean = (v) => (v && v !== '?' ? v : null);
    const white = clean(h.White) || t('Blancas');
    const black = clean(h.Black) || t('Negras');
    const me = (username || '').toLowerCase();
    const detected = black.toLowerCase() === me ? 'black' : white.toLowerCase() === me ? 'white' : null;
    return { white, black, moves, result: clean(h.Result), date: clean(h.Date), detected };
  } catch {
    return { error: t('No se entiende ese texto como PGN. Copia la partida entera (con las líneas entre corchetes).') };
  }
}

export function ImportDialog({ open, onClose, username }) {
  const router = useRouter();
  const [pgn, setPgn] = useState('');
  const [color, setColor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [pasteNote, setPasteNote] = useState(null);
  const area = useRef(null);

  const info = useMemo(() => parse(pgn, username), [pgn, username]);
  const chosen = color || info?.detected || 'white';

  useEffect(() => {
    if (!open) return undefined;
    setError(null);
    const timer = setTimeout(() => area.current?.focus(), 60);
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => { clearTimeout(timer); document.removeEventListener('keydown', esc); };
  }, [open, onClose]);
  useEffect(() => setColor(null), [pgn]);

  if (!open) return null;

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setPgn(text);
    } catch {
      setPasteNote(t('El navegador no deja leer el portapapeles: mantén pulsado el recuadro y elige «Pegar».'));
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!info || info.error || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api('/games/import', { method: 'POST', body: { pgn, color: chosen } });
      onClose();
      setPgn('');
      router.push(`/game/${r.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="dialog" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="import-title">
        <div style={{ padding: '18px 20px 0', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <h2 id="import-title" style={{ fontSize: 17, fontWeight: 650, letterSpacing: '-0.02em' }}>{t('Importar partida')}</h2>
            <p className="secondary" style={{ fontSize: 13.5, marginTop: 4 }}>
              {t('Pega el PGN y Jake la revisa con Stockfish, jugada a jugada.')}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label={t('Cerrar')}>
            <Icon name="x" />
          </button>
        </div>

        <div style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="banner" style={{ alignItems: 'flex-start' }}>
            <Icon name="info" size={15} style={{ marginTop: 2 }} />
            <span>
              <Rich
                text={t('Las partidas contra los **bots de chess.com** no llegan solas: chess.com no las publica. Al terminar la partida, toca **Compartir → PGN → Copiar** y pégala aquí.')}
                bold={{ color: 'var(--text-primary)', fontWeight: 600 }}
              />
            </span>
          </div>

          <div style={{ position: 'relative' }}>
            <textarea
              ref={area}
              className="textarea"
              rows={8}
              placeholder={`[Event "Play vs Bot"]\n[White "${t('tu_usuario')}"]\n[Black "Martin"]\n\n1. e4 e5 2. Nf3 Nc6 …`}
              value={pgn}
              onChange={(e) => setPgn(e.target.value)}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
            />
            {!pgn && (
              <button type="button" className="btn btn-sm" onClick={paste} style={{ position: 'absolute', right: 10, bottom: 12 }}>
                <Icon name="clipboard" /> {t('Pegar')}
              </button>
            )}
          </div>
          {pasteNote && !pgn && <div className="muted" style={{ fontSize: 12.5 }}>{pasteNote}</div>}

          {info?.error && <div style={{ color: 'var(--class-mistake)', fontSize: 13 }}>{info.error}</div>}

          {info && !info.error && (
            <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--bg-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13.5 }}>
                <span className="piece-dot white" /> <b style={{ fontWeight: 600 }}>{info.white}</b>
                <span className="muted">vs</span>
                <span className="piece-dot black" /> <b style={{ fontWeight: 600 }}>{info.black}</b>
                <span className="muted mono" style={{ marginLeft: 'auto', fontSize: 12 }}>
                  {tp(Math.ceil(info.moves / 2), '{n} jugada', '{n} jugadas')}{info.result && info.result !== '*' ? ` · ${info.result}` : ''}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="muted" style={{ fontSize: 12.5 }}>{t('Tú jugabas con')}</span>
                <div className="tabs">
                  <button type="button" className={chosen === 'white' ? 'active' : ''} onClick={() => setColor('white')}>
                    <span className="piece-dot white" /> {t('Blancas')}
                  </button>
                  <button type="button" className={chosen === 'black' ? 'active' : ''} onClick={() => setColor('black')}>
                    <span className="piece-dot black" /> {t('Negras')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && <div style={{ color: 'var(--class-blunder)', fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ padding: '0 20px 18px', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>{t('Cancelar')}</button>
          <button className="btn btn-primary" disabled={!info || !!info.error || busy}>
            {busy ? <><div className="spinner" style={{ width: 14, height: 14, borderTopColor: 'var(--bg)' }} /> {t('Importando…')}</> : <>{t('Revisar partida')} <Icon name="arrow-right" /></>}
          </button>
        </div>
      </form>
    </div>
  );
}
