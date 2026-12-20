'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { TrainHead } from '@/components/TrainHead';
import { Mistakes } from '@/components/TrainerModes';
import { t } from '@/lib/i18n';

// ?fase=apertura opens on the opening's mistakes (the hub links there).
function Errores() {
  const params = useSearchParams();
  return <Mistakes initialPhase={params.get('fase') === 'apertura' ? 'opening' : 'all'} />;
}

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <TrainHead title={t('Mis errores')} sub={t('Los momentos en que se te escapó algo en tus partidas: encuéntralo ahora.')} />
        <Suspense fallback={<div className="center-pad"><div className="spinner" /></div>}>
          <Errores />
        </Suspense>
      </div>
    </RequireAuth>
  );
}
