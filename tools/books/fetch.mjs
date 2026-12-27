// Fetches the raw sources of the books dataset into tools/books/cache/ (not committed):
//
//   pg_catalog.csv       Project Gutenberg's catalog (its data "are granted to the public domain",
//                        gutenberg.org/policy/robot_access.html), the file the site offers for tools
//   rdf-files.tar.bz2    the same catalog as RDF, for each ebook's size and download count
//   wikidata-*.json      Wikidata (CC0): every item with a Project Gutenberg ebook ID (P2034), and
//                        for it (or the work it is an edition of) the author, first publication,
//                        genre, main subject, language, country of origin, series, pages, sitelinks
//
//   docker run --rm -v $PWD:/w -w /w node:22 node tools/books/fetch.mjs [--only gutenberg|wikidata] [--refresh]
//   docker run --rm -v $PWD:/w -w /w node:22 node tools/books/rdf.mjs
//   docker run --rm -v $PWD:/w -w /w node:22 node tools/books/match.mjs
//   docker run --rm -v $PWD:/w -w /w node:22 node tools/books/fetch.mjs --only wikidata   (again, for the matches)
//
// Gutenberg's two files are downloaded once each, as its robot policy asks (no crawling of the
// site). If the host's CA store is too old for gutenberg.org's certificate chain, pass a newer
// bundle: NODE_EXTRA_CA_CERTS=cacert.pem.
import { existsSync, mkdirSync, writeFileSync, readFileSync, createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, 'cache');
mkdirSync(CACHE, { recursive: true });
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const UA = 'shelf-books-dataset/0.1 (an open-data game prototype; https://github.com/sirmmo)';

async function download(url, file) {
  const to = join(CACHE, file);
  if (existsSync(to)) { console.log(`${file}: cached`); return; }
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(to));
  console.log(`${file}: downloaded`);
}

async function sparql(query) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://query.wikidata.org/sparql', {
      method: 'POST',
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ query }),
    });
    if (res.ok) return (await res.json()).results.bindings;
    if (attempt >= 4) throw new Error(`Wikidata: ${res.status} ${await res.text().then((t) => t.slice(0, 300))}`);
    await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
}

const v = (b, k) => (b[k] ? b[k].value : null);
const qid = (uri) => (uri ? uri.replace('http://www.wikidata.org/entity/', '') : null);

// Every item with a Gutenberg ebook number, the work it is an edition of (if any), and sitelinks.
const BASE = `SELECT ?item ?pg ?work ?links ?wlinks ?class WHERE {
  ?item wdt:P2034 ?pg .
  OPTIONAL { ?item wdt:P31 ?class }
  OPTIONAL { ?item wdt:P629 ?work . OPTIONAL { ?work wikibase:sitelinks ?wlinks } }
  ?item wikibase:sitelinks ?links .
}`;

// Batched by entity (an item with an ebook number, or the work it is an edition of): a VALUES
// list of a few hundred QIDs per query, which the query service answers well within its limits.
const values = (ids) => ids.map((q) => `wd:${q}`).join(' ');
// A property with labels in English and Italian.
const PROP = (p) => (ids) => `SELECT ?e ?v ?en ?it WHERE {
  VALUES ?e { ${values(ids)} }
  ?e wdt:${p} ?v .
  OPTIONAL { ?v rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?v rdfs:label ?it FILTER(LANG(?it) = "it") }
}`;
// A plain value (a date, a number, a string).
const VALUE = (p) => (ids) => `SELECT ?e ?v WHERE { VALUES ?e { ${values(ids)} } ?e wdt:${p} ?v . }`;
// Titles and labels.
const TITLES = (ids) => `SELECT ?e ?title ?en ?it WHERE {
  VALUES ?e { ${values(ids)} }
  OPTIONAL { ?e wdt:P1476 ?title }
  OPTIONAL { ?e rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?e rdfs:label ?it FILTER(LANG(?it) = "it") }
}`;
// The authors, with their family names, lifetimes and citizenships.
const AUTHORS = (ids) => `SELECT ?e ?en ?it ?family ?born ?died ?country WHERE {
  VALUES ?e { ${values(ids)} }
  OPTIONAL { ?e rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?e rdfs:label ?it FILTER(LANG(?it) = "it") }
  OPTIONAL { ?e wdt:P734/rdfs:label ?family FILTER(LANG(?family) = "en" || LANG(?family) = "mul") }
  OPTIONAL { ?e wdt:P569 ?born }
  OPTIONAL { ?e wdt:P570 ?died }
  OPTIONAL { ?e wdt:P27 ?country }
}`;

