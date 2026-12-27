// A play-through in a real browser, on a desktop (mouse, dragging) and a phone (touch, tapping),
// in English and Italian: open a new shop, unpack books from the first box onto the shelf, make a
// run of one author and a run of one colour (with a bookend between them), see the harmonies on
// the shelf and in the notebook, look at a book's card, and save the photo of the library. It fails
// on page errors, on text like "undefined", "NaN", "[object" or "{name}" on the page, on a photo
// that did not download, on harmonies that did not form, on the game's name (Loose Order, Ordine
// sparso) missing from the title screen, the page's title or the photo's caption, and on the book
// in the first box whose title uses an old term (On Being Negro in America) showing its whole
// title and the note about it on its card. Screenshots go to shots/.
//
// URL may carry a base path, as the site has (https://ingmmo.com/loose-order/): serve an assembled
// site (tools/assemble.sh) from a folder holding it as loose-order/ and pass
// URL=http://127.0.0.1:8841/loose-order/.
//
//   python3 -m http.server 8841 --bind 127.0.0.1 &      (in the game's folder)
//   docker run --rm --network host -v $PWD:/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble \
//     sh -c 'npm i --no-save playwright@1.49.1 >/dev/null && node tests/play/playthrough.mjs'
import { mkdirSync, statSync } from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const URL = process.env.URL || 'http://127.0.0.1:8841/';
const OUT = process.env.OUT || 'shots';
// nook-1653's first box holds an author's pair, a colour's trio and On Being Negro in America.
const SEED = process.env.SEED || 'nook-1653';
const NOTED = 'pg61818';
const NAMES = { en: 'Loose Order', it: 'Ordine sparso' };
const NOTES = { en: /^The title uses a term of its time, now outdated\. The book is a personal essay by J\. Saunders Redding, a Black American writer and scholar, on being Black in America\.$/, it: /^Il titolo usa un termine del suo tempo, oggi superato\. Il libro è un saggio personale di J\. Saunders Redding, scrittore e studioso afroamericano, sull’essere neri in America\.$/ };
mkdirSync(OUT, { recursive: true });
const failures = [];
const fail = (m) => { failures.push(m); console.log(`  FAIL ${m}`); };

const browser = await chromium.launch();

async function badText(page, where) {
  const bad = await page.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const p = n.parentElement;
      if (!p || p.closest('script, style, [hidden]') || !p.getClientRects().length) continue;
      if (/\[object |undefined|NaN|\{[a-z]+\}/.test(n.textContent)) out.push(n.textContent.trim().slice(0, 80));
    }
    return out;
  });
  if (bad.length) fail(`${where}: bad text ${JSON.stringify(bad.slice(0, 3))}`);
}

/** In the box: two books by one author and three spines of one colour (not the same books). */
async function plan(page) {
  return page.evaluate(() => {
    const S = window.__shelves; const st = S.st;
    const items = st.box.map((id) => S.engine.item(id));
    const byA = new Map(); const byC = new Map();
    for (const b of items) { for (const a of b.tags.author) byA.set(a, [...(byA.get(a) || []), b.id]); byC.set(b.tags.colour, [...(byC.get(b.tags.colour) || []), b.id]); }
    const pair = [...byA.values()].find((x) => x.length >= 2)?.slice(0, 2) || null;
    const trio = [...byC.values()].map((x) => x.filter((y) => !pair || !pair.includes(y))).find((x) => x.length >= 3)?.slice(0, 3) || null;
    return { pair, trio };
  });
}

const harmoniesOf = (page) => page.evaluate(() => window.__shelves.engine.score(window.__shelves.st).harmonies.map((h) => ({ criterion: h.criterion, row: h.row, items: h.items, name: window.__shelves.harmonyName(h) })));

/** The end of shelf 0's books, where a dropped book goes last. */
async function shelfEnd(page, row = 0) {
  return page.evaluate((r) => {
    const s = document.querySelector(`.shelf[data-row="${r}"] .slots`).getBoundingClientRect();
    const kids = [...document.querySelectorAll(`.shelf[data-row="${r}"] .slots > [data-at]`)];
    const x = kids.length ? kids[kids.length - 1].getBoundingClientRect().right + 12 : s.left + 30;
    return { x: Math.min(x, s.right - 4), y: s.top + s.height * 0.6 };
  }, row);
}

async function dragTo(page, selector, to, { shotMid = null } = {}) {
  const el = page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const steps = 14;
  const target = typeof to === 'function' ? await to() : to;
  for (let i = 1; i <= steps; i++) await page.mouse.move(from.x + ((target.x - from.x) * i) / steps, from.y + ((target.y - from.y) * i) / steps);
  if (shotMid) { await page.waitForTimeout(150); await page.screenshot({ path: shotMid }); }
  await page.mouse.up();
  await page.waitForTimeout(250);
}

