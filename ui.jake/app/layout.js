import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { cookies, headers } from 'next/headers';
import { Providers } from './providers';
import { LANG_COOKIE, pickLang, translate } from '@/lib/i18n';
import { BOARD_KEY, boardCss } from '@/lib/boardThemes';
import './globals.css';

// Geist (self-hosted by the geist package, no layout shift), wired into the
// design tokens --font-sans / --font-mono in globals.css.

// Installed on a phone (app/manifest.js): the status bar is plain 'black', not
// 'black-translucent'. Translucent paints the page under the clock, and then
// the top bar and the sticky boards of the review and Jugar would each need
// their own safe-area padding; with 'black' the page starts below it and the
// bar is the same near-black as the app.
// The language of this request: the one chosen in the menu (cookie), else the
// browser's. Reading them makes every page render per request, which this app
// does anyway (everything is behind /me).
function requestLang() {
  return pickLang(cookies().get(LANG_COOKIE)?.value, headers().get('accept-language'));
}

export function generateMetadata() {
  const lang = requestLang();
  return {
    title: 'Jake',
    description: translate(lang, 'Tus partidas de chess.com, revisadas con Stockfish.'),
    appleWebApp: { capable: true, title: 'Jake', statusBarStyle: 'black' },
    other: { 'mobile-web-app-capable': 'yes' },
  };
}

export const viewport = {
  themeColor: '#0a0a0a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// The board theme lives in localStorage (user menu → Tablero y piezas). Applied
// before the first paint so the board never flashes the default colors; the
// rules for every theme come from lib/boardThemes.js.
// First, settings saved under the app's old name ('jaque.' / 'jaque-' keys) are
// copied to the new ones, once, before anything reads them.
const migrate = `for(var i=0,k,n;i<localStorage.length;i++){k=localStorage.key(i);if(/^jaque[.-]/.test(k)){n='jake'+k.slice(5);if(localStorage.getItem(n)===null)localStorage.setItem(n,localStorage.getItem(k))}}`;
const boardTheme = `try{${migrate};var t=localStorage.getItem('${BOARD_KEY}');if(t)document.documentElement.dataset.board=t}catch(e){}`;

export default function RootLayout({ children }) {
  const lang = requestLang();
  return (
    <html lang={lang} className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: boardCss() }} />
        <script dangerouslySetInnerHTML={{ __html: boardTheme }} />
      </head>
      <body>
        <Providers lang={lang}>{children}</Providers>
      </body>
    </html>
  );
}