const tidy = (rows) => rows.map((b) => Object.fromEntries(Object.keys(b).map((k) => [k, b[k].type === 'uri' ? qid(v(b, k)) : v(b, k)])));
/** Every property the dataset reads, for these entities; then their authors. */
async function props(prefix, entities) {
  await batched(`${prefix}titles`, entities, TITLES);
  const author = await batched(`${prefix}author`, entities, PROP('P50'));
  for (const [name, p] of [['genre', 'P136'], ['subject', 'P921'], ['language', 'P407'], ['original', 'P364'], ['country', 'P495'], ['series', 'P179'], ['form', 'P7937']]) await batched(prefix + name, entities, PROP(p));
  for (const [name, p] of [['published', 'P577'], ['inception', 'P571'], ['pages', 'P1104']]) await batched(prefix + name, entities, VALUE(p));
  await batched(`${prefix}authors`, [...new Set(author.map((r) => r.v).filter(isQ))].sort(), AUTHORS, 200);
}
const isQ = (x) => /^Q\d+$/.test(x || '');

async function batched(name, ids, make, size = 300) {
  const file = join(CACHE, `wikidata-${name}.json`);
  if (existsSync(file) && !process.argv.includes('--refresh')) { console.log(`wikidata-${name}.json: cached`); return JSON.parse(readFileSync(file, 'utf8')); }
  const out = [];
  for (let i = 0; i < ids.length; i += size) out.push(...tidy(await sparql(make(ids.slice(i, i + size)))));
  writeFileSync(file, JSON.stringify(out));
  console.log(`wikidata-${name}.json: ${out.length} rows`);
  return out;
}

if (!only || only === 'gutenberg') {
  await download('https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv', 'pg_catalog.csv');
  await download('https://www.gutenberg.org/cache/epub/feeds/rdf-files.tar.bz2', 'rdf-files.tar.bz2');
}
if (!only || only === 'wikidata') {
  const baseFile = join(CACHE, 'wikidata-base.json');
  let base;
  if (existsSync(baseFile) && !process.argv.includes('--refresh')) base = JSON.parse(readFileSync(baseFile, 'utf8'));
  else { base = tidy(await sparql(BASE)); writeFileSync(baseFile, JSON.stringify(base)); }
  console.log(`wikidata-base.json: ${base.length} rows`);
  const entities = [...new Set(base.flatMap((b) => [b.item, b.work]).filter(isQ))].sort();
  await props('', entities);
  // The books matched by title and author (tools/books/match.mjs), once matched.
  const matches = join(CACHE, 'matches.json');
  if (existsSync(matches)) await props('m-', [...new Set(JSON.parse(readFileSync(matches, 'utf8')).map((m) => m.work))].sort());
  // The labels of every country seen (of origin, or an author's citizenship), to gather them by name.
  const countries = new Set();
  for (const pre of ['', 'm-']) {
    for (const f of [`wikidata-${pre}country.json`, `wikidata-${pre}authors.json`]) {
      if (!existsSync(join(CACHE, f))) continue;
      for (const r of JSON.parse(readFileSync(join(CACHE, f), 'utf8'))) { const q = r.v && f.includes('country') ? r.v : r.country; if (isQ(q)) countries.add(q); }
    }
  }
  await batched('country-labels', [...countries].sort(), TITLES);
  writeFileSync(join(CACHE, 'wikidata-fetched.txt'), `${new Date().toISOString()}\n`);
}
