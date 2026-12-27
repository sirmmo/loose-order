// The spines' lettering (js/spine-svg.js): a title is lettered whole whenever it fits at the least
// readable size, on one line or wrapped onto two side by side (three on a wide spine), and is
// shortened, at a word, only beyond that; every book's spine draws, and only a few long titles
// are shortened. The card always shows the whole title (js/main.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spineSvg, fitLettering, splitLines } from '../js/spine-svg.js';

const doc = JSON.parse(readFileSync(new URL('../data/books.json', import.meta.url), 'utf8'));
const byTitle = (t) => doc.works.find((w) => w.title === t);
const texts = (svg) => [...svg.matchAll(/font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ size: Number(m[1]), text: m[2] }));
const svgOf = (w) => spineSvg({ id: w.id, title: w.title, by: w.by, spine: w.spine });

test('a title is split into lines of nearly equal length', () => {
  assert.deepEqual(splitLines('A CHRISTMAS CAROL IN PROSE', 2), ['A CHRISTMAS', 'CAROL IN PROSE']);
  assert.deepEqual(splitLines('AROUND THE WORLD IN EIGHTY DAYS', 3), ['AROUND THE', 'WORLD IN', 'EIGHTY DAYS']);
  assert.equal(splitLines('STRUWWELPETER', 2), null);
});

test('on a narrow spine a long title wraps onto two lines instead of being cut', () => {
  // Once "A CHRISTMAS CA…", "VITTORIA ACC…", "The Canterville G…".
  for (const t of ['A Christmas Carol in Prose', 'Vittoria Accoramboni', 'The Canterville Ghost']) {
    const w = byTitle(t);
    assert.ok(w, t);
    assert.ok(w.spine.width <= 23, `${t} is on a narrow spine`);
    const lines = texts(svgOf(w)).filter((x) => x.size >= 6);
    assert.equal(lines.length, 2, `${t}: ${JSON.stringify(lines)}`);
    assert.equal(lines.map((x) => x.text).join(' ').toLowerCase(), t.toLowerCase());
  }
});

test('the whole title whenever it fits at the least size; shortened at a word only beyond that', () => {
  const box = { y0: 0, y1: 60, width: 14, font: 'bodoni', caps: true, max: 11 };
  const fit = fitLettering('Short', box);
  assert.deepEqual(fit.lines, ['SHORT']); assert.ok(!fit.short);
  const long = fitLettering('The Life and Opinions of Tristram Shandy, Gentleman', box);
  assert.ok(long.short);
  assert.ok(long.size >= 6);
  const last = long.lines.join(' ');
  assert.match(last, /…$/);
  assert.ok(!/\b(THE|AND|OF)…$/.test(last), `${last} ends on a little word`);
  assert.ok('THE LIFE AND OPINIONS OF TRISTRAM SHANDY, GENTLEMAN'.startsWith(last.slice(0, -1)), last);
  // A name (the author's) that does not fit whole is left off.
  assert.equal(fitLettering('Brontë-Nicholls-Somebody', { ...box, y1: 10, whole: true }), null);
});

test('every spine draws its lettering, at a size it can be read, and few titles are shortened', () => {
  let short = 0;
  for (const w of doc.works) {
    const svg = svgOf(w);
    const t = texts(svg);
    assert.ok(t.length >= 1, w.id);
    assert.ok(!/undefined|NaN/.test(svg), w.id);
    const title = Math.max(...t.map((x) => x.size));
    // At least 6, or as large as a narrow spine allows across.
    assert.ok(title >= Math.min(6, (w.spine.width - 5) * 0.56) - 1e-9, `${w.id} ${w.title} at ${title}`);
    if (t.some((x) => x.text.endsWith('…'))) short++;
  }
  assert.ok(short / doc.works.length < 0.08, `${short} of ${doc.works.length} titles shortened`);
});
