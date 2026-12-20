'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/useI18n';
import { BrandMark } from './Icon';

// Onboarding: connect the signed-in account to a chess.com username. The backend
// validates it against the public chess.com API and persists it per hub user, so
// it survives devices and sessions. Linking kicks off the first sync + analysis.
export function LinkAccount({ onLinked }) {
  const { setProfile } = useAuth();
  const t = useT();
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!username.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const p = await api('/profile', { method: 'PUT', body: { username: username.trim() } });
      setProfile({ linked: true, username: p.username });
      onLinked?.(p);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 420, margin: '8vh auto 0', padding: 28 }}>
      <BrandMark size={40} />
      <h1 style={{ fontSize: 20, fontWeight: 650, letterSpacing: '-0.02em', marginTop: 16 }}>{t('Conecta tu cuenta de chess.com')}</h1>
      <p className="secondary" style={{ marginTop: 6, fontSize: 13.5 }}>
        {t('Solo tu nombre de usuario: nada de contraseñas ni Pro. Jake descarga tus partidas y las revisa con Stockfish en el servidor de casa.')}
      </p>
      <form onSubmit={submit} style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input
          className="input"
          placeholder={t('Usuario de chess.com')}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoFocus
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button className="btn btn-primary btn-lg" disabled={busy || !username.trim()}>
          {busy ? t('Comprobando…') : t('Conectar')}
        </button>
      </form>
      {error && <p style={{ color: 'var(--class-blunder)', marginTop: 12, fontSize: 13.5 }}>{error}</p>}
    </div>
  );
}
