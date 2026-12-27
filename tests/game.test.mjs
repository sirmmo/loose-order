// The game folder on the vendored OpenCurator: it loads; the harmonies it recognises on real books
// (an author's run, a colour gradient, years in order, a mixed bookcase) and their names in English
// and Italian; whole shops played by a seeded player, replayed from seed and moves, and through a
// share code, to the same shelves and the same harmony.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { engineFromDir } from '../vendor/opencurator/src/node.js';
import { arrange, textIn } from '../vendor/opencurator/src/arrange.js';
import { encode, decode, packMoves, unpackMoves } from '../js/share.js';
import { hasKey } from '../js/i18n.js';

globalThis.btoa ||= (s) => Buffer.from(s, 'binary').toString('base64');
globalThis.atob ||= (s) => Buffer.from(s, 'base64').toString('binary');
const engine = await engineFromDir(fileURLToPath(new URL('../game/', import.meta.url)));
const W = engine.world;
const all = [...engine.items.values()];
const rowOf = (...ids) => ids.map((id) => (id === '|' ? { sep: 'bookend' } : { item: engine.item(id) }));
const score = (...rows) => arrange(W.harmonies, rows, { shares: engine.context.shares });
const show = (kind, x) => (kind === 'colour.hue' ? engine.colourName(x, 'en') : String(x));

test('the game folder loads in the shelf mode, with every harmony, decoration and visitor', () => {
  assert.equal(engine.mode, 'shelf');
  assert.ok(engine.items.size >= 1000);
  assert.equal(W.harmonies.length, 17);
  for (const v of W.visitors.list) {
    const n = all.filter((b) => [].concat(b.tags[v.facet] ?? []).includes(v.value)).length;
    assert.ok(n >= v.n * 5, `visitor ${v.id}: ${n} books`);
    assert.ok(textIn(v.text, 'it') !== textIn(v.text, 'en'), `visitor ${v.id} in Italian`);
  }
  for (const c of W.collections) assert.ok(engine.collection(c.id).length >= 60, `collection ${c.id}`);
  for (const h of W.harmonies) assert.ok(textIn(h.name, 'en') && textIn(h.name, 'it'), h.id);
  for (const id of ['author', 'colour', 'years', 'hue', 'genre', 'lang', 'heights', 'titles', 'surnames', 'country', 'century', 'series', 'light', 'stripes', 'mirror', 'skyline', 'form']) assert.ok(hasKey(`tip.${id}`), id);
});

test('a run of one author, named in both languages', () => {
  const dickens = all.filter((b) => b.author === 'Charles Dickens').slice(0, 3).map((b) => b.id);
  assert.equal(dickens.length, 3);
  const s = score(rowOf(...dickens));
  const h = s.harmonies.find((x) => x.criterion === 'author');
  assert.equal(h.length, 3);
  assert.equal(engine.name(h, 'en', show), 'A run of Charles Dickens');
  assert.equal(engine.name(h, 'it', show), 'Una fila di Charles Dickens');
});

test('a colour gradient on real spines: hues rising in small steps', () => {
  // Spines from blue towards green, each a little further round the wheel.
  const blues = all.filter((b) => b.spine.s >= 0.25).sort((a, b) => a.spine.h - b.spine.h);
  const pick = []; let h = 150;
  for (const target of [150, 170, 190, 210, 230]) {
    const b = blues.find((x) => x.spine.h >= target && x.spine.h < target + 12 && !pick.includes(x.id));
    if (b) { pick.push(b.id); h = b.spine.h; }
  }
  void h;
  assert.ok(pick.length >= 4, `${pick.length} spines`);
  const s = score(rowOf(...pick));
  const g = s.harmonies.find((x) => x.criterion === 'hue');
  assert.ok(g, 'a hue gradient');
  assert.equal(g.dir, 1);
  assert.match(engine.name(g, 'en', show), /^From green to blue$/);
});

test('years in order, and a mixed bookcase where shelves follow different ideas', () => {
  const byYear = all.filter((b) => (b.tags.genre || []).includes('sea')).sort((a, b) => a.year - b.year);
  const four = [byYear[0], byYear[8], byYear[16], byYear[24]].map((b) => b.id);
  const s = score(rowOf(...four));
  const y = s.harmonies.find((x) => x.criterion === 'years');
  assert.ok(y && y.length === 4 && y.dir === 1);
  assert.ok(s.harmonies.some((x) => x.criterion === 'genre' && x.value === 'sea' && x.length === 4));
  const twain = all.filter((b) => b.author === 'Mark Twain').slice(0, 2).map((b) => b.id);
  const mixed = score(rowOf(...four), rowOf('|', ...twain, '|'));
  const tw = mixed.harmonies.find((x) => x.criterion === 'author' && x.row === 1);
  assert.ok(tw.framed, 'framed by bookends');
  assert.equal(mixed.rows[0], s.total);
  assert.equal(mixed.total, mixed.rows[0] + mixed.rows[1]);
});

