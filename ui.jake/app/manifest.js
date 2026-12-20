// The installed app's manifest: what makes «Añadir a pantalla de inicio» open
// Jake without the browser bar (iOS and Android) and lets Chrome offer to
// install it. Next serves it at /manifest.webmanifest and adds the <link>.
//
// Nothing to lose by installing it: games, puzzle progress and rating live on
// the server, under the hub account. Only the per-device choices (pieces,
// board, level…) start fresh, because an installed app has its own storage.
// No service worker on purpose: every screen needs the server (the engine, the
// puzzles), so offline there's nothing to show. The PNGs come from
// tools/gen-icons.sh. In the visitor's language, like the pages (app/layout.js).
import { cookies, headers } from 'next/headers';
import { LANG_COOKIE, pickLang, translate } from '@/lib/i18n';

export default function manifest() {
  const lang = pickLang(cookies().get(LANG_COOKIE)?.value, headers().get('accept-language'));
  return {
    id: '/',
    name: 'Jake',
    short_name: 'Jake',
    description: translate(lang, 'Tus partidas de chess.com, revisadas con Stockfish.'),
    lang,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
