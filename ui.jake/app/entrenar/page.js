'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Icon } from '@/components/Icon';
import { useCountUp } from '@/components/PuzzleFx';
import { LESSONS, loadStars } from '@/lib/openingLessons';
import { t } from '@/lib/i18n';
import { Rich } from '@/components/Rich';

// Entrenar: everything that's practice, in one place (2026-11-22: «como
// estamos añadiendo cada vez más cosas, habría que englobarlo»). Puzles keeps
// its own route (/puzles) but lives here in the navigation. Each card shows
// one live number, so the hub says where you are, not only what there is.
//
// «Para ti» picks the one to start with from your own games: if the first
// serious error usually comes in the opening, it points at Aperturas.

const fetcher = (path) => api(path);

// Games whose first blunder / mistake / missed win comes in moves 1–10.
function earlyErrors(data) {
  if (!data?.mistakes?.length || !data.gamesScanned) return null;
  const first = new Map();
  for (const m of data.mistakes) first.set(m.gameId, Math.min(first.get(m.gameId) ?? Infinity, m.ply));
  const early = [...first.values()].filter((p) => p <= 20).length;
  return { early, games: data.gamesScanned, opening: data.mistakes.filter((m) => m.ply <= 20).length };
}

function Stat({ value, label }) {
  const v = useCountUp(typeof value === 'number' ? value : null, { from: 0 });
  return (
    <span className="tr-stat">
      <span className="mono">{typeof value === 'number' ? v : value}</span> {label}
    </span>
  );
}

function Mode({ href, icon, title, text, stat = null, isNew = false, i }) {
  return (
    <Link href={href} className="card tr-card" style={{ '--i': i }}>
      <span className="tr-icon"><Icon name={icon} size={18} /></span>
      <span className="tr-body">
        <span className="tr-title">
          {title}
          {isNew && <span className="chip tr-new">{t('Nuevo')}</span>}
        </span>
        <span className="tr-text">{text}</span>
        {stat}
      </span>
      <Icon name="chevron-right" size={18} className="tr-go" />
    </Link>
  );
}

function Hub() {
  const { data: home } = useSWR('/puzzles/home', fetcher);
  const { data: mistakes } = useSWR('/training/mistakes', fetcher);
  const { data: endgames } = useSWR('/training/endgames', fetcher);
  const [stars, setStars] = useState({});
  const [rushBest, setRushBest] = useState(0);
  useEffect(() => {
    setStars(loadStars());
    try { setRushBest(Number(localStorage.getItem('jake-rush-best') || 0)); } catch { /* private mode */ }
  }, []);

  const early = useMemo(() => earlyErrors(mistakes), [mistakes]);
  const starCount = Object.values(stars).reduce((a, b) => a + b, 0);
  const lessonCount = LESSONS.length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('Entrenar')}</h1>
          <p className="page-sub">{t('Puzles, aperturas y tus propios errores, en un sitio.')}</p>
        </div>
      </div>

      {early && early.early > 0 && (
        <Link href="/entrenar/aperturas" className="card tr-foryou">
          <span className="caption">{t('Para ti')}</span>
          <span className="tr-foryou-big">
            <Rich
              text={t('En **{n}** de tus **{total}** partidas el primer error serio llega antes de la jugada 10.', { n: early.early, total: early.games })}
              boldClass="mono"
            />
          </span>
          <span className="tr-foryou-bar" aria-hidden>
            <i style={{ width: `${Math.round((early.early / early.games) * 100)}%` }} />
          </span>
          <span className="tr-foryou-cta">
            {t('Entrena las primeras jugadas')} <Icon name="arrow-right" size={15} />
          </span>
        </Link>
      )}

      <div className="tr-grid">
        <Mode
          i={0}
          href="/entrenar/aperturas"
          icon="book"
          title={t('Aperturas')}
          isNew
          text={t('Las 12 primeras jugadas contra el bot: desarrollar, enrocar y no dejar nada sin defensa.')}
          stat={<Stat value={starCount} label={t('de {n} estrellas', { n: lessonCount * 3 })} />}
        />
        <Mode
          i={1}
          href="/puzles"
          icon="puzzle"
          title={t('Puzles')}
          text={t('Táctica por mundos: mates, ataques dobles, clavadas… con tu rating.')}
          stat={home?.rating ? <Stat value={home.rating.value} label={t('de rating')} /> : null}
        />
        <Mode
          i={2}
          href={early?.opening ? '/entrenar/errores?fase=apertura' : '/entrenar/errores'}
          icon="target"
          title={t('Mis errores')}
          text={t('Las posiciones de tus partidas en las que se te escapó algo.')}
          stat={mistakes?.mistakes ? <Stat value={mistakes.mistakes.length} label={early?.opening ? t('posiciones · {n} de apertura', { n: early.opening }) : t('posiciones')} /> : null}
        />
        <Mode
          i={3}
          href="/entrenar/rush"
          icon="zap"
          title="Rush"
          text={t('Tus errores contra el reloj: 3 minutos y 3 vidas.')}
          stat={rushBest > 0 ? <Stat value={rushBest} label={t('de récord')} /> : null}
        />
        <Mode
          i={4}
          href="/entrenar/finales"
          icon="crown"
          title={t('Finales')}
          text={t('Mates básicos, oposición, Lucena y Philidor contra el motor.')}
          stat={endgames?.drills ? <Stat value={endgames.drills.length} label={t('finales')} /> : null}
        />
      </div>
    </>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <Hub />
      </div>
    </RequireAuth>
  );
}