test('common tags count for less than rare ones', () => {
  const en = all.filter((b) => b.tags.lang === 'en').slice(0, 3).map((b) => b.id);
  const it = all.filter((b) => b.tags.lang === 'it').slice(0, 3).map((b) => b.id);
  // English, which most books share, is no harmony at all; Italian is.
  assert.equal(score(rowOf(...en)).harmonies.find((x) => x.criterion === 'lang'), undefined);
  const b = score(rowOf(...it)).harmonies.find((x) => x.criterion === 'lang');
  assert.ok(b && b.points >= 5, `${b?.points}`);
  // Blue (a fifth of the spines) counts for less than yellow (one in twenty-five).
  const blue = all.filter((x) => x.tags.colour === 'blue').slice(0, 5).map((x) => x.id);
  const yellow = all.filter((x) => x.tags.colour === 'yellow').slice(0, 5).map((x) => x.id);
  const pb = score(rowOf(...blue)).harmonies.find((x) => x.criterion === 'colour').points;
  const py = score(rowOf(...yellow)).harmonies.find((x) => x.criterion === 'colour').points;
  assert.ok(py > pb, `${py} > ${pb}`);
});

/** A seeded player: each book where it adds most (or at the end of the first shelf with room). */
function play(seed, days, opts = {}) {
  const st = engine.newGame({ seed, ...opts });
  for (let d = 0; d < days; d++) {
    if (!st.deck.length) break;
    engine.apply(st, { type: 'open' });
    for (const id of st.box.slice()) {
      let best = null;
      for (let row = 0; row < st.open; row++) {
        for (let at = 0; at <= st.rows[row].length; at++) {
          const p = engine.preview(st, id, row, at);
          if (p && (!best || p.delta > best.delta)) best = { row, at, delta: p.delta };
        }
      }
      if (best) engine.apply(st, { type: 'put', item: id, row: best.row, at: best.at });
    }
    if (st.stock.bookend && st.rows[0].length > 3 && engine.rowWidth(st.rows[0]) + 12 <= W.shelf.width) engine.apply(st, { type: 'deco', kind: 'bookend', row: 0, at: 2 });
  }
  return st;
}

test('a seed and its moves give the same shelves and the same harmony', () => {
  const st = play('nook-1234', 6);
  const total = engine.score(st).total;
  assert.ok(total > 50, `harmony ${total}`);
  assert.ok(st.open >= 2, 'more shelves opened');
  assert.ok(Object.keys(st.found).length >= 5);
  const again = engine.load(JSON.parse(JSON.stringify(engine.save(st))));
  assert.equal(engine.fingerprint(again), engine.fingerprint(st));
  assert.equal(engine.score(again).total, total);
  // The same through a share code.
  const code = encode(engine.save(st));
  const back = decode(`https://example.org/shelves/#lib=${code}`);
  const shared = engine.replay(back.setup, back.log);
  assert.equal(engine.fingerprint(shared), engine.fingerprint(st));
  assert.equal(engine.score(shared).total, total);
  // And a different seed, a different shop.
  assert.notEqual(engine.fingerprint(play('nook-1235', 6)), engine.fingerprint(st));
});

test('moves pack and unpack', () => {
  const log = [{ type: 'open' }, { type: 'put', item: 'pg1342', row: 0, at: 3 }, { type: 'back', item: 'pg84' }, { type: 'deco', kind: 'bookend', row: 1, at: 0 }, { type: 'shift', row: 0, at: 1, to: 2, toAt: 4 }, { type: 'undeco', row: 1, at: 0 }, { type: 'store', item: 'pg2701' }, { type: 'unstore', item: 'pg2701' }];
  assert.deepEqual(unpackMoves(packMoves(log)), log);
  assert.throws(() => decode('bm90IGEgY29kZQ'), /not a library/);
});

test('visitors and gifts follow the setup; a collection deals only its books', () => {
  const quiet = play('quiet', 5, { visitors: false, rewards: false });
  assert.equal(quiet.visitors.length, 0);
  assert.equal(quiet.visitor, null);
  assert.deepEqual(quiet.rewards, []);
  const lively = play('quiet', 5);
  assert.ok(lively.rewards.length > 0, 'gifts for harmony');
  const it = play('bottega', 3, { collection: 'italiana' });
  for (const id of it.rows.flat().filter((x) => !x.startsWith('~'))) assert.equal(engine.item(id).tags.lang, 'it');
});
