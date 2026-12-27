// Books on Project Gutenberg that no Wikidata item links to (by P2034) - every Italian one, and the
// most read of the rest - looked up on Wikidata by their title (an exact label, in the book's
// language or English, of something with an author) and their author (the item's P50, whose name
// must match the catalog's author). The matches go to cache/matches.json; the dataset marks such a
// book's Wikidata link as matched by us (`wikidata_match: "title+author"`), not stated by Wikidata,
// so that anyone can check it.
//
//   docker run --rm -v $PWD:/w -w /w node:22 node tools/books/match.mjs [--most-read 6000]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCatalog, mainTitle, catalogAuthors, fold } from './catalog.mjs';

const CACHE = join(dirname(fileURLToPath(import.meta.url)), 'cache');
const UA = 'shelf-books-dataset/0.1 (an open-data game prototype; https://github.com/sirmmo)';
const linked = new Set(JSON.parse(readFileSync(join(CACHE, 'wikidata-base.json'), 'utf8')).map((b) => b.pg));
const rdf = JSON.parse(readFileSync(join(CACHE, 'rdf-index.json'), 'utf8'));
const MOST = Number(process.argv.includes('--most-read') ? process.argv[process.argv.indexOf('--most-read') + 1] : 6000);
const unlinked = readCatalog(join(CACHE, 'pg_catalog.csv')).filter((r) => r.type === 'Text' && !linked.has(r.id));
const read = unlinked.filter((r) => r.languages[0] !== 'it').sort((a, b) => (rdf[b.id]?.downloads || 0) - (rdf[a.id]?.downloads || 0)).slice(0, MOST);
const books = [...unlinked.filter((r) => r.languages[0] === 'it'), ...read];
console.log(`${books.length} ebooks without a Wikidata link to look up (${books.length - read.length} Italian)`);

const lit = (s) => JSON.stringify(s);
async function sparql(query) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://query.wikidata.org/sparql', {
      method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query }),
    });
    if (res.ok) return (await res.json()).results.bindings;
    if (attempt >= 4) throw new Error(`Wikidata: ${res.status}`);
    await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
}

// Each title as the catalog writes it, and in title case, and without a leading article.
const cap = (t) => t.replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(Of|The|And|In|On|A|An|To|For|At|By|With|From)(?=\s)/g, (m) => m.toLowerCase());
const variants = (t) => { const bare = t.replace(/^(The|A|An) /i, ''); return [...new Set([t, cap(t), t[0].toUpperCase() + t.slice(1), bare, cap(bare), bare[0].toUpperCase() + bare.slice(1)])]; };
const byTitle = new Map();
for (const b of books) {
  const t = mainTitle(b.title);
  if (t.length < 3) continue;
  const lang = /^[a-z]{2}$/.test(b.languages[0] || '') ? b.languages[0] : 'en';
  for (const v of variants(t)) for (const l of new Set([lang, 'en'])) {
    const k = `${l}|${v}`;
    if (!byTitle.has(k)) byTitle.set(k, []);
    byTitle.get(k).push(b);
  }
}
const keys = [...byTitle.keys()];
const found = [];
for (let i = 0; i < keys.length; i += 80) {
  const chunk = keys.slice(i, i + 80);
  const q = `SELECT ?t ?w ?a ?an ?anit WHERE {
    VALUES ?t { ${chunk.map((k) => { const [l, ...t] = k.split('|'); return `${lit(t.join('|'))}@${l}`; }).join(' ')} }
    ?w rdfs:label ?t ; wdt:P50 ?a .
    FILTER NOT EXISTS { ?w wdt:P31 wd:Q13442814 }
    OPTIONAL { ?a rdfs:label ?an FILTER(LANG(?an) = "en") }
    OPTIONAL { ?a rdfs:label ?anit FILTER(LANG(?anit) = "it") }
  }`;
  for (const r of await sparql(q)) {
    const t = r.t.value; const l = r.t['xml:lang'];
    const names = [r.an?.value, r.anit?.value].filter(Boolean).map(fold);
    for (const b of byTitle.get(`${l}|${t}`) || []) {
      const authors = catalogAuthors(b.authors).map((a) => fold(a.name));
      const surnames = catalogAuthors(b.authors).map((a) => fold(a.surname));
      const ok = names.some((n) => authors.includes(n) || surnames.some((s) => s.length > 2 && n.split(' ').includes(s)));
      if (ok) found.push({ pg: b.id, work: r.w.value.replace('http://www.wikidata.org/entity/', ''), author: r.a.value.replace('http://www.wikidata.org/entity/', ''), title: t, lang: b.languages[0] });
    }
  }
  if (i % 1600 === 0) console.log(`  ${i} of ${keys.length} titles, ${found.length} found`);
}
// One work per ebook. Where a title matched several, an edition (Q3331189) or a Wikisource text
// gives way to the work itself; if still more than one, the ebook is left out (ambiguous).
const per = new Map();
for (const f of found) { if (!per.has(f.pg)) per.set(f.pg, new Map()); per.get(f.pg).set(f.work, f); }
const many = [...new Set([...per.values()].filter((ws) => ws.size > 1).flatMap((ws) => [...ws.keys()]))];
const editions = new Set();
for (let i = 0; i < many.length; i += 200) {
  const rows = await sparql(`SELECT DISTINCT ?w WHERE { VALUES ?w { ${many.slice(i, i + 200).map((q) => `wd:${q}`).join(' ')} } { ?w wdt:P31/wdt:P279* wd:Q3331189 } UNION { ?w wdt:P629 [] } }`);
  for (const r of rows) editions.add(r.w.value.replace('http://www.wikidata.org/entity/', ''));
}
for (const [pg, ws] of per) if (ws.size > 1) for (const w of [...ws.keys()]) if (editions.has(w) && ws.size > 1) ws.delete(w);
const out = [...per].filter(([, ws]) => ws.size === 1).map(([, ws]) => [...ws.values()][0]);
// And the links made by hand (links.tsv).
for (const line of readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'links.tsv'), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [pg, work, what] = line.split('\t');
  const at = out.findIndex((m) => m.pg === pg);
  const m = { pg, work, author: null, title: what, match: 'manual' };
  if (at >= 0) out[at] = m; else out.push(m);
}
writeFileSync(join(CACHE, 'matches.json'), JSON.stringify(out, null, 1));
console.log(`matches.json: ${out.length} ebooks matched (${[...per].filter(([, ws]) => ws.size > 1).length} ambiguous, left out)`);
