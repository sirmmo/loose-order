#!/bin/sh
# Assembles the static site into a folder (default _site/): the page, its styles and scripts, the
# vendored engine, the game folder, the books, the fonts and the icon. Nothing is built; the
# folder can be served as it is (GitHub Pages, itch.io, any static host).
#   sh tools/assemble.sh [_site]
set -e
cd "$(dirname "$0")/.."
out=${1:-_site}
rm -rf "$out"
mkdir -p "$out/vendor/opencurator" "$out/data"
cp index.html style.css LICENSE "$out/"
cp -r js fonts icons game "$out/"
cp -r vendor/opencurator/src vendor/opencurator/LICENSE vendor/opencurator/VERSION "$out/vendor/opencurator/"
cp data/books.json "$out/data/"
touch "$out/.nojekyll"
echo "assembled $(find "$out" -type f | wc -l) files in $out"
