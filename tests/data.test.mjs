// The books dataset (data/books.json, built by tools/books/build.mjs): every book keeps its
// real-world links (the Gutenberg ebook number, the Wikidata item) in a valid form, its sources
// and licences are stated, its tags come from the small vocabulary, and its spine is the one the
// spine model draws for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spineFor, family, styleFor } from '../js/spine-model.js';
import { GENRES, FORMS, CENTURIES, EXCLUDE_TITLE, KEPT_TITLES } from '../tools/books/vocab.mjs';
import { parseCsv, mainTitle, catalogAuthors } from '../tools/books/catalog.mjs';

const doc = JSON.parse(readFileSync(new URL('../data/books.json', import.meta.url), 'utf8'));
const books = doc.works;

test('a thousand to three thousand books, with some in Italian', () => {
  assert.ok(books.length >= 1000 && books.length <= 3000, `${books.length} books`);
  const it = books.filter((b) => b.tags.lang === 'it').length;
  assert.ok(it >= 50, `${it} in Italian`);
  assert.ok(books.filter((b) => b.tags.country === 'it').length >= 50);
});

test('the sources and their licences are stated', () => {
  assert.match(doc.sources.gutenberg.licence, /public domain/i);
  assert.match(doc.sources.gutenberg.url, /^https:\/\/www\.gutenberg\.org\//);
  assert.match(doc.sources.gutenberg.note, /trademark/i);
  assert.match(doc.sources.wikidata.licence, /CC0/);
  assert.match(doc.sources.spines.licence, /CC0/);
  assert.ok(doc.sources.wikidata.fetched);
});

test('every book links to its ebook and its Wikidata item, and is in the public domain in the USA', () => {
  const ids = new Set();
  for (const b of books) {
    assert.match(b.id, /^pg\d+$/);
    assert.ok(!ids.has(b.id), `${b.id} twice`); ids.add(b.id);
    assert.equal(b.id, `pg${b.refs.gutenberg}`);
    assert.ok(Number.isInteger(b.refs.gutenberg) && b.refs.gutenberg > 0);
    assert.match(b.refs.wikidata, /^Q[1-9]\d*$/, b.id);
    if (b.refs.wikidata_match) assert.ok(['title+author', 'manual'].includes(b.refs.wikidata_match));
    assert.match(b.rights, /public domain in the usa/i, b.id);
  }
});

test('one ebook per work and language', () => {
  const seen = new Set();
  for (const b of books) {
    const k = `${b.refs.wikidata}|${b.tags.lang}`;
    assert.ok(!seen.has(k), `${k} twice`); seen.add(k);
  }
});

test('titles, authors and years are there, and no title carries a slur but the two kept with a note', () => {
  for (const b of books) {
    assert.ok(b.title && b.title.length < 200 && !/\n/.test(b.title), b.id);
    if (KEPT_TITLES[b.refs.gutenberg]) assert.ok(b.note, b.id);
    else assert.ok(!EXCLUDE_TITLE.test(b.title) && !EXCLUDE_TITLE.test(b.full || ''), b.title);
    assert.ok(b.author && b.by, b.id);
    assert.ok(Number.isInteger(b.year) && b.year > -3000 && b.year <= 1965, `${b.id} ${b.year}`);
    assert.equal(b.keys.year, b.year);
    assert.ok(!/\b(complete|volume \d)\s*$/i.test(b.title), b.title);
  }
});

test('tags are normalised to the small vocabulary', () => {
  const V = doc.vocabulary;
  const has = (facet, v) => V[facet].some((x) => x.id === v);
  const genres = new Set(GENRES.map((g) => g.id));
  for (const b of books) {
    const t = b.tags;
    assert.ok(t.author.length >= 1 && t.author.every((a) => has('author', a)), b.id);
    assert.ok(t.genre.length <= 3 && t.genre.every((g) => genres.has(g) && has('genre', g)), b.id);
    assert.ok(FORMS.some((f) => f.id === t.form), b.id);
    assert.ok(has('lang', t.lang), b.id);
    assert.ok(CENTURIES.some((c) => c.id === t.century && b.year >= c.from && b.year < c.to), b.id);
    if (t.country) assert.ok(has('country', t.country), b.id);
    if (t.series) assert.ok(t.series.every((s) => has('series', s)), b.id);
    assert.ok(has('colour', t.colour), b.id);
  }
  assert.ok(V.genre.length <= 22, 'a small set of kinds');
  // Every label in English and Italian, and the phrases harmonies use.
  for (const f of ['genre', 'form', 'lang', 'century', 'country', 'colour']) {
    for (const v of V[f]) assert.ok(v.label.en && v.label.it, `${f} ${v.id}`);
  }
  for (const f of ['form', 'country', 'colour']) for (const v of V[f]) assert.ok(v.phrase.en && v.phrase.it, `${f} ${v.id}`);
  // Series are only those with two books or more.
  for (const s of V.series) assert.ok(books.filter((b) => b.tags.series?.includes(s.id)).length >= 2, s.id);
});

test('the sort keys are folded: lower case, no accents, no leading article', () => {
  for (const b of books) {
    assert.match(b.keys.title, /^[a-z0-9 ]+$/, b.title);
    assert.ok(!/^(the|a|an|il|la|lo|le|gli|i) /.test(b.keys.title), b.keys.title);
    assert.match(b.keys.surname, /^[a-z0-9 ]+$/, b.by);
  }
});

test('every spine is the one the model draws, from the book alone', () => {
  for (const b of books.slice(0, 400)) {
    const again = spineFor({ pg: b.refs.gutenberg, year: b.year, genres: b.tags.genre, form: b.tags.form, language: b.tags.lang, bytes: null });
    // The thickness needs the text's size (not kept); everything else is the same.
    const { width, ...rest } = b.spine; const { width: w2, ...rest2 } = again;
    assert.deepEqual(rest, rest2, b.id);
    assert.ok(width >= 13 && width <= 44);
    assert.equal(b.keys.height, b.spine.height);
    assert.equal(b.keys.width, b.spine.width);
    assert.equal(b.tags.colour, family(b.spine));
    assert.equal(b.spine.style, styleFor(b.year));
    assert.equal(b.spine.dir, b.tags.lang === 'en' ? 'down' : 'up');
  }
});

test('the spines vary: every colour family, every binding style, and heights in a range', () => {
  const fam = new Set(books.map((b) => b.spine.family));
  assert.ok(fam.size >= 9, [...fam].join());
  assert.deepEqual(new Set(books.map((b) => b.spine.style)), new Set(['calf', 'labels', 'gilt', 'cloth', 'modern']));
  const hs = books.map((b) => b.spine.height);
  assert.ok(Math.min(...hs) >= 92 && Math.max(...hs) <= 140);
});

test('the catalog reader: quoted fields, titles, authors', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi""\nthen"\n'), [['a', 'b'], ['x, y', 'he said "hi"\nthen']]);
  assert.equal(mainTitle('Moby Dick; Or, The Whale'), 'Moby Dick');
  assert.equal(mainTitle('The Adventures of Tom Sawyer, Complete'), 'The Adventures of Tom Sawyer');
  assert.equal(mainTitle('Frankenstein\nOr, the Modern Prometheus'), 'Frankenstein');
  const [a, b] = catalogAuthors('Browne, Hablot Knight, 1815-1882 [Illustrator]; Dickens, Charles, 1812-1870');
  assert.deepEqual([a.name, a.surname, a.born, a.died, a.role], ['Charles Dickens', 'Dickens', 1812, 1870, null]);
  assert.equal(catalogAuthors('Hammurabi, King of Babylonia')[0].name, 'Hammurabi, King of Babylonia');
  assert.equal(b.role, 'Illustrator');
});

