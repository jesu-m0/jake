'use client';

import { createContext, useContext, useMemo } from 'react';
import { LANG_COOKIE, setCurrentLang, translate } from './i18n';

// The language comes from the server (app/layout.js reads the cookie or the
// browser's Accept-Language), so the first paint is already in it.
const Ctx = createContext({ lang: 'en', t: (s, v) => translate('en', s, v) });

export function I18nProvider({ lang, children }) {
  // Plain modules (coach.js, bots.js…) read the module-level language. Only on
  // the client: on the server, requests in different languages share it.
  if (typeof window !== 'undefined') setCurrentLang(lang);
  const value = useMemo(() => {
    const t = (s, v) => translate(lang, s, v);
    return { lang, t, tp: (n, one, many, v) => t(n === 1 ? one : many, { n, ...v }) };
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;

// Remembered for a year; a reload re-renders everything (texts already built
// by the coach included) in the new language.
export function setLang(lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
