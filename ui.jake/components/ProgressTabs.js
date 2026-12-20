'use client';

import Link from 'next/link';
import { t } from '@/lib/i18n';

// "Progreso" is two screens under one heading: the stats and the openings
// tree. Same header on both, with the switch between them.
export function ProgressTabs({ active, sub }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{t('Progreso')}</h1>
        <p className="page-sub">{sub}</p>
      </div>
      <div className="tabs">
        <Link href="/insights" className={active === 'insights' ? 'active' : ''} style={tab(active === 'insights')}>{t('Estadísticas')}</Link>
        <Link href="/aperturas" className={active === 'aperturas' ? 'active' : ''} style={tab(active === 'aperturas')}>{t('Aperturas')}</Link>
      </div>
    </div>
  );
}

const tab = (on) => ({
  height: 28,
  padding: '0 12px',
  borderRadius: 7,
  fontSize: 13,
  fontWeight: 500,
  display: 'inline-flex',
  alignItems: 'center',
  color: on ? 'var(--text-primary)' : 'var(--text-muted)',
  background: on ? 'var(--surface-3)' : 'transparent',
});
