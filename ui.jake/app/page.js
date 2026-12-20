'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import useSWR, { useSWRConfig } from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Icon } from '@/components/Icon';
import { ImportDialog } from '@/components/ImportDialog';
import { LinkAccount } from '@/components/LinkAccount';
import { StatsPanel } from '@/components/StatsPanel';
import { RESULT_LABEL, TIME_CLASS, timeAgo } from '@/lib/format';
import { t, tp } from '@/lib/i18n';

// Dashboard: the linked chess.com profile + every game, synced (opening the
// page triggers a throttled sync, so the game you just finished is here and
// being analyzed) or imported (games vs chess.com's bots, pasted as PGN).
// Labels in tables are Spanish keys, translated at render.

const fetcher = (path) => api(path);

const FILTERS = [
  ['all', 'Todas'],
  ['rapid', 'Rápidas'],
  ['blitz', 'Blitz'],
  ['bullet', 'Bullet'],
  ['bot', 'vs bot'],
  ['imported', 'Importadas'],
];

function ProfileHeader({ onImport, onSync, syncing, note }) {
  const { data } = useSWR('/profile', fetcher);
  const p = data?.player || {};
  const ratings = [
    ['rapid', 'Rápidas'],
    ['blitz', 'Blitz'],
    ['bullet', 'Bullet'],
    ['daily', 'Diarias'],
  ].filter(([k]) => p.ratings?.[k]?.rating != null);

  return (
    <div className="page-head" style={{ alignItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
        {p.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.avatar} alt="" width={48} height={48} style={{ borderRadius: 12, flex: 'none', border: '1px solid var(--border)' }} />
        ) : (
          <div className="avatar" style={{ width: 48, height: 48, borderRadius: 12, fontSize: 18 }}>
            {(data?.username || '?')[0]?.toUpperCase()}
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <h1 className="page-title" style={{ fontSize: 22 }}>
            {data?.username ? (
              <a href={p.url || `https://www.chess.com/member/${data.username}`} target="_blank" rel="noreferrer">{data.username}</a>
            ) : t('Mis partidas')}
          </h1>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4, fontSize: 12.5 }}>
            {ratings.map(([k, label]) => (
              <span key={k} className="muted" title={p.ratings[k].best ? t('Mejor: {n}', { n: p.ratings[k].best }) : undefined}>
                {t(label)} <span className="mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{p.ratings[k].rating}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {note && <span className="muted" style={{ fontSize: 12.5 }}>{note}</span>}
        <button className="btn btn-icon" onClick={onSync} disabled={syncing} title={t('Buscar partidas nuevas en chess.com (las publica unos minutos después de acabar)')}>
          <Icon name="refresh" style={syncing ? { animation: 'spin 900ms linear infinite' } : undefined} />
        </button>
        <button className="btn btn-primary" onClick={onImport}>
          <Icon name="upload" /> {t('Importar partida')}
        </button>
      </div>
    </div>
  );
}

function Status({ g, onAnalyze }) {
  if (g.analysis_status === 'done' || (g.user_accuracy != null && g.analysis_status !== 'error')) {
    if (g.user_accuracy == null) return null;
    return (
      <div style={{ textAlign: 'right', minWidth: 54 }}>
        <div className="mono" style={{ fontWeight: 600, fontSize: 15 }}>{g.user_accuracy.toFixed(1)}</div>
        <div className="muted" style={{ fontSize: 10.5 }}>{t('precisión')}</div>
      </div>
    );
  }
  if (g.analysis_status === 'running' || g.analysis_status === 'pending') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 54, justifyContent: 'flex-end' }}>
        <div className="spinner" style={{ width: 13, height: 13 }} />
        <span className="muted mono" style={{ fontSize: 11.5 }}>
          {g.analysis_status === 'running' && g.analysis_progress != null ? `${Math.round(g.analysis_progress * 100)}%` : t('cola')}
        </span>
      </div>
    );
  }
  if (g.rules !== 'chess') return <span className="muted" style={{ fontSize: 12 }}>{g.rules}</span>;
  return (
    <button className="btn btn-sm" onClick={(e) => { e.preventDefault(); onAnalyze(g.id); }}>
      {g.analysis_status === 'error' ? t('Reintentar') : t('Analizar')}
    </button>
  );
}

