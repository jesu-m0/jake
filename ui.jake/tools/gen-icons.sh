#!/usr/bin/env bash
# Genera los PNG de "Añadir a pantalla de inicio": app/apple-icon.png (iOS; Next
# mete el <link rel="apple-touch-icon"> solo) y los del manifest (Android) en
# public/icons/. Corre en Docker (alpine + rsvg-convert): no hay node ni
# librsvg en el host. La salida se commitea tal cual.
#
#   tools/gen-icons.sh
#
# Por qué PNG y no app/icon.svg: iOS NO acepta SVG como apple-touch-icon. Sin un
# PNG, la pantalla de inicio pone una captura en miniatura de la página.
#
# El dibujo y los colores son los de app/icon.svg (el peón verde). A sangre, sin
# esquinas redondas, para iOS y el "maskable" de Android, que ponen las suyas;
# en el maskable el peón va un poco más pequeño para caber en su zona segura
# (círculo del 80 %).
set -euo pipefail
cd "$(dirname "$0")/.."

svg() { # $1 = radio de las esquinas (0 = a sangre) · $2 = escala del peón
  cat <<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="$1" fill="#0F1310"/>
  <g fill="#81B64C" transform="translate(32 32) scale($2) translate(-32 -32)">
    <circle cx="32" cy="19" r="8.5"/>
    <path d="M27 27.5h10l4.5 17h-19z"/>
    <rect x="17" y="47" width="30" height="6.5" rx="3.25"/>
  </g>
</svg>
SVG
}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
svg 0 1 > "$tmp/full.svg"
svg 0 0.82 > "$tmp/maskable.svg"
svg 14 1 > "$tmp/round.svg"   # el mismo redondeo que app/icon.svg

mkdir -p public/icons
docker run --rm -e OWNER="$(id -u):$(id -g)" -v "$tmp":/in:ro -v "$PWD/public/icons":/out -v "$PWD/app":/app alpine sh -c '
  apk add --no-cache rsvg-convert >/dev/null 2>&1 || apk add --no-cache librsvg >/dev/null
  rsvg-convert -w 180 -h 180 /in/full.svg     -o /app/apple-icon.png
  chown "$OWNER" /app/apple-icon.png
  rsvg-convert -w 512 -h 512 /in/maskable.svg -o /out/icon-maskable-512.png
  rsvg-convert -w 192 -h 192 /in/round.svg    -o /out/icon-192.png
  rsvg-convert -w 512 -h 512 /in/round.svg    -o /out/icon-512.png
  chown "$OWNER" /out/*.png
'
ls -l app/apple-icon.png public/icons
