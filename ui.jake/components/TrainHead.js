'use client';

import Link from 'next/link';
import { useT } from '@/lib/useI18n';
import { Icon } from './Icon';

// The head of every page under Entrenar (and Puzles): a way back to the hub
// above the title, since the tab bar only says «Entrenar».
export function TrainHead({ title, sub = null, children = null }) {
  const t = useT();
  return (
    <div className="page-head">
      <div>
        <Link href="/entrenar" className="crumb">
          <Icon name="chevron-left" size={14} /> {t('Entrenar')}
        </Link>
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
