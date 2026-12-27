// Builds data/books.json, the game's books, from the sources fetched into tools/books/cache/
// (fetch.mjs, rdf.mjs, match.mjs): Project Gutenberg's catalog (public domain) joined to
// Wikidata (CC0) by the ebook number (P2034), or for Italian books by title and author. For each
// book: the edition's title and language, its authors, the year the work was first published, a
// few friendly kinds (from the Library of Congress subjects, Gutenberg's bookshelves and
// Wikidata's genres), its form, century, country and series; and its spine, drawn by
// js/spine-model.js from all that. Every book keeps its ebook number and its Wikidata item.
//
//   docker run --rm -v $PWD:/w -w /w node:22 node tools/books/build.mjs [--books 2400]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCatalog, mainTitle, catalogAuthors, fold } from './catalog.mjs';
import { GENRES, FORMS, CENTURIES, centuryOf, LANGUAGES, COUNTRY_RULES, COUNTRIES, COLOURS, EXCLUDE_SHELVES, EXCLUDE_SUBJECTS, EXCLUDE_TITLE, KEPT_TITLES } from './vocab.mjs';
import { spineFor } from '../../js/spine-model.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, 'cache');
const OUT = join(HERE, '../../data/books.json');
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const TARGET = Number(arg('--books', 2400));
const PER_AUTHOR = 12;
const json = (f) => JSON.parse(readFileSync(join(CACHE, f), 'utf8'));
const maybe = (f) => (existsSync(join(CACHE, f)) ? json(f) : []);

// --- the sources ---------------------------------------------------------------------------------
const catalog = new Map(readCatalog(join(CACHE, 'pg_catalog.csv')).map((r) => [r.id, r]));
const rdf = json('rdf-index.json');
const base = json('wikidata-base.json');
const italian = maybe('matches.json');
const props = {};
for (const name of ['titles', 'author', 'genre', 'subject', 'language', 'country', 'series', 'form', 'published', 'inception', 'pages', 'authors']) {
  props[name] = new Map();
  for (const r of [...maybe(`wikidata-${name}.json`), ...maybe(`wikidata-m-${name}.json`)]) {
    if (!props[name].has(r.e)) props[name].set(r.e, []);
    props[name].get(r.e).push(r);
  }
}
const countryLabel = new Map(maybe('wikidata-country-labels.json').map((r) => [r.e, r.en || '']));
const fetched = existsSync(join(CACHE, 'wikidata-fetched.txt')) ? readFileSync(join(CACHE, 'wikidata-fetched.txt'), 'utf8').trim() : null;

/** The values of a property for the first entity of a chain (the work, then the edition) that has any. */
const first = (name, chain) => { for (const e of chain) { const v = props[name].get(e); if (v?.length) return v; } return []; };
const all = (name, chain) => chain.flatMap((e) => props[name].get(e) || []);
const yearOf = (v) => { const m = /^(-?)(\d{1,4})-/.exec(String(v || '')); return m ? Number(m[1] + m[2]) : null; };
const minYear = (rows) => { const ys = rows.map((r) => yearOf(r.v)).filter((y) => y !== null); return ys.length ? Math.min(...ys) : null; };

// --- the candidates: one per ebook ----------------------------------------------------------------
const chains = new Map();   // pg -> { chain: [work, item], qid, match, links }
for (const b of base) {
  if (!/^Q\d+$/.test(b.item)) continue;
  const work = /^Q\d+$/.test(b.work || '') ? b.work : null;
  const c = chains.get(b.pg) || { chain: [], qid: work || b.item, match: 'stated', links: 0 };
  for (const e of [work, b.item]) if (e && !c.chain.includes(e)) c.chain.push(e);
  c.links = Math.max(c.links, Number(b.links || 0), Number(b.wlinks || 0));
  chains.set(b.pg, c);
}
for (const m of italian) if (!chains.has(m.pg) || m.match === 'manual') chains.set(m.pg, { chain: [m.work], qid: m.work, match: m.match || 'title+author', links: 0 });

/** Each kind's words as one pattern, each word matched from the start of a word. */
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORDS = new Map(GENRES.map((g) => [g.id, new RegExp(`(^|[^a-z])(${g.words.map(esc).join('|')})`)]));
/**
 * The form: what Wikidata says first (a novel, a play, a poem, a collection of stories), else the
 * catalog's subjects.
 */
