'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Icon } from '@/components/Icon';
import { PuzzleBoard } from '@/components/PuzzleBoard';
import { t } from '@/lib/i18n';

// One puzzle again, from the history or a finished level. Unrated: it goes
// into the history as «Repaso» and never moves the rating.

function Ver() {
  const { id } = useParams();
  const { data, error } = useSWR(`/puzzles/${id}`, (p) => api(p));
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);

  if (error) return <div className="card empty"><p>{error.message}</p></div>;
  if (!data) return <div className="center-pad"><div className="spinner" /></div>;

  function onResult(r) {
    setDone(true);
    api('/puzzles/attempts', { method: 'POST', body: { puzzleId: data.puzzle.id, mode: 'replay', ...r } }).catch(() => {});
  }

  return (
    <>
      <div className="pz-runbar">
        <Link className="btn btn-ghost btn-sm btn-icon" href="/puzles?v=historial" aria-label={t('Volver')}><Icon name="chevron-left" /></Link>
        <div>
          <div className="pz-runbar-t">{t('Repaso')}</div>
          <div className="muted" style={{ fontSize: 12 }}>{t('Sin rating: aquí se viene a ver la idea con calma.')}</div>
        </div>
      </div>
      <PuzzleBoard
        key={`${data.puzzle.id}-${round}`}
        puzzle={data.puzzle}
        mode="replay"
        onResult={onResult}
        after={done && (
          <div className="pz-after">
            <button className="btn btn-sm" onClick={() => { setDone(false); setRound((r) => r + 1); }}><Icon name="retry" size={14} /> {t('Otra vez')}</button>
            <Link className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} href="/puzles">{t('Al camino')} <Icon name="arrow-right" size={14} /></Link>
          </div>
        )}
      />
    </>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <Ver />
      </div>
    </RequireAuth>
  );
}
