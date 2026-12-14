#!/usr/bin/env bash
# Copia o mapa (index.html, css, js) para dentro do app
# e troca o Three.js da internet pela cópia local, para abrir sem internet.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/.." && pwd)"
DESTINO="$AQUI/mapa/src/main/assets/www"
rm -rf "$DESTINO"
mkdir -p "$DESTINO"
cp "$RAIZ/index.html" "$DESTINO/"
cp -r "$RAIZ/css" "$RAIZ/js" "$DESTINO/"
cp "$AQUI/vendor/three.min.js" "$DESTINO/js/three.min.js"
sed -i 's#https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js#js/three.min.js#' "$DESTINO/index.html"
if grep -q 'cdnjs.cloudflare.com' "$DESTINO/index.html"; then
  echo "O index.html ainda aponta para a internet; confira o endereço do Three.js." >&2
  exit 1
fi
echo "Mapa copiado para $DESTINO"
