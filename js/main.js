// The bookshop corner's page: the title screen, the bookcase, today's box, the bookends and
// things, the visitor, the notebook, a book's card, the photo and the share code. The rules are
// all OpenCurator's shelf mode (vendor/opencurator), configured by game/; this file only shows
// them and sends the player's moves. The shop is saved (its seed, setup and moves) after every
// move and replayed on return.
import { engineFromUrl } from '../vendor/opencurator/src/browser.js';
import { textIn } from '../vendor/opencurator/src/arrange.js';
import { spineSvg, spineDefs } from './spine-svg.js';
import { decorSvg, decorHeight } from './decor-svg.js';
import { t, setLang, lang, preferred, LANGS } from './i18n.js';
import { encode, decode } from './share.js';
import { photoPng } from './photo.js';
import { tap as tapSound, chime, bell, setSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const SAVE = 'loose-order.save';
const SETTINGS = 'loose-order.settings';
const DEFAULTS = { lang: null, sound: true, sparkle: true, names: true, score: true, hints: true, guide: true };
const touchy = matchMedia('(hover: none), (pointer: coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
/** A name whose initials stay with it on one line (J.\u00a0Saunders Redding). */
const nameText = (s) => String(s ?? '').replace(/\b(\p{Lu}\.) (?=\p{Lu})/gu, '$1\u00a0');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window: fine */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* fine */ } },
};

let engine = null; let W = null; let st = null;
let settings = { ...DEFAULTS, ...(JSON.parse(store.get(SETTINGS) || '{}')) };
const ui = { held: null, card: null, lastPhoto: null, guideNote: null, pleased: null };

// ------------------------------------------------------------------------------------- words

