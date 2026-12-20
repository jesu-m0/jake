'use client';

import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { TrainHead } from '@/components/TrainHead';
import { Endgames } from '@/components/TrainerModes';
import { t } from '@/lib/i18n';

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <TrainHead title={t('Finales')} sub={t('Los finales que hay que saber, contra el motor a tope.')} />
        <Endgames />
      </div>
    </RequireAuth>
  );
}