function formOf(text, wd) {
  const w = wd.join(' | ');
  if (/\b(play|drama|tragedy|comedy|opera|libretto)\b/.test(w)) return 'drama';
  if (/\b(poem|poetry|epic poem|sonnet|ballad|verse)/.test(w)) return 'poetry';
  if (/short stor|collection|anthology|fairy tale|novella collection/.test(w)) return 'stories';
  if (/\b(novel|novella|romance)\b/.test(w)) return 'novel';
  if (/\bdrama\b|\bplays\b|tragedies|comedies|theater|theatre|teatro|commedi|tragedi/.test(text)) return 'drama';
  if (/poetry|\bpoems\b|poesie|\bverse\b|sonnets|ballads|poesia/.test(text)) return 'poetry';
  if (/short stories|racconti|novelle|anthologies|fairy tales/.test(text)) return 'stories';
  if (/fiction|novel|romanzo|romanzi|novela|\broman\b/.test(text)) return 'novel';
  return 'nonfiction';
}
/** Publishers' series (a library, a collection of classics) are not a reader's series. */
const NOT_A_SERIES = /colecci[oó]n|biblioteca|library|classics|ballantine|monographien|album|birds of|dialogue|cycle$|^escape$|harvard|everyman|tauchnitz|world's classics/i;
const ARTICLES = /^(the|a|an|il|lo|la|i|gli|le|l|un|uno|una|le|les|der|die|das|ein|eine|el|los|las|de|het|en)\s+/;
const sortTitle = (t) => fold(t).replace(ARTICLES, '').replace(/^(the|a|an)\s+/, '') || fold(t);
const LAST_YEAR = 1965;
/** The countries where a language is spoken, for an author's citizenships. */
const SPOKEN = { it: ['it', 'ch', 'rome'], de: ['de', 'at', 'ch'], fr: ['fr', 'be', 'ch', 'ca'], es: ['es', 'mx', 'ar'], pt: ['pt', 'br'], nl: ['nl', 'be'], en: ['uk', 'us', 'ie', 'ca', 'au', 'nz', 'za', 'in'], da: ['dk'], no: ['no'], sv: ['se', 'fi'], fi: ['fi'], ru: ['ru'], pl: ['pl'], hu: ['hu'], cs: ['cz'], el: ['gr'] };
const LATIN = /^[\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F\u02B0-\u02FF\u0300-\u036F]+$/;
const excluded = { script: 0, periodical: 0, slur: 0, rights: 0, noYear: 0, noCatalog: 0, sound: 0, noAuthor: 0 };
const why = [];

