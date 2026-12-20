'use client';

import dynamic from 'next/dynamic';
import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider } from '@/lib/useI18n';

// The «Notas» layer (components/Notes.js) is its own chunk: only accounts that
// get it (`notes` in /me, admin by default) ever download it.
const NotesLayer = dynamic(() => import('@/components/Notes'), { ssr: false });

function NotesGate() {
  const { notes } = useAuth();
  return notes ? <NotesLayer /> : null;
}

export function Providers({ lang, children }) {
  return (
    <I18nProvider lang={lang}>
      <AuthProvider>
        {children}
        <NotesGate />
      </AuthProvider>
    </I18nProvider>
  );
}