function GameRow({ g, onAnalyze }) {
  const mine = g.user_color === 'white' ? 'white' : 'black';
  const opponent = mine === 'white' ? g.black_username : g.white_username;
  const oppRating = mine === 'white' ? g.black_rating : g.white_rating;
  const res = g.user_result || 'none';
  // First letter of the result in the current language: V/D/T, W/L/D.
  const letter = (RESULT_LABEL[res] || '·')[0];
  const kind = TIME_CLASS[g.time_class] || (g.source ? t('Importada') : g.time_class);

  return (
    <Link href={`/game/${g.id}`} className="game-row">
      <span className={`result-badge ${res}`} title={RESULT_LABEL[g.user_result] || t('Sin terminar')}>{letter}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span className={`piece-dot ${mine}`} title={mine === 'white' ? t('Jugaste con blancas') : t('Jugaste con negras')} />
          <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opponent}</span>
          {oppRating != null && <span className="mono muted" style={{ fontSize: 12 }}>{oppRating}</span>}
        </div>
        <div className="muted" style={{ fontSize: 12.5, display: 'flex', gap: 6, minWidth: 0, marginTop: 1 }}>
          <span style={{ whiteSpace: 'nowrap' }}>{kind} · {timeAgo(g.end_time)}</span>
          {g.opening && g.opening !== 'Undefined' && (
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>· {g.opening}</span>
          )}
        </div>
      </div>
      <Status g={g} onAnalyze={onAnalyze} />
      <Icon name="chevron-right" className="chev" />
    </Link>
  );
}