const candidates = [];
for (const [pg, c] of chains) {
  const cat = catalog.get(pg);
  if (!cat) { excluded.noCatalog++; continue; }
  if (cat.type !== 'Text') { excluded.sound++; continue; }
  const r = rdf[pg] || {};
  if (r.rights && !/public domain/i.test(r.rights)) { excluded.rights++; continue; }
  const shelvesText = cat.bookshelves.join(' | ').toLowerCase();
  const subjText = cat.subjects.join(' | ').toLowerCase();
  if (EXCLUDE_SHELVES.some((w) => shelvesText.includes(w)) || EXCLUDE_SUBJECTS.some((w) => subjText.includes(w))) { excluded.periodical++; continue; }
  const title = mainTitle(cat.title);
  const kept = KEPT_TITLES[pg] || null;
  if (!title || (EXCLUDE_TITLE.test(cat.title) && !kept)) { excluded.slur++; why.push(`pg${pg} ${title}: title`); continue; }

  // The year the work first came out. A date from the digital age is the ebook's, not the book's.
  const year = kept?.year ?? minYear(first('published', c.chain)) ?? minYear(first('inception', c.chain));
  if (year === null || year > LAST_YEAR) { excluded.noYear++; continue; }
  // Titles the spines can letter: the Latin script (the spine fonts have no other).
  if (!LATIN.test(cat.title.replace(/\s+/g, ' '))) { excluded.script++; continue; }

  // Authors: Wikidata's, else the catalog's (without a Wikidata item).
  const catAuthors = catalogAuthors(cat.authors).filter((a) => !a.role || /author/i.test(a.role));
  let authors = [...new Map(first('author', c.chain).filter((a) => /^Q\d+$/.test(a.v)).map((a) => [a.v, a])).values()].map((a) => {
    const p = (props.authors.get(a.v) || [])[0] || {};
    const label = a.en || p.en || a.it || p.it || catAuthors[0]?.name || a.v;
    return { qid: a.v, name: label, it: a.it || p.it || label, family: p.family || null, born: yearOf(p.born), died: yearOf(p.died), citizen: [...new Set((props.authors.get(a.v) || []).map((x) => x.country).filter(Boolean))] };
  });
  if (!authors.length && catAuthors.length && !/^(anonymous|various|unknown)/i.test(catAuthors[0].surname)) {
    authors = catAuthors.slice(0, 2).map((a) => ({ qid: null, name: a.name, it: a.name, family: a.surname, born: a.born, died: a.died, citizen: [] }));
  }
  if (!authors.length) { excluded.noAuthor++; continue; }
  // Published long after the author died? Then the date is a later edition's: not the book's.
  if (authors[0].died !== null && year > authors[0].died + 75) { excluded.noYear++; continue; }
  const lead = authors[0];
  const catLead = catAuthors.find((a) => fold(a.name) === fold(lead.name)) || catAuthors[0];
  // The name on the spine: the family name, unless the author wrote under another (Collodi, not
  // Lorenzini; Twain, not Clemens), when it is the last word of the name they are known by.
  const known = fold(lead.name);
  const fam = lead.family || catLead?.surname || null;
  const surname = fam && known.split(' ').includes(fold(fam).split(' ').pop()) ? fam : lead.name.replace(/\s*\(.*\)\s*$/, '').split(' ').pop();

  // The kinds, from every word the sources say about the book.
  const pool = [
    ...cat.subjects, ...cat.bookshelves,
    ...all('genre', c.chain).map((g) => g.en || ''), ...all('form', c.chain).map((g) => g.en || ''), ...all('subject', c.chain).map((g) => g.en || ''),
  ].map((s) => s.toLowerCase().replace('science-fiction & fantasy', 'science-fiction'));
  const scores = GENRES.map((g, i) => ({ id: g.id, i, n: pool.reduce((s, text) => s + (WORDS.get(g.id).test(text) ? 1 : 0), 0) })).filter((g) => g.n > 0);
  scores.sort((a, b) => b.n - a.n || a.i - b.i);
  const genres = scores.slice(0, 3).map((g) => g.id);
  const text = pool.join(' | ');
  const form = formOf(text, [...all('form', c.chain), ...all('genre', c.chain)].map((g) => (g.en || '').toLowerCase()));

  const lang = cat.languages[0] || 'en';
  // Country: of origin, else the first author's citizenship.
  const countryFrom = (qids) => { for (const q of qids) { const lab = countryLabel.get(q) || ''; const rule = COUNTRY_RULES.find(([, re]) => re.test(lab)); if (rule) return rule[0]; } return null; };
  // Of an author with several citizenships, the first, unless the book's language is not spoken
  // there and is in another (Matilde Serao, born in Patras, wrote in Italian: Italy, not Greece;
  // Freud stays Austrian).
  const speaks = (q) => (SPOKEN[lang] || []).includes(countryFrom([q]));
  const citizenships = speaks(lead.citizen[0]) ? lead.citizen : [...lead.citizen].sort((a, b) => speaks(b) - speaks(a));
  const country = countryFrom(first('country', c.chain).map((x) => x.v)) || countryFrom(citizenships);

  const series = first('series', c.chain).filter((s) => /^Q\d+$/.test(s.v) && !NOT_A_SERIES.test(s.en || '')).map((s) => ({ id: s.v, en: s.en || s.it || s.v, it: s.it || s.en || s.v }));
  const wt = first('titles', c.chain)[0] || {};
  candidates.push({
    pg: Number(pg), qid: c.qid, match: c.match, chain: c.chain, links: c.links, downloads: r.downloads || 0, bytes: r.txt || r.html || null, rights: r.rights || 'Public domain in the USA.',
    title, full: cat.title.replace(/\s*\r?\n\s*/g, ' ').trim(), workTitle: { en: wt.en || null, it: wt.it || null },
    authors, surname, year, genres, form, lang, country, series, issued: cat.issued, note: kept?.note || null,
  });
}

