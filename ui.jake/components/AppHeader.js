'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { LANG_NAMES } from '@/lib/i18n';
import { setLang, useI18n, useT } from '@/lib/useI18n';
import { BOARDS } from '@/lib/boardThemes';
import { useBoard } from '@/lib/boards';
import { BrandMark, Icon } from './Icon';
import { BoardSwatch, LookPicker } from './LookPicker';

// Top chrome: brand + the five sections + the account menu. Entrenar holds
// every kind of practice (puzzles, openings, your mistakes, rush, endgames):
// /entrenar is its hub and /puzles counts as part of it. On a phone the
// sections move to a bottom tab bar (thumb reach); `focus` hides it on screens
// that bring their own bottom controls (the game review). Labels are Spanish
// keys, translated at render (t()).

export const SECTIONS = [
  { href: '/', label: 'Partidas', icon: 'list', match: (p) => p === '/' || p.startsWith('/game') },
  { href: '/entrenar', label: 'Entrenar', icon: 'target', match: (p) => p.startsWith('/entrenar') || p.startsWith('/puzles') },
  { href: '/jugar', label: 'Jugar', icon: 'bot' },
  { href: '/analisis', label: 'Análisis', icon: 'search' },
  { href: '/insights', label: 'Progreso', icon: 'chart', match: (p) => p.startsWith('/insights') || p.startsWith('/aperturas') },
];

function AccountMenu() {
  const { user, profile, logout } = useAuth();
  const { lang, t } = useI18n();
  const other = lang === 'es' ? 'en' : 'es';
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState(false);
  const board = useBoard();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  if (!user) return null;
  const name = user.name || user.username || user.email;
  const initial = (name || '?').trim()[0]?.toUpperCase();

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="avatar" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={name}>
        {initial}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div style={{ padding: '8px 10px 10px' }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>{name}</div>
            <div className="muted" style={{ fontSize: 12 }}>
              {profile?.username ? `chess.com · ${profile.username}` : user.email}
            </div>
          </div>
          <div className="menu-sep" />
          <button className="menu-item" onClick={() => { setOpen(false); setLook(true); }}>
            <Icon name="board" /> {t('Tablero y piezas')}
            <span className="menu-look"><BoardSwatch board={BOARDS.find((b) => b.id === board) || BOARDS[0]} /></span>
          </button>
          <Link className="menu-item" href="/aperturas" onClick={() => setOpen(false)}>
            <Icon name="book" /> {t('Mis aperturas')}
          </Link>
          {/* The other language, named in itself: findable by whoever can't read this one. */}
          <button className="menu-item" lang={other} onClick={() => setLang(other)}>
            <Icon name="globe" /> {LANG_NAMES[other]}
          </button>
          {logout && (
            <button className="menu-item" onClick={logout}>
              <Icon name="logout" /> {t('Cerrar sesión')}
            </button>
          )}
        </div>
      )}
      {/* In <body>: the top bar's backdrop-filter would trap a fixed overlay. */}
      {look && createPortal(<LookPicker open onClose={() => setLook(false)} />, document.body)}
    </div>
  );
}

export function AppHeader({ focus = false }) {
  const pathname = usePathname() || '/';
  const t = useT();
  const isActive = (s) => (s.match ? s.match(pathname) : pathname.startsWith(s.href));

  return (
    <>
      <header className={`topbar${focus ? ' focus' : ''}`}>
        <div className="topbar-inner">
          <Link href="/" className="brand" aria-label={t('Jake — inicio')}>
            <BrandMark size={24} />
            Jake
          </Link>
          <nav className="nav" aria-label={t('Secciones')}>
            {SECTIONS.map((s) => (
              <Link key={s.href} href={s.href} className={isActive(s) ? 'active' : ''}>
                {t(s.label)}
              </Link>
            ))}
          </nav>
          <div className="topbar-right">
            <AccountMenu />
          </div>
        </div>
      </header>
      {!focus && (
        <nav className="tabbar" aria-label={t('Secciones')}>
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} className={isActive(s) ? 'active' : ''}>
              <Icon name={s.icon} size={22} strokeWidth={isActive(s) ? 2 : 1.75} />
              {t(s.label)}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