const L = () => lang();
const text = (x) => textIn(x, L());
const label = (facet, value, field) => engine.label(facet, value, L(), field);
const decoName = (kind) => text(W.decorationById.get(kind)?.name || kind);
/** How a harmony's ends read: years (BC below zero), a title's first letter, a surname, a colour. */
function show(kind, x, l, role) {
  if (kind === 'year') return x < 0 ? `${-x} ${l === 'it' ? 'a.C.' : 'BC'}` : String(x);
  if (kind === 'title') return String(x).charAt(0).toLocaleUpperCase();
  if (kind === 'surname') return String(x).replace(/(^|\s)\S/g, (m) => m.toLocaleUpperCase());
  if (kind === 'colour.hue') {
    const n = W.colourNames.find((c) => (c.from <= c.to ? x.h >= c.from && x.h < c.to : x.h >= c.from || x.h < c.to));
    if (!n) return '';
    if (l === 'it') return role === 'from' ? n.name.from_it : n.name.to_it;
    return textIn(n.name, l);
  }
  return String(x);
}
/** A harmony's name, from its criterion's template in game.toml. */
function harmonyName(h) {
  if (h.criterion === 'hue' && h.from && h.to && show('colour.hue', h.from, 'en') === show('colour.hue', h.to, 'en')) {
    return t('name.shades', { colour: show('colour.hue', h.from, L(), 'to').replace(/^(al |all'|all’)/, '') });
  }
  return engine.name(h, L(), show);
}

// ------------------------------------------------------------------------------------- books

const SPINES = new Map();
function bookOf(id) {
  const w = engine.item(id);
  return { id, title: w.title, author: w.author, by: w.by || '', spine: w.spine };
}
function spineHtml(id) {
  if (!SPINES.has(id)) SPINES.set(id, spineSvg(bookOf(id)));
  return SPINES.get(id);
}
const isDeco = (s) => typeof s === 'string' && s.startsWith('~');

function slotHtml(slot, row, at) {
  if (isDeco(slot)) {
    const kind = slot.slice(1); const d = W.decorationById.get(kind);
    const h = decorHeight(kind, d.width);
    return `<div class="deco${kind === 'space' ? ' gap' : ''}" data-deco="${kind}" data-row="${row}" data-at="${at}" style="--w:${d.width};--h:${Math.max(h, 60)}" title="${esc(decoName(kind))}" tabindex="0">${decorSvg(kind, d.width, { label: esc(decoName(kind)) })}</div>`;
  }
  const w = engine.item(slot);
  const held = ui.held?.kind === 'item' && ui.held.id === slot ? ' held' : '';
  return `<button class="book${held}" data-id="${slot}" data-row="${row ?? ''}" data-at="${at ?? ''}" style="--w:${w.spine.width};--h:${w.spine.height}" aria-label="${esc(`${w.title}, ${w.author}, ${w.year}`)}">${spineHtml(slot)}</button>`;
}

// ------------------------------------------------------------------------------------- render

/** The shelf's unit in pixels: the bookcase as wide as the window allows, up to 1.4 times its units. */
function setScale() {
  const phone = innerWidth < 900;
  const avail = phone ? Math.min(innerWidth - 12, 560) : Math.min(innerWidth - 340 - 20 - 40, 760);
  const u = Math.max(0.6, Math.min(phone ? 1.4 : 1.75, (avail - 26) / W.shelf.width));
  document.documentElement.style.setProperty('--u', u.toFixed(3));
  document.documentElement.style.setProperty('--bu', (u * (phone ? 0.7 : 0.74)).toFixed(3));
}

function render() {
  if (!st) return;
  setScale();
  const score = engine.score(st);
  ui.score = score;
  $('day').textContent = t('bar.day', { day: st.day });
  $('score').textContent = score.total;
  $('score-wrap').hidden = !settings.score;
  renderBookcase(score);
  renderBox();
  document.documentElement.style.setProperty('--box-h', `${$('box').offsetHeight}px`);
  renderTray();
  renderVisitor();
  renderNotebook($('notebook'), score);
  renderGuide(score);
  requestAnimationFrame(() => renderRibbons(score));
}

function renderBookcase() {
  const rows = [];
  for (let r = 0; r < W.shelf.rows; r++) {
    if (r < st.open) {
      const slots = st.rows[r].map((s, at) => slotHtml(s, r, at)).join('');
      const fillPct = Math.round((engine.rowWidth(st.rows[r]) / W.shelf.width) * 100);
      rows.push(`<div class="shelf" data-row="${r}" aria-label="${esc(t('shelf.label', { n: r + 1 }))}"><div class="slots">${slots}${st.rows[r].length ? '' : `<p class="shelf-empty">${esc(r === 0 && st.day <= 1 ? t('shelf.drop') : t('shelf.empty'))}</p>`}</div><div class="board"><span class="fill" style="width:${fillPct}%"></span></div><div class="ribbons"></div></div>`);
    } else if (r === st.open) {
      rows.push(`<div class="shelf locked"><div class="slots"><p class="shelf-empty">${esc(t('shelf.locked'))}</p></div><div class="board"></div></div>`);
    }
  }
  $('bookcase').innerHTML = rows.join('');
}

function renderRibbons(score) {
  for (const shelf of document.querySelectorAll('.shelf[data-row]')) {
    const r = Number(shelf.dataset.row);
    const box = shelf.querySelector('.ribbons');
    if (!settings.names) { box.innerHTML = ''; box.style.height = '0'; continue; }
    const kids = [...shelf.querySelectorAll('.slots > [data-at]')];
    const base = shelf.querySelector('.slots').getBoundingClientRect().left;
    const hs = score.harmonies.filter((h) => h.row === r).sort((a, b) => b.points - a.points);
    const lanes = [];
    const out = [];
    for (const h of hs) {
      const a = kids[h.start]?.getBoundingClientRect(); const b = kids[h.end - 1]?.getBoundingClientRect();
      if (!a || !b) continue;
      // A ribbon as wide as its books, or as its name if that is wider (kept on the shelf).
      const name = `${harmonyName(h)}${settings.score ? ` ${h.points}` : ''}`;
      const shelfW = shelf.querySelector('.slots').clientWidth;
      const span = b.right - a.left;
      const want = Math.min(shelfW, Math.max(span, name.length * 6.4 + 16));
      const left = Math.max(0, Math.min(a.left - base - (want - span) / 2, shelfW - want)); const right = left + want;
      let lane = lanes.findIndex((end) => end <= left - 2);
      if (lane < 0) { if (lanes.length >= 3) continue; lanes.push(0); lane = lanes.length - 1; }
      lanes[lane] = right;
      out.push(`<span class="ribbon k-${h.kind}" style="left:${left.toFixed(1)}px;width:${(right - left).toFixed(1)}px;top:${lane * 19}px" title="${esc(harmonyName(h))}"><span>${esc(harmonyName(h))}${settings.score ? ` <b>${h.points}</b>` : ''}</span></span>`);
    }
    box.style.height = `${Math.max(lanes.length, 1) * 19}px`;
    box.innerHTML = out.join('');
  }
}

function renderBox() {
  const n = st.box.length;
  const canOpen = n < W.box.limit && st.deck.length > 0;
  const books = st.box.map((id) => slotHtml(id, null, null)).join('');
  const held = heldStrip();
  const head = `${held}<h2>${esc(t('box.title'))} <small>${esc(n ? (n === 1 ? t('box.count1') : t('box.count', { n })) : t('box.empty'))}</small></h2>`;
  let foot = '';
  if (!n) {
    foot = st.deck.length
      ? `<div class="box-actions"><button class="btn" data-act="endday">${esc(t('box.endday'))}</button><button class="btn primary" data-act="open">${esc(t('box.next'))}</button></div>`
      : `<p class="note">${esc(t('box.none'))}</p><div class="box-actions"><button class="btn primary" data-act="endday">${esc(t('box.endday'))}</button></div>`;
  } else if (canOpen) {
    foot = `<div class="box-actions"><button class="btn quiet" data-act="open">${esc(t('box.next'))}</button></div>`;
  }
  $('box').innerHTML = `${head}<div class="crate" aria-label="${esc(t('box.title'))}">${books || `<p class="crate-empty">${esc(t('box.empty'))}</p>`}</div>${foot}`;
}

/** On a touch screen, what is in hand shows above the box (the card would cover the shelves). */
function heldStrip() {
  if (!ui.held || !(touchy.matches || innerWidth < 900)) return '';
  if (ui.held.kind === 'item') {
    const w = engine.item(ui.held.id);
    return `<div class="held-strip"><p><b>${esc(t('held.title'))}:</b> ${esc(w.title)} <span class="note">· ${esc(nameText(w.author))}, ${w.year}</span></p><p><button class="btn small" data-act="about">${esc(t('held.about'))}</button> <button class="btn small quiet" data-act="putdown">${esc(t('held.down'))}</button></p></div>`;
  }
  const kind = ui.held.deco || st.rows[ui.held.row][ui.held.at].slice(1);
  return `<div class="held-strip"><p><b>${esc(t('held.title'))}:</b> ${esc(decoName(kind))}</p><p><button class="btn small quiet" data-act="putdown">${esc(t('held.down'))}</button></p></div>`;
}

function renderTray() {
  const kinds = W.decorations.filter((d) => (st.stock[d.id] || 0) > 0);
  const items = kinds.map((d) => {
    const h = decorHeight(d.id, d.width);
    const held = ui.held?.kind === 'stock' && ui.held.deco === d.id ? ' held' : '';
    return `<button class="stock${held}${d.id === 'space' ? ' gap' : ''}" data-stock="${d.id}" style="--w:${d.width};--h:${Math.max(h, 30)}" title="${esc(decoName(d.id))}" aria-label="${esc(decoName(d.id))}">${decorSvg(d.id, d.width, { label: esc(decoName(d.id)) })}<span class="count" title="${esc(t('tray.left', { n: st.stock[d.id] }))}">×${st.stock[d.id]}</span><span class="stock-name">${esc(decoName(d.id))}</span></button>`;
  }).join('');
  $('tray').innerHTML = `<h2>${esc(t('tray.title'))}</h2><div class="stock-row">${items}</div><p class="note">${esc(t('tray.hint'))}</p>`;
}

function renderVisitor() {
  const el = $('visitor');
  const v = st.visitor ? W.visitors.byId.get(st.visitor.id) : null;
  if (v) {
    const n = engine.collection(st.setup.collection).length;   // (warm the cache; no use)
    void n;
    el.hidden = false;
    el.className = 'visitor waiting';
    el.innerHTML = `<div class="who" aria-hidden="true">${esc(text(v.name).charAt(0))}</div><div><h2>${esc(text(v.name))}</h2><p>“${esc(text(v.text))}”</p><p class="note">${esc(t('visitor.need', { n: v.n, what: label(v.facet, v.value) }))}</p></div>`;
  } else if (ui.pleased) {
    const p = W.visitors.byId.get(ui.pleased);
    el.hidden = false;
    el.className = 'visitor pleased';
    el.innerHTML = `<div class="who" aria-hidden="true">${esc(text(p.name).charAt(0))}</div><div><h2>${esc(text(p.name))}</h2><p>“${esc(text(p.thanks))}”</p>${p.gift ? `<p class="note">${esc(t('visitor.gift', { gift: decoName(p.gift) }))}</p>` : ''}</div>`;
  } else el.hidden = true;
}

/** What the notebook says: the harmony now, every harmony found so far, the visitors, the back room. */
function renderNotebook(el, score) {
  const now = score.harmonies.slice().sort((a, b) => a.row - b.row || a.start - b.start);
  const found = Object.entries(st.found).sort((a, b) => a[1].day - b[1].day || (a[0] < b[0] ? -1 : 1));
  const nowHtml = now.length ? `<ul class="hlist">${now.map((h) => `<li class="k-${h.kind}"><span class="hn">${esc(harmonyName(h))}</span><span class="hm">${esc(t('note.shelf', { n: h.row + 1 }))} · ${esc(t('note.books', { n: h.length }))}${settings.score ? ` · <b>${esc(t('note.pts', { n: h.points }))}</b>` : ''}</span></li>`).join('')}</ul>` : `<p class="note">${esc(t('note.none'))}</p>`;
  const foundHtml = found.length ? `<ul class="hlist found">${found.map(([key, f]) => `<li><span class="hn">${esc(harmonyName({ ...f, criterion: f.criterion, length: f.length }))}</span><span class="hm">${esc(t('note.day', { day: f.day }))}${settings.score ? ` · <b>${esc(t('note.pts', { n: f.best }))}</b>` : ''}</span></li>`).join('')}</ul>` : `<p class="note">${esc(t('note.none'))}</p>`;
  const visitors = st.visitors.length ? `<h3>${esc(t('note.visitors'))}</h3><ul class="plain">${st.visitors.map((id) => `<li>${esc(text(W.visitors.byId.get(id).name))}</li>`).join('')}</ul>` : '';
  const back = `<h3>${esc(t('note.backroom'))}</h3>${st.reserve.length ? `<ul class="plain">${st.reserve.map((id) => `<li>${esc(engine.item(id).title)} <button class="link" data-unstore="${id}">${esc(t('note.take'))}</button></li>`).join('')}</ul>` : `<p class="note">${esc(t('note.backroom.none'))}</p>`}`;
  el.innerHTML = `<h2>${esc(t('note.title'))}</h2>${settings.score ? `<p class="total">${esc(t('note.total', { n: score.total }))}</p>` : ''}
<h3>${esc(t('note.now'))}</h3>${nowHtml}<h3>${esc(t('note.found'))} <small>${found.length}</small></h3>${foundHtml}${visitors}${back}
<details class="how"><summary>${esc(t('note.how'))}</summary><p>${esc(t('note.how.text'))}</p></details>
<details class="how"><summary>${esc(t('about.title'))}</summary><p>${esc(t('about.text'))}</p></details>`;
}

const TIPS = ['author', 'colour', 'years', 'hue', 'genre', 'lang', 'heights', 'titles', 'surnames', 'country', 'century', 'series', 'light', 'stripes', 'mirror', 'skyline', 'form'];
function renderGuide(score) {
  const g = $('guide');
  g.hidden = !settings.guide;
  let msg;
  const placed = st.rows.some((r) => r.length);
  if (ui.held?.kind === 'item') msg = t('guide.selected', { title: engine.item(ui.held.id).title });
  else if (ui.held) msg = t('guide.selected.deco', { name: decoName(ui.held.deco || st.rows[ui.held.row][ui.held.at].slice(1)) });
  else if (!placed) msg = touchy.matches ? t('guide.start.touch') : t('guide.start');
  else if (!Object.keys(st.found).length) msg = t('guide.more');
  else if (ui.guideNote) msg = ui.guideNote;
  else if (!st.box.length) msg = t('guide.empty');
  else if (st.open >= W.shelf.rows && engine.fill(st) > 0.93) msg = t('guide.allfull');
  else if (engine.fill(st) > 0.85 && st.open < W.shelf.rows) msg = t('guide.full');
  else {
    const missing = TIPS.filter((id) => !Object.values(st.found).some((f) => f.criterion === id));
    msg = missing.length ? t('guide.tip', { tip: t(`tip.${missing[0]}`) }) : t('guide.more');
  }
  g.textContent = msg;
  void score;
}

// ------------------------------------------------------------------------------------- moves

function friendly(e) {
  const m = String(e.message || e);
  if (/is full/.test(m)) return t('shelf.full');
  if (/unpack the box/.test(m)) return t('box.wait');
  return t('err', { msg: m });
}

function act(cmd) {
  try { engine.apply(st, cmd); } catch (e) { toast(friendly(e)); return false; }
  ui.held = null;
  hideCard();
  saveGame();
  const news = st.news.slice();
  ui.guideNote = null;
  if (cmd.type === 'open') ui.pleased = null;
  render();
  afterNews(news, cmd);
  return true;
}

function afterNews(news, cmd) {
  const made = news.filter((n) => n.type === 'harmony');
  if (['put', 'deco', 'shift'].includes(cmd.type)) tapSound();
  if (made.length) {
    const best = made.reduce((a, b) => (b.points > a.points ? b : a));
    setTimeout(() => chime(Math.min(8, best.end - best.start + 1)), 90);
    for (const h of made) sparkle(h.row, h.start, h.end);
    const firsts = made.filter((h) => h.first);
    if (firsts.length) {
      const all = ui.score.harmonies;
      const names = firsts.map((f) => all.find((x) => x.key === f.key && x.row === f.row && x.start === f.start)).filter(Boolean).map(harmonyName);
      if (names.length) toast(t('toast.new', { name: names.join(' · ') }), 'new');
      if (Object.keys(st.found).length <= firsts.length) { ui.guideNote = t('guide.harmony'); renderGuide(ui.score); }
    }
  }
  for (const n of news) {
    if (n.type === 'pleased') { ui.pleased = n.visitor; bell(); const v = W.visitors.byId.get(n.visitor); toast(`${text(v.name)}: “${text(v.thanks)}”`, 'gift'); renderVisitor(); }
    if (n.type === 'reward') { bell(); toast(t('reward', { gift: decoName(n.give) }), 'gift'); }
    if (n.type === 'shelf') toast(t('toast.shelf'), 'new');
    if (n.type === 'visitor') { const v = W.visitors.byId.get(n.visitor); toast(`${text(v.name)}: “${text(v.text)}”`, 'visitor'); }
  }
}

function sparkle(row, start, end) {
  if (!settings.sparkle || reduced.matches) return;
  const shelf = document.querySelector(`.shelf[data-row="${row}"]`);
  if (!shelf) return;
  const kids = [...shelf.querySelectorAll('.slots > [data-at]')].slice(start, end);
  for (const k of kids) {
    k.classList.add('glow');
    setTimeout(() => k.classList.remove('glow'), 1400);
    const r = k.getBoundingClientRect(); const s = shelf.getBoundingClientRect();
    for (let i = 0; i < 2; i++) {
      const sp = document.createElement('span');
      sp.className = 'spark';
      sp.style.left = `${r.left - s.left + Math.random() * r.width}px`;
      sp.style.top = `${r.top - s.top + Math.random() * r.height * 0.6}px`;
      sp.style.animationDelay = `${Math.random() * 0.35}s`;
      shelf.appendChild(sp);
      setTimeout(() => sp.remove(), 1600);
    }
  }
}

// ------------------------------------------------------------------------------------- drag and tap

let drag = null;
function sourceOf(el) {
  if (el.classList.contains('book')) return { kind: 'item', id: el.dataset.id };
  if (el.classList.contains('stock')) return { kind: 'stock', deco: el.dataset.stock };
  if (el.classList.contains('deco')) return { kind: 'slot', row: Number(el.dataset.row), at: Number(el.dataset.at) };
  return null;
}
const widthOfSource = (src) => (src.kind === 'item' ? engine.item(src.id).spine.width : src.kind === 'stock' ? W.decorationById.get(src.deco).width : engine.widthOf(st.rows[src.row][src.at]));

function insertIndex(shelf, x, skip) {
  const kids = [...shelf.querySelectorAll('.slots > [data-at]')].filter((k) => k !== skip);
  for (let i = 0; i < kids.length; i++) { const r = kids[i].getBoundingClientRect(); if (x < r.left + r.width / 2) return { at: i, kids }; }
  return { at: kids.length, kids };
}

/** Where a drop at (x, y) would go: a shelf slot, the box, the tray, or nowhere. */
function targetAt(x, y, src, skip) {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  const shelf = el.closest('.shelf[data-row]');
  if (shelf) {
    const row = Number(shelf.dataset.row);
    const { at, kids } = insertIndex(shelf, x, skip);
    const same = (src.kind === 'item' && engine.whereIs(st, src.id)?.row === row) || (src.kind === 'slot' && src.row === row);
    const fits = engine.rowWidth(st.rows[row]) - (same ? widthOfSource(src) : 0) + widthOfSource(src) <= W.shelf.width;
    return { shelf, row, at, kids, fits };
  }
  if (el.closest('#box')) return { box: true };
  if (el.closest('#tray')) return { tray: true };
  return null;
}

function commandFor(src, target) {
  if (!target) return null;
  if (target.row !== undefined) {
    if (src.kind === 'item') return { type: 'put', item: src.id, row: target.row, at: target.at };
    if (src.kind === 'stock') return { type: 'deco', kind: src.deco, row: target.row, at: target.at };
    return { type: 'shift', row: src.row, at: src.at, to: target.row, toAt: target.at };
  }
  if (target.box && src.kind === 'item' && !st.box.includes(src.id)) return { type: 'back', item: src.id };
  if ((target.box || target.tray) && src.kind === 'slot') return { type: 'undeco', row: src.row, at: src.at };
  return null;
}

function showMarker(target, src) {
  clearMarker();
  if (!target || target.row === undefined) {
    if (target?.box) $('box').classList.add('drop-ok');
    if (target?.tray && src.kind === 'slot') $('tray').classList.add('drop-ok');
    return;
  }
  const slots = target.shelf.querySelector('.slots');
  const base = slots.getBoundingClientRect();
  const k = target.kids;
  const x = target.at < k.length ? k[target.at].getBoundingClientRect().left - base.left : (k.length ? k[k.length - 1].getBoundingClientRect().right - base.left : 4);
  const m = document.createElement('div');
  m.className = `marker${target.fits ? '' : ' full'}`;
  m.style.left = `${Math.max(0, x - 2)}px`;
  let tip = '';
  if (!target.fits) tip = t('shelf.full');
  else if (settings.hints && src.kind === 'item') {
    const p = engine.preview(st, src.id, target.row, target.at);
    if (p && p.made.length) {
      m.classList.add('good');
      const best = p.made.reduce((a, b) => (b.points > a.points ? b : a));
      tip = `${harmonyName(best)}${settings.score ? ` +${Math.max(0, p.delta)}` : ''}`;
    }
  }
  if (tip) m.innerHTML = `<span>${esc(tip)}</span>`;
  slots.appendChild(m);
}
function clearMarker() {
  document.querySelectorAll('.marker').forEach((m) => m.remove());
  $('box')?.classList.remove('drop-ok'); $('tray')?.classList.remove('drop-ok');
}

function onDown(e) {
  if (e.button > 0) return;
  const el = e.target.closest('.book, .stock, .deco');
  if (!el || !st) return;
  const src = sourceOf(el);
  if (!src) return;
  drag = { src, el, x0: e.clientX, y0: e.clientY, t0: performance.now(), started: false, touch: e.pointerType !== 'mouse', id: e.pointerId };
}
function startDrag(e) {
  drag.started = true;
  hideCard();
  const ghost = drag.el.cloneNode(true);
  ghost.classList.add('ghost');
  const r = drag.el.getBoundingClientRect();
  ghost.style.width = `${r.width}px`; ghost.style.height = `${r.height}px`;
  drag.dx = e.clientX - r.left; drag.dy = e.clientY - r.top;
  document.body.appendChild(ghost);
  drag.ghost = ghost;
  drag.el.classList.add('lifted');
  document.body.classList.add('dragging');
}
function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0; const dy = e.clientY - drag.y0;
  if (!drag.started) {
    const far = Math.hypot(dx, dy) > (drag.touch ? 8 : 4);
    if (!far) return;
    // On a touch screen a quick vertical swipe scrolls the page; a held or sideways move drags.
    if (drag.touch && performance.now() - drag.t0 < 160 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
    startDrag(e);
  }
  drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px, ${e.clientY - drag.dy}px) rotate(-4deg)`;
  const target = targetAt(e.clientX, e.clientY, drag.src, drag.el);
  const key = target ? `${target.row ?? (target.box ? 'b' : 't')}:${target.at ?? ''}:${target.fits}` : '';
  if (key !== drag.key) { drag.key = key; drag.target = target; showMarker(target, drag.src); }
  // Near the top or bottom of the window, the page scrolls along.
  const edge = 60;
  if (e.clientY < edge) window.scrollBy(0, -12); else if (e.clientY > innerHeight - edge) window.scrollBy(0, 12);
}
function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (!d.started) { onTap(d.el, d.src); return; }
  d.ghost.remove();
  d.el.classList.remove('lifted');
  document.body.classList.remove('dragging');
  clearMarker();
  const target = targetAt(e.clientX, e.clientY, d.src, d.el);
  if (target?.row !== undefined && !target.fits) { toast(t('shelf.full')); return; }
  const cmd = commandFor(d.src, target);
  if (cmd) act(cmd);
}
function onCancel() {
  if (!drag) return;
  if (drag.ghost) drag.ghost.remove();
  drag.el?.classList.remove('lifted');
  document.body.classList.remove('dragging');
  clearMarker();
  drag = null;
}
// While a drag is on, a touch moving does not scroll the page.
document.addEventListener('touchmove', (e) => { if (drag?.started) e.preventDefault(); }, { passive: false });

/** A tap: on a book, take it in hand (and show its card); on a place, put what is in hand there. */
function onTap(el, src) {
  if (ui.held && src.kind === 'item' && ui.held.kind === 'item' && ui.held.id === src.id) { ui.held = null; hideCard(); render(); return; }
  if (ui.held && el.closest('.shelf[data-row]')) { placeHeld(el.closest('.shelf[data-row]'), el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2 + 0.1); return; }
  ui.held = src;
  render();
  if (src.kind === 'item' && !(touchy.matches || innerWidth < 900)) showCard(src.id, true, el);
}
function placeHeld(shelf, x) {
  const held = ui.held;
  const skip = held.kind === 'item' ? shelf.querySelector(`.book[data-id="${held.id}"]`) : held.kind === 'slot' ? shelf.querySelector(`.deco[data-row="${held.row}"][data-at="${held.at}"]`) : null;
  const { at } = insertIndex(shelf, x, skip);
  const row = Number(shelf.dataset.row);
  const cmd = commandFor(held, { row, at });
  if (cmd) act(cmd);
}

function onClick(e) {
  const a = e.target.closest('[data-act]');
  if (a) {
    const k = a.dataset.act;
    if (k === 'open') act({ type: 'open' });
    if (k === 'endday') openDay();
    if (k === 'back' && ui.card) act({ type: 'back', item: ui.card });
    if (k === 'away' && ui.card) act({ type: 'store', item: ui.card });
    if (k === 'hold' && ui.card) { ui.held = { kind: 'item', id: ui.card }; render(); showCard(ui.card, true); }
    if (k === 'close-card') { if (!(touchy.matches || innerWidth < 900)) ui.held = null; hideCard(); render(); }
    if (k === 'about' && ui.held?.kind === 'item') showCard(ui.held.id, true);
    if (k === 'putdown') { ui.held = null; hideCard(); render(); }
    return;
  }
  const un = e.target.closest('[data-unstore]');
  if (un) { act({ type: 'unstore', item: un.dataset.unstore }); return; }
  // With something in hand, a tap on a shelf's empty part or on the box puts it there.
  if (ui.held && !e.target.closest('.book, .stock, .deco')) {
    const shelf = e.target.closest('.shelf[data-row]');
    if (shelf) { placeHeld(shelf, e.clientX); return; }
    if (e.target.closest('#box') && ui.held.kind === 'item' && !st.box.includes(ui.held.id)) { act({ type: 'back', item: ui.held.id }); return; }
    if (e.target.closest('#box, #tray') && ui.held.kind === 'slot') { act({ type: 'undeco', row: ui.held.row, at: ui.held.at }); return; }
  }
}

// ------------------------------------------------------------------------------------- the card

function showCard(id, pinned = false, near = null) {
  const w = engine.item(id);
  ui.card = id;
  const c = $('card');
  const chips = [];
  for (const g of w.tags.genre || []) chips.push(label('genre', g));
  chips.push(label('form', w.tags.form));
  const facts = [
    [t('facet.lang'), label('lang', w.tags.lang)],
    w.tags.country ? [t('facet.country'), label('country', w.tags.country)] : null,
    [t('facet.century'), label('century', w.tags.century)],
    w.tags.series?.length ? [t('facet.series'), w.tags.series.map((s) => label('series', s)).join(', ')] : null,
    [t('facet.colour'), label('colour', w.tags.colour)],
  ].filter(Boolean);
  const where = engine.whereIs(st, id);
  const alt = L() === 'it' && w.title_it ? t('card.italian', { title: w.title_it }) : w.title_en && L() === 'en' ? t('card.original', { title: w.title_en }) : '';
  c.innerHTML = `<button class="x" data-act="close-card" aria-label="${esc(t('card.close'))}">×</button>
<div class="card-body"><div class="card-spine" style="--w:${w.spine.width};--h:${w.spine.height}">${spineHtml(id)}</div><div>
<h3>${esc(w.title)}</h3>${w.full && w.full !== w.title ? `<p class="sub">${esc(w.full.slice(w.title.length).replace(/^[\s;:,.—–-]+/, ''))}</p>` : ''}${alt ? `<p class="alt">${esc(alt)}</p>` : ''}${w.note ? `<p class="context">${esc(text(w.note))}</p>` : ''}
<p class="by">${esc(t('card.by', { author: nameText(w.author) }))} · ${esc(t('card.year', { year: w.year < 0 ? `${-w.year} ${L() === 'it' ? 'a.C.' : 'BC'}` : w.year }))}</p>
<p class="chips">${chips.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</p>
<dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<p class="links"><a href="https://www.gutenberg.org/ebooks/${w.refs.gutenberg}" target="_blank" rel="noopener">${esc(t('card.read'))}</a> · <a href="https://www.wikidata.org/wiki/${w.refs.wikidata}" target="_blank" rel="noopener">${esc(t('card.wikidata'))} ${esc(w.refs.wikidata)}</a>${w.refs.wikidata_match ? ` <small>(${esc(t('card.matched'))})</small>` : ''}</p>
${pinned ? `<p class="card-actions">${where?.row !== undefined ? `<button class="btn" data-act="back">${esc(t('card.back'))}</button>` : ''}<button class="btn quiet" data-act="away">${esc(t('card.away'))}</button></p>` : ''}
</div></div>`;
  c.hidden = false;
  c.classList.toggle('pinned', pinned);
  if (near && !touchy.matches && innerWidth >= 900) {
    // Beside the bookcase, level with the book: never over the shelves.
    const r = near.getBoundingClientRect();
    const bc = $('bookcase').getBoundingClientRect();
    const cw = Math.min(360, innerWidth - 24);
    const left = bc.left - cw - 14 >= 12 ? bc.left - cw - 14 : bc.right + 14 + cw <= innerWidth ? bc.right + 14 : 12;
    c.style.left = `${left}px`;
    c.style.top = `${Math.min(innerHeight - c.offsetHeight - 12, Math.max(64, r.top - 10))}px`;
    c.classList.add('floating');
  } else { c.style.left = ''; c.style.top = ''; c.classList.remove('floating'); }
}
function hideCard() { $('card').hidden = true; ui.card = null; }

function onOver(e) {
  if (drag || touchy.matches || ui.held) return;
  const b = e.target.closest('.book');
  if (b) showCard(b.dataset.id, false, b);
}
function onOut(e) {
  if (drag || touchy.matches || ui.held) return;
  const b = e.target.closest('.book');
  if (b && !b.contains(e.relatedTarget)) hideCard();
}

// ------------------------------------------------------------------------------------- toasts

function toast(msg, kind = '') {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  el.addEventListener('click', () => el.remove());
  box.replaceChildren(el);
  // On a phone it sits over the top bar: a shorter while, and gone at the next touch elsewhere.
  const phone = innerWidth < 900;
  if (phone) setTimeout(() => document.addEventListener('pointerdown', () => el.remove(), { once: true }), 400);
  setTimeout(() => el.classList.add('out'), phone ? 2600 : 3800);
  setTimeout(() => el.remove(), phone ? 3200 : 4400);
}

// ------------------------------------------------------------------------------------- the day, the photo, sharing

function shareLink() { return `${location.origin}${location.pathname}#lib=${encode(engine.save(st))}`; }

const photoCaption = () => t('photo.caption', { title: t('app.title'), day: st.day, harmony: ui.score?.total ?? 0 });

async function photoBlob() {
  const rows = st.rows.slice(0, st.open).map((row) => row.map((s) => (isDeco(s) ? { deco: s.slice(1), width: W.decorationById.get(s.slice(1)).width } : { book: bookOf(s) })));
  const caption = photoCaption();
  return photoPng(rows, { width: W.shelf.width, caption, base: location.href });
}

async function openDay() {
  const d = $('dlg-day');
  const next = st.deck.length && st.box.length < W.box.limit;
  d.innerHTML = `<form method="dialog"><h2>${esc(t('day.title', { day: st.day }))}</h2>
<div class="photo-frame"><p class="note">${esc(t('day.making'))}</p></div>
<p><a class="btn primary" id="save-photo" download="loose-order-day-${st.day}.png" href="#" aria-disabled="true">${esc(t('day.save'))}</a></p>
<h3>${esc(t('day.code'))}</h3><p class="note">${esc(t('day.code.hint'))}</p>
<p class="share"><input id="share-link" readonly value="${esc(shareLink())}" aria-label="${esc(t('day.code'))}"><button type="button" class="btn" id="copy-link">${esc(t('day.copy'))}</button></p>
<p class="dlg-actions"><button class="btn" value="close">${esc(t('day.close'))}</button>${next ? `<button class="btn primary" value="next">${esc(t('day.next', { day: st.day + 1 }))}</button>` : ''}</p></form>`;
  d.showModal();
  d.onclose = () => { if (d.returnValue === 'next') act({ type: 'open' }); };
  $('copy-link').onclick = async () => {
    const inp = $('share-link'); inp.select();
    try { await navigator.clipboard.writeText(inp.value); } catch { document.execCommand?.('copy'); }
    $('copy-link').textContent = t('day.copied');
  };
  try {
    const blob = await photoBlob();
    ui.lastPhoto = blob;
    const url = URL.createObjectURL(blob);
    d.querySelector('.photo-frame').innerHTML = `<img src="${url}" alt="${esc(t('day.title', { day: st.day }))}">`;
    const a = $('save-photo'); a.href = url; a.removeAttribute('aria-disabled');
  } catch (e) {
    d.querySelector('.photo-frame').innerHTML = `<p class="note">${esc(t('err', { msg: e.message }))}</p>`;
  }
}

// ------------------------------------------------------------------------------------- settings

function saveSettings() { store.set(SETTINGS, JSON.stringify(settings)); }
function openSettings() {
  const d = $('dlg-settings');
  const box = (k) => `<label class="switch"><input type="checkbox" data-set="${k}" ${settings[k] ? 'checked' : ''}> <span>${esc(t(`set.${k}`))}</span></label>`;
  d.innerHTML = `<form method="dialog"><h2>${esc(t('set.title'))}</h2>
<fieldset><legend>${esc(t('set.lang'))}</legend>${LANGS.map((l) => `<label class="radio"><input type="radio" name="lang" value="${l}" ${L() === l ? 'checked' : ''}> ${l === 'en' ? 'English' : 'Italiano'}</label>`).join('')}</fieldset>
${['sound', 'sparkle', 'names', 'score', 'hints', 'guide'].map(box).join('')}
<p class="note">${esc(t('set.new'))}</p>
<p class="dlg-actions"><button class="btn primary" value="ok">${esc(t('set.done'))}</button></p></form>`;
  d.querySelectorAll('[data-set]').forEach((i) => i.addEventListener('change', () => { settings[i.dataset.set] = i.checked; saveSettings(); applySettings(); render(); }));
  d.querySelectorAll('[name=lang]').forEach((i) => i.addEventListener('change', () => { settings.lang = i.value; saveSettings(); applySettings(); words(); render(); openSettings(); }));
  if (!d.open) d.showModal();
}
function applySettings() {
  setLang(settings.lang || preferred());
  setSound(settings.sound);
  document.body.classList.toggle('no-sparkle', !settings.sparkle);
}

function openNotebook() {
  const d = $('dlg-notebook');
  d.innerHTML = '<form method="dialog"><div class="notebook"></div><p class="dlg-actions"><button class="btn primary" value="ok">OK</button></p></form>';
  renderNotebook(d.querySelector('.notebook'), ui.score);
  d.showModal();
}

// ------------------------------------------------------------------------------------- saving, starting

function saveGame() { store.set(SAVE, JSON.stringify(engine.save(st))); }
function loadSaved() {
  const raw = store.get(SAVE);
  if (!raw) return null;
  try { return engine.load(JSON.parse(raw)); } catch (e) { console.warn('the saved shop would not replay', e); return null; }
}

const WORDS = ['nook', 'attic', 'study', 'corner', 'lantern', 'willow', 'quill', 'ember', 'harbour', 'meadow', 'portico', 'cortile', 'soffitta', 'bottega'];
function randomSeed() {
  const a = new Uint32Array(2);
  (crypto?.getRandomValues ? crypto.getRandomValues(a) : a.set([Date.now() % 1e9, 7]));
  return `${WORDS[a[0] % WORDS.length]}-${(a[1] % 9000) + 1000}`;
}
const cleanSeed = (s) => String(s || '').replace(/[~|]/g, '').trim().slice(0, 40);

function startGame(state) {
  st = state;
  ui.held = null; ui.pleased = null; ui.guideNote = null;
  if (st.day === 0) engine.apply(st, { type: 'open' });
  saveGame();
  $('title').hidden = true;
  $('game').hidden = false;
  render();
  window.scrollTo(0, 0);
}

function words() {
  document.title = t('app.title');
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  renderTitle();
}

function renderTitle() {
  const saved = store.get(SAVE);
  let day = null;
  try { day = saved ? JSON.parse(saved).log.filter((c) => c.type === 'open').length : null; } catch { day = null; }
  const cols = [['', t('title.every')], ...W.collections.map((c) => [c.id, text(c.name)])];
  $('title-actions').innerHTML = `${day ? `<button class="btn primary big" data-title="continue">${esc(t('title.continue', { day }))}</button>` : ''}
<details class="newshop" ${day ? '' : 'open'}><summary class="btn ${day ? '' : 'primary big'}">${esc(day ? t('title.new') : t('title.open'))}</summary>
<div class="newshop-body"><label>${esc(t('title.which'))} <select id="new-collection">${cols.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select></label>
<label class="switch"><input type="checkbox" id="new-visitors" checked> <span>${esc(t('title.visitors'))}</span></label>
<label class="switch"><input type="checkbox" id="new-rewards" checked> <span>${esc(t('title.rewards'))}</span></label>
<label>${esc(t('title.seed'))} <input id="new-seed" value="${esc(randomSeed())}" maxlength="40"></label>
<button class="btn primary big" data-title="new">${esc(t('title.open'))}</button></div></details>
<button class="btn quiet" data-title="load">${esc(t('title.load'))}</button>
<p class="langs">${LANGS.map((l) => `<button class="link${L() === l ? ' on' : ''}" data-lang="${l}">${l === 'en' ? 'English' : 'Italiano'}</button>`).join(' · ')}</p>`;
}

function openLoad(prefill = '') {
  const d = $('dlg-load');
  d.innerHTML = `<form method="dialog"><h2>${esc(t('load.title'))}</h2><label>${esc(t('load.paste'))}<textarea id="load-code" rows="3">${esc(prefill)}</textarea></label><p class="note" id="load-err"></p>
<p class="dlg-actions"><button class="btn" value="cancel">${esc(t('card.close'))}</button><button class="btn primary" type="button" id="load-go">${esc(t('load.go'))}</button></p></form>`;
  d.showModal();
  $('load-go').onclick = () => {
    try {
      const saved = decode($('load-code').value);
      const s = engine.replay(saved.setup, saved.log);
      d.close();
      startGame(s);
    } catch { $('load-err').textContent = t('load.bad'); }
  };
}

function onTitleClick(e) {
  const b = e.target.closest('[data-title], [data-lang]');
  if (!b) return;
  if (b.dataset.lang) { settings.lang = b.dataset.lang; saveSettings(); applySettings(); words(); return; }
  const k = b.dataset.title;
  if (k === 'continue') { const s = loadSaved(); if (s) startGame(s); else toast(t('load.bad')); }
  if (k === 'new') {
    if (store.get(SAVE) && !confirm(t('title.replace'))) return;
    const s = engine.newGame({ seed: cleanSeed($('new-seed').value) || randomSeed(), collection: $('new-collection').value || null, visitors: $('new-visitors').checked, rewards: $('new-rewards').checked });
    startGame(s);
  }
  if (k === 'load') openLoad();
}

function goHome() { $('game').hidden = true; $('title').hidden = false; hideCard(); renderTitle(); window.scrollTo(0, 0); }

// ------------------------------------------------------------------------------------- start

async function main() {
  applySettings();
  document.getElementById('shared-defs').innerHTML = spineDefs();
  engine = await engineFromUrl(new URL('game/', location.href));
  W = engine.world;
  words();
  $('title').addEventListener('click', onTitleClick);
  $('game').addEventListener('pointerdown', onDown);
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onCancel);
  $('game').addEventListener('click', onClick);
  $('card').addEventListener('click', onClick);
  $('game').addEventListener('mouseover', onOver);
  $('game').addEventListener('mouseout', onOut);
  $('btn-notebook').onclick = openNotebook;
  $('btn-photo').onclick = openDay;
  $('btn-settings').onclick = openSettings;
  $('btn-home').onclick = goHome;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.held) { ui.held = null; hideCard(); render(); } });
  let rt = null;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (st && !$('game').hidden) { setScale(); renderRibbons(ui.score || engine.score(st)); } }, 120); });
  const m = /#lib=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (m) { history.replaceState(null, '', location.pathname); openLoad(m[1]); }
  $('loading').hidden = true;
  $('title').hidden = false;
  // For the play-through tests: the engine, the state, and moves by command.
  window.__shelves = {
    engine, get st() { return st; }, act, render, setLang: (l) => { settings.lang = l; applySettings(); words(); render(); },
    photo: async () => { const b = await photoBlob(); ui.lastPhoto = b; return b.size; }, harmonyName, share: () => shareLink(), caption: () => photoCaption(), ready: true,
  };
}
main().catch((e) => { $('loading').textContent = `The shop would not open: ${e.message}`; console.error(e); });
