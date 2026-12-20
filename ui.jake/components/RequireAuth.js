'use client';

import { useEffect } from 'react';
import { useAuth, loginUrl } from '@/lib/auth';
import { useT } from '@/lib/useI18n';

// Gate for the app. Anonymous visitors are sent to sign in where the API says
// (`login` on its 401) and bounced back here; with nowhere to send them, they
// get a notice instead. A signed-in user who may not use Jake sees a
// "no access" notice instead of a redirect loop.
export function RequireAuth({ children }) {
  const { status, login } = useAuth();
  const t = useT();

  useEffect(() => {
    if (status === 'anon' && login) window.location.href = loginUrl(login);
  }, [status, login]);

  if (status === 'forbidden') {
    return (
      <Notice title={t('No tienes acceso a Jake')} text={t('Tu cuenta no tiene permiso para esta app.')} />
    );
  }

  if (status === 'anon' && !login) {
    return (
      <Notice title={t('No sé quién eres')} text={t('El servidor no ha recibido tu usuario. Si Jake va detrás de un proxy con login, entra por él.')} />
    );
  }

  if (status !== 'authed') {
    return (
      <div style={centerScreen}>
        <div className="spinner" />
        <span style={{ color: 'var(--text-muted)' }}>{t('Cargando…')}</span>
      </div>
    );
  }

  return children;
}

function Notice({ title, text }) {
  return (
    <div style={centerScreen}>
      <div style={{ textAlign: 'center', maxWidth: 360, padding: 24 }}>
        <h1 style={{ fontSize: 20 }}>{title}</h1>
        <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>{text}</p>
      </div>
    </div>
  );
}

const centerScreen = {
  minHeight: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
};