function BotHint({ onImport }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try { setHidden(localStorage.getItem('jake-bot-hint') === 'off'); } catch { setHidden(false); }
  }, []);
  if (hidden) return null;
  return (
    <div className="banner" style={{ marginBottom: 14 }}>
      <Icon name="bot" size={16} />
      <span style={{ flex: 1 }}>
        {t('¿Juegas contra los bots de chess.com? Esas partidas no llegan solas:')}{' '}
        <button onClick={onImport} style={{ color: 'var(--text-primary)', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}>
          {t('impórtalas con su PGN')}
        </button>.
      </span>
      <button
        className="btn btn-ghost btn-icon btn-sm"
        aria-label={t('No volver a mostrar')}
        onClick={() => { setHidden(true); try { localStorage.setItem('jake-bot-hint', 'off'); } catch { /* fine */ } }}
      >
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}

function Dashboard() {
  const { profile } = useAuth();
  const [filter, setFilter] = useState('all');
  const [note, setNote] = useState(null);
  const [importing, setImporting] = useState(false);
  const syncedOnce = useRef(false);
  const { mutate: mutateAll } = useSWRConfig();

  const query =
    filter === 'all' ? '/games?limit=200'
      : filter === 'imported' ? '/games?limit=200&source=imported'
      : `/games?limit=200&time_class=${filter}`;
  const { data, mutate, isLoading } = useSWR(profile?.linked ? query : null, fetcher, {
    refreshInterval: (latest) =>
      latest?.games?.some((g) => g.analysis_status === 'running' || g.analysis_status === 'pending') ? 2000 : 0,
  });
  const { data: everything } = useSWR(profile?.linked ? '/games?limit=200' : null, fetcher);

  // chess.com publishes a finished game in its public archive 3–4 min after the
  // end (measured 2026-12-17), so one sync on open isn't enough: after opening,
  // coming back to the app (installed, it stays alive in the background and
  // never "opens" again) or pressing refresh, keep looking quietly every
  // WATCH_EVERY for WATCH_MS while the page is visible, and the game pops in by
  // itself as soon as it's out.
  const WATCH_MS = 6 * 60 * 1000;
  const WATCH_EVERY = 20 * 1000;
  const watchUntil = useRef(0);
  const watchTimer = useRef(null);
  const lastSync = useRef(0);

  useEffect(() => {
    if (!profile?.linked || syncedOnce.current) return;
    syncedOnce.current = true;
    doSync({ reason: 'open' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.linked]);

  useEffect(() => {
    if (!profile?.linked) return undefined;
    function onVisibility() {
      if (document.visibilityState !== 'visible') {
        clearTimeout(watchTimer.current); // back later = a fresh 'resume'
        return;
      }
      if (Date.now() - lastSync.current > 15 * 1000) doSync({ reason: 'resume' });
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(watchTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.linked]);

  const [syncing, setSyncing] = useState(false);
  function watchAgain(ms) {
    clearTimeout(watchTimer.current);
    if (Date.now() > watchUntil.current || document.visibilityState !== 'visible') return;
    watchTimer.current = setTimeout(() => doSync({ reason: 'watch' }), ms);
  }
  // reason: open · resume · button · watch. Only the button talks ("Al día"…);
  // a new game is announced whatever found it.
  async function doSync({ reason, quiet = reason !== 'button' }) {
    clearTimeout(watchTimer.current);
    if (reason !== 'watch') watchUntil.current = Date.now() + WATCH_MS;
    const spin = reason !== 'watch';
    if (spin) setSyncing(true);
    try {
      let r = await api('/sync', { method: 'POST', body: { reason } });
      // Throttled (a sync a few seconds ago): the button waits it out and really
      // syncs instead of answering nothing; the quiet ones just try again then.
      if (r.throttled && !quiet) {
        await new Promise((ok) => setTimeout(ok, (r.retryInMs || 0) + 250));
        r = await api('/sync', { method: 'POST', body: { reason } });
      }
      if (r.throttled) {
        watchAgain((r.retryInMs || 0) + 250);
        return;
      }
      lastSync.current = Date.now();
      if (r.added > 0) {
        watchUntil.current = 0; // it's here: stop looking
        setNote(tp(r.added, '{n} partida nueva', '{n} partidas nuevas'));
        // Every /games list (this filter and the unfiltered one), not the bound
        // mutate: a watch timer may fire from an older render with another filter.
        mutateAll((key) => typeof key === 'string' && key.startsWith('/games'));
      } else {
        if (!quiet) setNote(t('Nada nuevo aún · sigo mirando'));
        watchAgain(WATCH_EVERY);
      }
    } catch (err) {
      if (!quiet) setNote(err.message);
      watchAgain(WATCH_EVERY);
    } finally {
      if (spin) setSyncing(false);
      setTimeout(() => setNote(null), 4000);
    }
  }

  async function analyze(id) {
    try {
      await api(`/games/${id}/analyze`, { method: 'POST' });
      mutate();
    } catch { /* the row shows the real state on the next refresh */ }
  }

  if (!profile?.linked) return <LinkAccount onLinked={() => doSync({ reason: 'open', quiet: false })} />;

  const games = data?.games || [];
  const all = everything?.games || [];
  const present = new Set(all.map((g) => g.time_class));
  const hasImports = all.some((g) => g.source);
  const filters = FILTERS.filter(([k]) => k === 'all' || (k === 'imported' ? hasImports : present.has(k)));

  return (
    <>
      <ProfileHeader onImport={() => setImporting(true)} onSync={() => doSync({ reason: 'button' })} syncing={syncing} note={note} />
      <BotHint onImport={() => setImporting(true)} />

      {all.length > 0 && <StatsPanel games={all} />}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '6px 0 10px', flexWrap: 'wrap' }}>
        <div className="tabs">
          {filters.map(([key, label]) => (
            <button key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{t(label)}</button>
          ))}
        </div>
        {data && <span className="muted mono" style={{ marginLeft: 'auto', fontSize: 12 }}>{tp(data.total, '{n} partida', '{n} partidas')}</span>}
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        {isLoading && <div className="center-pad" style={{ padding: 40 }}><div className="spinner" /></div>}
        {!isLoading && games.length === 0 && (
          <div className="empty">
            <div className="empty-icon"><Icon name="list" size={20} /></div>
            <h3>{filter === 'all' ? t('Aún no hay partidas') : t('Nada por aquí')}</h3>
            <p>
              {filter === 'all'
                ? t('Juega en chess.com y aparecerán solas. Las partidas contra bots se importan pegando su PGN.')
                : t('No hay partidas de este tipo todavía.')}
            </p>
            <button className="btn btn-primary" onClick={() => setImporting(true)}><Icon name="upload" /> {t('Importar partida')}</button>
          </div>
        )}
        {games.map((g) => <GameRow key={g.id} g={g} onAnalyze={analyze} />)}
      </div>

      <p className="muted" style={{ marginTop: 16, fontSize: 12, textAlign: 'center' }}>
        {t('Revisión con Stockfish en el servidor de casa · sin chess.com Pro')}
      </p>

      <ImportDialog open={importing} onClose={() => setImporting(false)} username={data?.username || profile?.username} />
    </>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <Dashboard />
      </div>
    </RequireAuth>
  );
}
