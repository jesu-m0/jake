'use client';

import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { TrainHead } from '@/components/TrainHead';
import { Rush } from '@/components/TrainerModes';
import { t } from '@/lib/i18n';

export default function Page() {
  return (
    <RequireAuth>
      <AppHeader />
      <div className="shell">
        <TrainHead title="Rush" sub={t('Tus propios errores contra el reloj: 3 minutos, 3 vidas.')} />
        <Rush />
      </div>
    </RequireAuth>
  );
}