test('the two titles by and about Black American writers are on the shelves, each with its note in English and Italian', () => {
  assert.deepEqual(Object.keys(KEPT_TITLES).sort(), ['60003', '61818']);
  assert.deepEqual(doc.counts.kept_with_a_note, ['pg60003', 'pg61818']);
  const poets = books.find((b) => b.id === 'pg60003');
  const essay = books.find((b) => b.id === 'pg61818');
  assert.equal(poets.title, 'Negro Poets and Their Poems');
  assert.equal(poets.author, 'Robert T. Kerlin');
  assert.equal(poets.year, 1923);
  assert.equal(essay.title, 'On Being Negro in America');
  assert.equal(essay.author, 'J. Saunders Redding');
  assert.equal(essay.year, 1951);   // the first edition; Wikidata has only the 1962 reprint
  for (const b of [poets, essay]) {
    assert.match(b.note.en, /^The title uses a term of its time, now outdated\. /);
    assert.match(b.note.it, /^Il titolo usa un termine del suo tempo, oggi superato\. /);
    assert.ok(!EXCLUDE_TITLE.test(b.note.en) && !EXCLUDE_TITLE.test(b.note.it), 'the notes do not repeat the term');
  }
  // Only these: every other book with a note would be a mistake.
  assert.equal(books.filter((b) => b.note).length, 2);
});