async function tapTo(page, selector, to) {
  const el = page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  await el.tap();
  await page.waitForTimeout(150);
  const target = typeof to === 'function' ? await to() : to;
  await page.touchscreen.tap(target.x, target.y);
  await page.waitForTimeout(250);
}

async function run(name, { viewport, touch, lang }) {
  console.log(`${name}`);
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch, acceptDownloads: true });
  await ctx.addInitScript((l) => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('loose-order.settings', JSON.stringify({ lang: l })); sessionStorage.setItem('init', '1'); } }, lang);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fail(`${name}: page error ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) fail(`${name}: console ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  await page.goto(URL);
  await page.waitForFunction(() => window.__shelves?.ready, null, { timeout: 30000 });
  await page.screenshot({ path: `${OUT}/${name}-1-title.png`, fullPage: !touch });
  await badText(page, `${name} title`);
  const h1 = (await page.textContent('#title h1')).trim(); const title = await page.title();
  if (h1 !== NAMES[lang] || title !== NAMES[lang]) fail(`${name}: the name on the title screen is "${h1}", the page's title "${title}"`);
  const other = (await page.textContent('#title .other-name')).trim();
  if (!other.includes(NAMES[lang === 'en' ? 'it' : 'en'])) fail(`${name}: the other name is "${other}"`);

  // A new shop on a known seed.
  await page.fill('#new-seed', SEED);
  await page.click('[data-title=new]');
  await page.waitForSelector('#game:not([hidden]) .crate .book');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-2-first-box.png` });
  await badText(page, `${name} first box`);

  const { pair, trio } = await plan(page);
  if (!pair || !trio) { fail(`${name}: the first box has no author pair or colour trio (seed ${SEED})`); await ctx.close(); return; }
  const move = touch ? tapTo : dragTo;
  // The author's two books, side by side.
  await move(page, `.crate .book[data-id="${pair[0]}"]`, () => shelfEnd(page));
  await move(page, `.crate .book[data-id="${pair[1]}"]`, () => shelfEnd(page));
  let hs = await harmoniesOf(page);
  const author = hs.find((h) => h.criterion === 'author');
  if (!author) fail(`${name}: no author harmony after placing ${pair}`); else console.log(`  ${author.name}`);
  await page.screenshot({ path: `${OUT}/${name}-3-author-run.png` });
  // A bookend after them, then three spines of one colour.
  await move(page, '.stock[data-stock="bookend"]', () => shelfEnd(page));
  await move(page, `.crate .book[data-id="${trio[0]}"]`, () => shelfEnd(page));
  await move(page, `.crate .book[data-id="${trio[1]}"]`, () => shelfEnd(page));
  if (!touch) await dragTo(page, `.crate .book[data-id="${trio[2]}"]`, () => shelfEnd(page), { shotMid: `${OUT}/${name}-4-dragging.png` });
  else await move(page, `.crate .book[data-id="${trio[2]}"]`, () => shelfEnd(page));
  await page.waitForTimeout(500);
  hs = await harmoniesOf(page);
  const colour = hs.find((h) => h.criterion === 'colour');
  if (!colour) fail(`${name}: no colour harmony after placing ${trio}`); else console.log(`  ${colour.name}`);
  const onShelf = await page.evaluate(() => window.__shelves.st.rows[0]);
  if (!onShelf.includes('~bookend')) fail(`${name}: the bookend is not on the shelf`);
  const ribbons = await page.locator('.ribbon').count();
  if (!ribbons) fail(`${name}: no harmony ribbons under the shelf`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}-5-harmonies.png` });
  await badText(page, `${name} harmonies`);

  // The book whose title uses an old term: its whole title on the spine, and its card with the note.
  const noted = `.book[data-id="${NOTED}"]`;
  if (!(await page.locator(noted).count())) fail(`${name}: ${NOTED} is not in the first box (seed ${SEED})`);
  else {
    const spineText = (await page.locator(`${noted} svg text`).allTextContents()).join(' ');
    if (spineText.toUpperCase() !== 'ON BEING NEGRO IN AMERICA' && !spineText.toUpperCase().startsWith('ON BEING NEGRO IN AMERICA')) fail(`${name}: the spine says "${spineText}"`);
    await page.locator(noted).first().scrollIntoViewIfNeeded();
    if (touch) { await page.locator(noted).first().tap(); await page.waitForSelector('.held-strip'); await page.locator('.held-strip [data-act="about"]').tap(); } else await page.locator(noted).first().hover();
    await page.waitForSelector('#card:not([hidden])');
    const h3 = (await page.textContent('#card h3')).trim();
    const note = ((await page.locator('#card .context').textContent().catch(() => '')) || '').trim();
    if (h3 !== 'On Being Negro in America') fail(`${name}: the card's title is "${h3}"`);
    if (!NOTES[lang].test(note)) fail(`${name}: the card's note is "${note}"`); else console.log(`  note: ${note.slice(0, 60)}…`);
    if (!(await page.textContent('#card .by')).replace(/\u00a0/g, ' ').includes('J. Saunders Redding')) fail(`${name}: the card's author`);
    await page.screenshot({ path: `${OUT}/${name}-6b-noted-card.png` });
    if (touch) { await page.locator('#card .x').tap(); await page.locator('.held-strip [data-act="putdown"]').tap(); } else await page.mouse.move(5, 5);
    await page.waitForTimeout(200);
  }

  // A book's card: hover on the desktop, a tap on the phone.
  const onBook = `.shelf[data-row="0"] .book[data-id="${pair[0]}"]`;
  if (touch) {
    // A tap takes the book in hand; the strip above the box says so, and opens its card.
    await page.locator(onBook).tap();
    await page.waitForSelector('.held-strip');
    await page.screenshot({ path: `${OUT}/${name}-6a-in-hand.png` });
    await page.locator('.held-strip [data-act="about"]').tap();
  } else await page.locator(onBook).hover();
  await page.waitForSelector('#card:not([hidden])');
  const links = await page.locator('#card a').evaluateAll((as) => as.map((a) => a.href));
  if (!links.some((h) => /^https:\/\/www\.gutenberg\.org\/ebooks\/\d+$/.test(h)) || !links.some((h) => /^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/.test(h))) fail(`${name}: card links ${links}`);
  await page.screenshot({ path: `${OUT}/${name}-6-card.png` });
  if (touch) { await page.locator('#card .x').tap(); await page.locator('.held-strip [data-act="putdown"]').tap(); } else await page.mouse.move(5, 5);
  await page.waitForTimeout(200);

  // The notebook: on the side on a desktop, a page of its own on a phone.
  if (touch) {
    await page.locator('#btn-notebook').tap();
    await page.waitForSelector('#dlg-notebook[open]');
    await page.screenshot({ path: `${OUT}/${name}-7-notebook.png` });
    const found = await page.locator('#dlg-notebook .hlist.found li').count();
    if (found < 2) fail(`${name}: the notebook lists ${found} harmonies found`);
    await page.locator('#dlg-notebook .dlg-actions .btn').tap();
  } else {
    await page.locator('#notebook').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${name}-7-notebook.png` });
    const found = await page.locator('#notebook .hlist.found li').count();
    if (found < 2) fail(`${name}: the notebook lists ${found} harmonies found`);
  }

  // The photo of the library, saved as a PNG.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('#btn-photo').click();
  await page.waitForSelector('#dlg-day .photo-frame img', { timeout: 20000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}-8-photo.png` });
  const caption = await page.evaluate(() => window.__shelves.caption());
  if (!caption.startsWith(`${NAMES[lang]} · `)) fail(`${name}: the photo's caption is "${caption}"`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save-photo').click()]);
  const file = `${OUT}/${name}-library.png`;
  await download.saveAs(file);
  const size = statSync(file).size;
  if (size < 20000) fail(`${name}: the photo is only ${size} bytes`); else console.log(`  photo ${size} bytes`);
  const link = await page.inputValue('#share-link');
  if (!/#lib=[A-Za-z0-9_-]+$/.test(link)) fail(`${name}: share link ${link}`);
  await badText(page, `${name} photo`);

  // The share link opens the same library in a fresh page.
  const before = await page.evaluate(() => [window.__shelves.engine.fingerprint(window.__shelves.st), window.__shelves.engine.score(window.__shelves.st).total]);
  const p2 = await ctx.newPage();
  if (!link.startsWith(URL)) fail(`${name}: the share link ${link} is not under ${URL}`);
  await p2.goto(link.replace(/^.*#lib=/, `${URL}#lib=`));
  await p2.waitForSelector('#dlg-load[open]');
  await p2.click('#load-go');
  await p2.waitForSelector('#game:not([hidden])');
  const after = await p2.evaluate(() => [window.__shelves.engine.fingerprint(window.__shelves.st), window.__shelves.engine.score(window.__shelves.st).total]);
  if (after[0] !== before[0] || after[1] !== before[1]) fail(`${name}: the shared library is not the same (${before} vs ${after})`);
  await ctx.close();
}

await run('desktop-en', { viewport: { width: 1440, height: 900 }, touch: false, lang: 'en' });
await run('desktop-it', { viewport: { width: 1280, height: 860 }, touch: false, lang: 'it' });
await run('phone-en', { viewport: { width: 390, height: 844 }, touch: true, lang: 'en' });
await run('phone-it', { viewport: { width: 390, height: 844 }, touch: true, lang: 'it' });
await browser.close();
if (failures.length) { console.log(`${failures.length} failures`); process.exit(1); }
console.log('play-through: all good');
