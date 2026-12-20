// The interface in English and Spanish. Spanish is the source: every text is
// written in Spanish in the code and wrapped in t(), and lib/i18n/en.js maps
// it to English (gettext style: the Spanish text IS the key). So a text with
// no English entry yet still shows, in Spanish, instead of a blank or a key.
// tools/check-i18n.mjs lists what's missing.
//
// Rules, for whoever adds a text:
//   · Numbers and names go in as {placeholders}, never glued with + or `${}`:
//     word order changes between languages. t('Hace {n} min', { n }).
//   · Singular/plural: tp(n, 'una partida', '{n} partidas'), two keys.
//   · Never split a sentence across JSX elements to bold a part of it: in the
//     other language that part lands somewhere else.
//   · Chess terms follow chess.com's English UI (Blunder, Mistake,
//     Inaccuracy, Best, Brilliant, Great move, Book, Miss).
//
// Pure, no React: pages use useT() from lib/useI18n.js (bound to the request's
// language, safe during server rendering); plain modules that build sentences
// on the client (coach.js, bots.js…) import t from here, which follows the
// language the provider set.

import { EN } from './i18n/en';

export const LANGS = ['en', 'es'];
// Each in its own language: that's how someone who can't read the current
// one finds theirs.
export const LANG_NAMES = { en: 'English', es: 'Español' };
export const LANG_COOKIE = 'jake-lang';
const LOCALES = { en: 'en-GB', es: 'es-ES' };
const DICT = { en: EN, es: null };

// Chosen in the menu (cookie), else the browser's first language we speak,
// else English.
export function pickLang(cookie, acceptLanguage) {
  if (LANGS.includes(cookie)) return cookie;
  for (const part of String(acceptLanguage || '').split(',')) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (LANGS.includes(code)) return code;
  }
  return 'en';
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

export function translate(lang, s, vars) {
  if (typeof s !== 'string') return s;
  const d = DICT[lang];
  return fill((d && d[s]) || s, vars);
}

let current = 'en';
export const setCurrentLang = (lang) => { current = lang; };
export const currentLang = () => current;
export const t = (s, vars) => translate(current, s, vars);
export const tp = (n, one, many, vars) => t(n === 1 ? one : many, { n, ...vars });
// For Intl (dates, numbers).
// "a, b y c" / "a, b and c".
export const joinAnd = (parts) =>
  parts.length > 1 ? t('{a} y {b}', { a: parts.slice(0, -1).join(', '), b: parts[parts.length - 1] }) : parts[0];
export const localeOf = (lang = current) => LOCALES[lang] || 'en-GB';

// A table of Spanish labels (CLASS_META, TIME_CLASS…) whose strings come out
// translated on every read, nested objects included: the dozens of places that
// read them need no change. Strings with no entry (symbols, CSS variables)
// come out as they are.
export function tmap(obj) {
  return new Proxy(obj, {
    get(o, k) {
      const v = o[k];
      if (typeof v === 'string') return t(v);
      return v && typeof v === 'object' ? tmap(v) : v;
    },
  });
}
