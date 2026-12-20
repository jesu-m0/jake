// Checks the English dictionary (lib/i18n/en.js) against the code. No host node:
//
//   docker run --rm -v "$PWD":/app -w /app node:22-bookworm-slim node tools/check-i18n.mjs [--todo] [--unused]
//
// (from ui.jake/). By default it lists every t('…') / tp(n, '…', '…') whose
// Spanish text has no English entry, or whose {placeholders} differ, and exits
// 1 if there's any. --todo also lists Spanish-looking text that isn't wrapped
// in t() yet (a heuristic: expect some noise). --unused lists dictionary
// entries no t() uses (they may still be data translated at render time:
// bot lines, theme names… so it's a hint, not an error).

import { readFileSync, writeFileSync, rmSync, readdirSync, statSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = new Set(process.argv.slice(2));

// lib/i18n/*.js are ES modules that node would load as CommonJS: copy them to a
// temp folder as .mjs, imports included, and load en.mjs from there.
async function loadEn() {
  const dir = join(root, 'lib/i18n');
  const tmp = mkdtempSync(join(tmpdir(), 'i18n-'));
  try {
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
      const src = readFileSync(join(dir, f), 'utf8').replace(/from '\.\/([\w-]+)'/g, (m, n) => `from './${n}.mjs'`);
      writeFileSync(join(tmp, f.replace(/\.js$/, '.mjs')), src);
    }
    // The same key in two files with different English: the later file wins in
    // silence, so say it.
    const seen = {};
    for (const f of readdirSync(tmp).filter((f) => f.startsWith('en-'))) {
      for (const dict of Object.values(await import(pathToFileURL(join(tmp, f)).href))) {
        for (const [k, v] of Object.entries(dict)) {
          if (k in seen && seen[k][1] !== v) {
            console.log(`DOBLE  «${k}»: ${seen[k][0]} «${seen[k][1]}» · ${f.replace('.mjs', '.js')} «${v}»`);
            dupes++;
          }
          seen[k] = [f.replace('.mjs', '.js'), v];
        }
      }
    }
    return (await import(pathToFileURL(join(tmp, 'en.mjs')).href)).EN;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// The mascot gallery and its descriptions stay out of the open-source export
// (oss/export.sh): the mascots' names are characters, the rest is only shown there.
const SKIP = ['app/mascotas', 'components/mascots', 'components/Notes.js', 'lib/i18n', 'lib/i18n.js'];
function files(dir) {
  const out = [];
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (SKIP.some((s) => rel.startsWith(s))) continue;
    if (statSync(join(root, rel)).isDirectory()) out.push(...files(rel));
    else if (rel.endsWith('.js')) out.push(rel);
  }
  return out;
}

const STR = String.raw`(['"\x60])((?:\\.|(?!\1)[^\\])*)\1`;
const T_CALL = new RegExp(String.raw`\bt\(\s*${STR}`, 'g');
const TP_CALL = new RegExp(String.raw`\btp\(\s*[^,]+,\s*${STR}\s*,\s*${STR}`, 'g');
const unescape = (s) => s.replace(/\\(['"\x60\\])/g, '$1').replace(/\\n/g, '\n');
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

let dupes = 0;
const EN = await loadEn();
const used = new Set();
let missing = dupes;
const todo = [];
const SPANISH = /[áéíóúñ¿¡]|\b(de|del|la|las|el|los|que|tu|tus|en|con|sin|por|para|una|uno|más|aquí|esta|este|otra|otro|jugada|partida|pieza)\b/i;

for (const f of [...files('app'), ...files('components'), ...files('lib')]) {
  const src = readFileSync(join(root, f), 'utf8');
  const lines = src.split('\n');
  const lineOf = (i) => src.slice(0, i).split('\n').length;
  // A local `t` (a map callback's parameter, a timer…) hides the translator: a
  // t('…') inside it fails at runtime, not at build time.
  if (/import \{[^}]*\bt\b[^}]*\} from '@\/lib\/(i18n|useI18n)'|const t = useT\(\)|\{ (lang, )?t \} = useI18n/.test(src)) {
    for (const m of src.matchAll(/\(\s*t\s*[,)]|\bt\s*=>|\b(const|let|var)\s+t\s*=(?!\s*useT)|function\s*\w*\(\s*t\b|[{,]\s*t\s*[,}]\s*=/g)) {
      if (/\{ (lang, )?t \} = useI18n/.test(src.slice(m.index - 12, m.index + 30))) continue;
      console.log(`SOMBRA ${f}:${lineOf(m.index)}  «${m[0].trim()}» tapa a t()`);
      missing++;
    }
  }
  const keys = [];
  for (const m of src.matchAll(T_CALL)) keys.push([unescape(m[2]), m.index]);
  for (const m of src.matchAll(TP_CALL)) keys.push([unescape(m[2]), m.index], [unescape(m[4]), m.index]);
  for (const [k, i] of keys) {
    if (k.includes('${')) { console.log(`TEMPLATE ${f}:${lineOf(i)}  t() with \${…}: use {placeholders}`); missing++; continue; }
    used.add(k);
    if (!(k in EN)) { console.log(`FALTA  ${f}:${lineOf(i)}  «${k}»`); missing++; }
    else if (holes(k) !== holes(EN[k])) { console.log(`HUECOS ${f}:${lineOf(i)}  «${k}» → «${EN[k]}»`); missing++; }
  }
  if (args.has('--todo')) {
    lines.forEach((line, n) => {
      const code = line.replace(/\/\/.*$/, '');
      if (/^\s*(\*|\/\*|import )/.test(line)) return;
      for (const m of code.matchAll(/>([^<>{}]*[A-Za-zÁÉÍÓÚáéíóúñ]{3,}[^<>{}]*)</g)) {
        // JSX text is never data translated elsewhere: an entry in the dictionary doesn't excuse it.
        if (SPANISH.test(m[1]) || m[1].trim() in EN) todo.push(`${f}:${n + 1}  ${m[1].trim()}`);
      }
      // …and JSX text glued to an expression: «>Derrota al jefe de {x}» or «{x} para entrar.<».
      for (const m of code.matchAll(/(?:>([^<>{}]*[A-Za-zÁÉÍÓÚáéíóúñ]{3,}[^<>{}]*)\{|\}([^<>{}]*[A-Za-zÁÉÍÓÚáéíóúñ]{3,}[^<>{}]*)<\/)/g)) {
        const txt = (m[1] ?? m[2]).trim();
        const quotes = (code.slice(0, m.index).match(/['`]/g) || []).length;
        if (quotes % 2 === 0 && !/['`]/.test(txt) && SPANISH.test(txt)) todo.push(`${f}:${n + 1}  ${txt}`);
      }
      for (const m of code.matchAll(new RegExp(STR, 'g'))) {
        const s = unescape(m[2]);
        const before = code.slice(0, m.index);
        // A JSX attribute (title="…") is shown as is, like JSX text.
        const attr = /\s[\w-]+=$/.test(before) && m[1] === '"';
        if (attr && s in EN) { todo.push(`${f}:${n + 1}  ${s.slice(0, 90)}`); continue; }
        if (s.length < 3 || !SPANISH.test(s) || s in EN || /^[\w.-]+$/.test(s) && !/[áéíóúñ]/.test(s)) continue;
        if (/\bt\(\s*$|\btp\([^)]*$/.test(before)) continue;
        todo.push(`${f}:${n + 1}  ${s.slice(0, 90)}`);
      }
    });
  }
}

if (args.has('--todo')) {
  console.log(`\n— sin t() todavía (${todo.length}) —`);
  for (const l of todo) console.log(l);
}
if (args.has('--unused')) {
  const un = Object.keys(EN).filter((k) => !used.has(k));
  console.log(`\n— en el diccionario sin t() literal (${un.length}) —`);
  for (const k of un) console.log(`«${k}»`);
}
console.log(`\n${Object.keys(EN).length} entradas · ${used.size} textos con t() · ${missing} problemas`);
process.exit(missing ? 1 : 0);