// --- the selection: the best known, an author at most PER_AUTHOR times, one ebook per work and language
const fame = (b) => Math.log10(b.downloads + 10) + 1.2 * Math.log10(b.links + 1);
candidates.sort((a, b) => fame(b) - fame(a) || a.pg - b.pg);
const byWork = new Set(); const perAuthor = new Map(); const chosen = [];
for (const b of candidates) {
  if (byWork.has(`${b.qid}|${b.lang}`)) continue;
  const ak = b.authors[0].qid || b.authors[0].name;
  const isIt = b.lang === 'it';
  if ((perAuthor.get(ak) || 0) >= PER_AUTHOR) continue;
  // Every Italian book that qualifies, and the titles kept with a note, whatever their fame.
  if (chosen.length >= TARGET && !isIt && !b.note) continue;
  byWork.add(`${b.qid}|${b.lang}`);
  perAuthor.set(ak, (perAuthor.get(ak) || 0) + 1);
  chosen.push(b);
}

// --- the books ----------------------------------------------------------------------------------
const seriesCount = new Map();
for (const b of chosen) for (const s of b.series) seriesCount.set(s.id, (seriesCount.get(s.id) || 0) + 1);
const vocabulary = { author: [], genre: [], form: [], lang: [], century: [], country: [], series: [], colour: [] };
const authorSeen = new Map(); const seriesSeen = new Map();
const works = chosen.map((b) => {
  const spine = spineFor({ pg: b.pg, year: b.year, genres: b.genres, form: b.form, language: b.lang, bytes: b.bytes });
  const authorIds = b.authors.map((a) => a.qid || `pga-${fold(a.name).replace(/ /g, '-')}`);
  b.authors.forEach((a, i) => { if (!authorSeen.has(authorIds[i])) authorSeen.set(authorIds[i], { id: authorIds[i], label: a.it && a.it !== a.name ? { en: a.name, it: a.it } : a.name, born: a.born, died: a.died }); });
  const series = b.series.filter((s) => seriesCount.get(s.id) >= 2);
  for (const s of series) seriesSeen.set(s.id, { id: s.id, label: { en: s.en, it: s.it } });
  return {
    id: `pg${b.pg}`,
    title: b.title,
    ...(b.full !== b.title ? { full: b.full } : {}),
    ...(b.workTitle.it && fold(b.workTitle.it) !== fold(b.title) ? { title_it: b.workTitle.it } : {}),
    ...(b.workTitle.en && fold(b.workTitle.en) !== fold(b.title) && b.lang !== 'en' ? { title_en: b.workTitle.en } : {}),
    author: b.authors.map((a) => a.name).join(' & '),
    by: b.surname,
    year: b.year,
    tags: {
      author: authorIds, genre: b.genres, form: b.form, lang: b.lang, century: centuryOf(b.year),
      ...(b.country ? { country: b.country } : {}), ...(series.length ? { series: series.map((s) => s.id) } : {}), colour: spine.family,
    },
    keys: { year: b.year, title: sortTitle(b.title), surname: fold(b.surname), height: spine.height, width: spine.width },
    spine,
    // A word about the title, for the card (KEPT_TITLES in vocab.mjs).
    ...(b.note ? { note: b.note } : {}),
    refs: { gutenberg: b.pg, wikidata: b.qid, ...(b.match !== 'stated' ? { wikidata_match: b.match } : {}) },
    rights: b.rights,
    downloads: b.downloads,
  };
});
works.sort((a, b) => (a.id < b.id ? -1 : 1));

