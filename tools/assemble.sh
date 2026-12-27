#!/bin/sh
# Assembles the static site into a folder (default _site/): the page, its styles and scripts, the
# vendored engine, the game folder, the books, the fonts and the icon. Nothing is built; the
# folder can be served as it is (GitHub Pages, itch.io, any static host). Every path in it is
# relative, so it works under any base path: the site is https://ingmmo.com/loose-order/ (GitHub
# Pages for sirmmo/loose-order, under the custom domain), base path /loose-order/
# (tests/build.test.mjs checks; tests/play/serve.mjs serves it so for the play-through).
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
