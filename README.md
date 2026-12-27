# Ordine sparso / Loose Order

**Play: https://ingmmo.com/loose-order/** (English and Italian)

A cozy game about putting things in order. Boxes of real old books arrive at a little bookshop
corner, a day at a time; you unpack them onto the shelves in whatever order and groups you like, and
the shop notices what you made: a run of Dickens, sea stories together, spines fading from blue to
green, the years from 1850 to 1899, a staircase of heights, stripes, a mirror. Each is a *harmony*:
it glows, chimes softly and goes into your notebook. There is no clock, no wrong answer and no way
to lose. At the end of a day, a photo of your library (PNG) and a link that opens the same library
for anyone (the shop's seed and every move).

*In ordine sparso* is Italian for "in no set order": whatever order you choose counts. The game is
**Ordine sparso** in Italian and **Loose Order** in English.

It is a game on [OpenCurator](https://github.com/sirmmo/opencurator) (the engine of
[Wunderkammer](https://ingmmo.com/wunderkammer/)), in its **shelf mode** (branch `shelf` of
OpenCurator, now merged into its main; vendored here in `vendor/opencurator/`): the rules, the arrangement scorer, the boxes,
visitors, rewards and saves are the engine's, configured by `game/`; this repository has the page,
the books, the spines, and their tests.

## The books

2,400-odd real books in the public domain in the USA: titles and ebook numbers from Project
Gutenberg's catalog (its catalog data "are granted to the public domain"), facts from Wikidata (CC0),
97 in Italian and about a hundred more from Italy. Every book keeps its links:
its page on gutenberg.org (to read it free) and its Wikidata item. No ebook text is included, no
photo of a real book: every **spine is drawn by the game** from the book's data (`js/spine-model.js`,
`js/spine-svg.js`): the cloth's colour from a palette for its kind and a hash of its number, its
height from its form and age, its thickness from the length of its text, its binding from the year
it first came out (calf with raised bands, lettering pieces, Victorian gilt, decorated cloth, plain
modern cloth), its lettering read top to bottom for English books and bottom to top for the rest,
as on real European spines. A long title wraps onto two lines along the spine (three on a wide
one) or is lettered smaller, down to a readable least size; only beyond that is it shortened, at a
word, with an ellipsis. The book's card always shows the whole title.

Two books whose titles use the term of their time for Black Americans, *Negro Poets and Their
Poems* (an anthology of Black American poets gathered by Robert T. Kerlin, 1923) and *On Being
Negro in America* (J. Saunders Redding, 1951), are on the shelves with a short note on their card,
in English and Italian; six other titles with slurs stay out. See [DATA.md](DATA.md).

## Play

```sh
python3 -m http.server 8841 --bind 127.0.0.1     # then http://127.0.0.1:8841/
```

Desktop: drag books (and bookends, and gifts) from the box onto the shelves, between books, back
into the box; hover a book for its card. Phone: tap a book, then tap where it goes (dragging works
too). Settings (all switchable): English or Italian, sounds, sparkles, harmony names under the
shelves, the harmony number, the glow where a book would make a harmony, the guide line; and, for a
new shop, visitors with wishes, gifts for harmony, and which books arrive (every book, Italian books,
seas and adventures, long nights, poems and plays).

## Layout

| | |
|---|---|
| `index.html`, `style.css`, `js/main.js` | the page: title, bookcase, box, bookends and things, visitor, notebook, card, photo, sharing |
| `js/spine-model.js`, `js/spine-svg.js`, `js/decor-svg.js` | the spines (model and drawing) and the decorations' art |
| `js/photo.js`, `js/share.js`, `js/sound.js`, `js/i18n.js` | the PNG photo, share codes, soft Web Audio sounds, English and Italian |
| `game/` | the game folder: `game.toml` (facets, keys, shelves, boxes, decorations, rewards, visitors, collections, harmonies), `params.toml` (every number) |
| `data/books.json` | the books, built by `tools/books/` |
| `tools/books/` | the dataset builder: `fetch.mjs`, `rdf.mjs`, `match.mjs`, `build.mjs`, `vocab.mjs`, `catalog.mjs`, `links.tsv` |
| `vendor/opencurator/` | the engine, copied by `tools/vendor-opencurator.sh` (version and commit in `VERSION`) |
| `tests/` | node tests (the data, the game folder, the scorer on real books, determinism, the spines' lettering, the static site) and `tests/play/playthrough.mjs` (Playwright; `tests/play/serve.mjs` serves a folder under a base path) |
| `.github/workflows/pages.yml` | tests, the play-through on the assembled site at `/loose-order/`, and the deploy to GitHub Pages |
| `fonts/` | IM Fell English, Bodoni Moda, Cormorant Garamond, Barlow Condensed (the spines' letterings), Spectral, Caveat: SIL OFL (`fonts/OFL.txt`) |

## Develop

Node 22 (the host's node is too old: use `docker run --rm -v $PWD:/w -w /w node:22 ...`).

```sh
npm test                                   # the data, the game, the scorer on real books, replays
npm run check                              # the game folder loads
node tools/books/fetch.mjs && node tools/books/rdf.mjs && node tools/books/match.mjs && \
  node tools/books/fetch.mjs --only wikidata && node tools/books/build.mjs     # rebuild the books
sh tools/vendor-opencurator.sh ../opencurator   # copy the engine again
sh tools/assemble.sh _site                 # the static site
# the play-through (desktop and phone, English and Italian), with a server on 8841:
docker run --rm --network host -v $PWD:/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble \
  sh -c 'npm i --no-save playwright@1.49.1 >/dev/null && node tests/play/playthrough.mjs'
# ... or on the assembled site under the site's base path, as the Pages workflow does:
docker run --rm --network host -v $PWD:/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble \
  sh -c 'npm i --no-save playwright@1.49.1 >/dev/null && sh tools/assemble.sh _site && \
    (node tests/play/serve.mjs _site 8841 /loose-order/ & sleep 1; \
     URL=http://127.0.0.1:8841/loose-order/ node tests/play/playthrough.mjs)'
```

## Publishing

The site is GitHub Pages for [sirmmo/loose-order](https://github.com/sirmmo/loose-order), under the
custom domain of the user's Pages site, at **https://ingmmo.com/loose-order/** (base path
`/loose-order/`). `.github/workflows/pages.yml` runs on every push to `main`: the node tests and the
game folder's check, the Playwright play-through on the assembled site served at `/loose-order/`,
then `tools/assemble.sh _site` and the deploy. Every path in the site is relative, so nothing
depends on the base path (`tests/build.test.mjs` checks). Settings → Pages → Source: *GitHub
Actions*.

## Licence

GPL-3.0-or-later (`LICENSE`), like OpenCurator. The books' data: CC0 (Wikidata) and public domain
(Project Gutenberg's catalog); the spines and the decorations' art are the game's own, CC0. Project
Gutenberg is a registered trademark of the Project Gutenberg Literary Archive Foundation; this game is
not affiliated with it, does not use its name as a product name, and links to its pages without
copying ebooks.