const used = (facet) => new Set(works.flatMap((w) => [].concat(w.tags[facet] ?? [])));
vocabulary.author = [...authorSeen.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
vocabulary.series = [...seriesSeen.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
vocabulary.genre = GENRES.filter((g) => used('genre').has(g.id)).map((g) => ({ id: g.id, label: { en: g.en, it: g.it } }));
vocabulary.form = FORMS.map((f) => ({ id: f.id, label: { en: f.en, it: f.it }, phrase: f.phrase }));
vocabulary.lang = [...used('lang')].sort().map((l) => ({ id: l, label: { en: LANGUAGES[l]?.[0] || l, it: LANGUAGES[l]?.[1] || l } }));
vocabulary.century = CENTURIES.filter((c) => used('century').has(c.id)).map((c) => ({ id: c.id, label: { en: c.en, it: c.it } }));
vocabulary.country = [...used('country')].sort().map((c) => ({ id: c, label: { en: COUNTRIES[c][0], it: COUNTRIES[c][1] }, phrase: { en: COUNTRIES[c][2], it: COUNTRIES[c][3] } }));
vocabulary.colour = Object.keys(COLOURS).filter((c) => used('colour').has(c)).map((c) => ({ id: c, label: { en: COLOURS[c][0], it: COLOURS[c][1] }, phrase: { en: COLOURS[c][2], it: COLOURS[c][3] } }));

const doc = {
  about: 'Books for the shelf game: titles and numbers from Project Gutenberg’s catalog, facts from Wikidata, spines drawn from both. No ebook text is included; each book links to its page on gutenberg.org and its Wikidata item.',
  built: new Date().toISOString().slice(0, 10),
  sources: {
    gutenberg: {
      name: 'Project Gutenberg catalog (pg_catalog.csv and the RDF catalog)', url: 'https://www.gutenberg.org/ebooks/offline_catalogs.html',
      licence: 'Public domain: "The catalog data are granted to the public domain" (https://www.gutenberg.org/policy/robot_access.html)',
      used: 'ebook numbers, titles, languages, authors when Wikidata has none, subjects and bookshelves (for the kinds and forms, not copied), text sizes (for the thickness), downloads (to choose), rights statements',
      note: 'Project Gutenberg is a registered trademark of the Project Gutenberg Literary Archive Foundation; this game is not affiliated with it and does not distribute ebooks, it links to their pages.',
    },
    wikidata: {
      name: 'Wikidata', url: 'https://www.wikidata.org/', licence: 'CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/)',
      used: 'the link to each ebook (P2034), authors (P50) and their names, family names, lifetimes and citizenships, first publication (P577, P571), genres (P136), forms (P7937), main subjects (P921), countries of origin (P495), series (P179), titles in English and Italian',
      fetched,
    },
    spines: { name: 'Spines drawn by the game (js/spine-model.js)', licence: 'CC0 1.0', used: 'colour, height, thickness, binding style and lettering of every spine' },
  },
  counts: {
    books: works.length, candidates: candidates.length, excluded, kept_with_a_note: works.filter((w) => w.note).map((w) => w.id),
    languages: Object.fromEntries([...used('lang')].map((l) => [l, works.filter((w) => w.tags.lang === l).length]).sort((a, b) => b[1] - a[1])),
    matched_by_title: works.filter((w) => w.refs.wikidata_match === 'title+author').length,
    matched_by_hand: works.filter((w) => w.refs.wikidata_match === 'manual').length,
  },
  vocabulary,
  works,
};
writeFileSync(OUT, JSON.stringify(doc));
console.log(JSON.stringify(doc.counts, null, 1));
const g = new Map(); for (const w of works) for (const x of w.tags.genre) g.set(x, (g.get(x) || 0) + 1);
console.log('genres', Object.fromEntries([...g].sort((a, b) => b[1] - a[1])));
const f = new Map(); for (const w of works) f.set(w.tags.form, (f.get(w.tags.form) || 0) + 1);
console.log('forms', Object.fromEntries(f), 'no genre', works.filter((w) => !w.tags.genre.length).length, 'no country', works.filter((w) => !w.tags.country).length, 'series', vocabulary.series.length, 'authors', vocabulary.author.length);
const c = new Map(); for (const w of works) c.set(w.tags.colour, (c.get(w.tags.colour) || 0) + 1);
console.log('colours', Object.fromEntries(c), 'styles', Object.fromEntries([...new Set(works.map((w) => w.spine.style))].map((s) => [s, works.filter((w) => w.spine.style === s).length])));
if (why.length) console.log('left out by title:', why.slice(0, 30).join('; '));
