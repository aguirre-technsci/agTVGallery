#!/usr/bin/env bash
# Gera dist/agTVGallery.wgt (zip com config.xml na raiz do pacote).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist
rm -f dist/agTVGallery.wgt
( cd src && zip -qr ../dist/agTVGallery.wgt . -x '.*' )
echo "Gerado: dist/agTVGallery.wgt"
unzip -l dist/agTVGallery.wgt | tail -1
