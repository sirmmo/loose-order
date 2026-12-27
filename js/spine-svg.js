// Drawing a spine: an SVG of the book's spine (js/spine-model.js) in the shelf's units, with its
// title (and author) lettered up or down it in the binding's style. The same markup goes on the
// page and into the photo of the library (js/photo.js). Pure: strings in, string out.

export const FAMILIES = {
  fell: "'IM Fell English', 'Iowan Old Style', Georgia, serif",
  bodoni: "'Bodoni Moda', 'Didot', Georgia, serif",
  cormorant: "'Cormorant Garamond', Garamond, Georgia, serif",
  barlow: "'Barlow Condensed', 'Arial Narrow', sans-serif",
};
// How wide a letter is, on average, in ems, for each lettering: in small letters, and in capitals.
const ADVANCE = { fell: 0.46, bodoni: 0.5, cormorant: 0.43, barlow: 0.42 };
const ADVANCE_CAPS = { fell: 0.64, bodoni: 0.74, cormorant: 0.6, barlow: 0.5 };
const WEIGHT = { fell: 400, bodoni: 600, cormorant: 700, barlow: 600 };
const CAPS = { calf: false, labels: true, gilt: true, cloth: false, modern: true };
const SPACING = { fell: 0, bodoni: 0.06, cormorant: 0.01, barlow: 0.04 };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hsl = (c, dl = 0, ds = 0) => `hsl(${c.h} ${Math.round(Math.max(0, Math.min(1, c.s + ds)) * 100)}% ${Math.max(4, Math.min(97, c.l + dl))}%)`;
export const INKS = { gilt: '#e4c574', dark: '#2a2018', light: '#f4ecdc' };
const GILT_DEEP = '#a9853c';

/** The shared definitions every spine uses (shading, cloth weave, leather grain): once per SVG document. */
export function spineDefs() {
  return `<linearGradient id="sh-round" x1="0" x2="1" y1="0" y2="0">
  <stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".12" stop-color="#000" stop-opacity=".08"/>
  <stop offset=".38" stop-color="#fff" stop-opacity=".13"/><stop offset=".55" stop-color="#fff" stop-opacity=".05"/>
  <stop offset=".86" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>
<linearGradient id="sh-band" x1="0" x2="0" y1="0" y2="1">
  <stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
<pattern id="sh-weave" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 .5h3M.5 0v3" stroke="#000" stroke-opacity=".07" stroke-width=".6"/></pattern>
<pattern id="sh-grain" width="9" height="7" patternUnits="userSpaceOnUse"><path d="M1 2c2-1 3 1 5 0M3 5.5c1.5-.8 3 .6 5-.2" stroke="#000" stroke-opacity=".09" stroke-width=".7" fill="none"/></pattern>`;
}

/**
 * A title broken at spaces into `n` lines (1 to 3) whose longest is as short as it can be, or null
 * when it has too few words.
 */
export function splitLines(t, n) {
  if (n === 1) return [t];
  const spaces = [];
  for (let i = 0; i < t.length; i++) if (t[i] === ' ') spaces.push(i);
  if (spaces.length < n - 1) return null;
  let best = null; let bestLen = Infinity;
  const consider = (cuts) => {
    const lines = []; let from = 0;
    for (const c of cuts) { lines.push(t.slice(from, c)); from = c + 1; }
    lines.push(t.slice(from));
    const len = Math.max(...lines.map((l) => l.length));
    if (len < bestLen) { bestLen = len; best = lines; }
  };
  if (n === 2) for (const a of spaces) consider([a]);
  else for (let i = 0; i < spaces.length; i++) for (let j = i + 1; j < spaces.length; j++) consider([spaces[i], spaces[j]]);
  return best;
}

// How large the letters may be across the spine, as a share of its width: one line, two lines
// side by side, three (only on a wide spine); capitals need less room across than small letters
// with their ascenders and descenders.
const ACROSS = { caps: [0.56, 0.48, 0.31], lower: [0.56, 0.44, 0.29] };
const LINE_GAP = 1.04;   // between two lines' centres, in ems
const THREE_LINES = 24;  // the least width (in the shelf's units, inside the margins) for three lines
// A shortened title does not end on a little word ("The Life and…").
const LITTLE = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'in', 'on', 'to', 'by', 'for', 'with', 'from', 'at', 'il', 'lo', 'la', 'i', 'gli', 'le', 'l', 'un', 'una', 'di', 'del', 'della', 'dei', 'e', 'ed', 'o', 'da', 'in', 'per', 'con', 'les', 'des', 'du', 'de', 'et', 'der', 'die', 'das', 'und', 'von', 'el', 'los', 'las', 'y']);

/**
 * How a text is lettered along a spine: { size, lines }. As large as fits, on one line, or on two
 * side by side (three on a wide spine) when that makes the letters clearly larger; the whole text
 * whenever it fits at `min` or larger (or as large as a narrow spine allows). Only beyond that is it shortened, at a word if it can be,
 * with an ellipsis (then `short` is true), or, with `whole`, left off (null).
 */
export function fitLettering(text, { y0, y1, width, font, caps, max = 15, min = 6, whole = false }) {
  const t = caps ? text.toLocaleUpperCase() : text;
  const avail = y1 - y0;
  const adv = (caps ? ADVANCE_CAPS : ADVANCE)[font] + SPACING[font];
  const across = ACROSS[caps ? 'caps' : 'lower'];
  // On the narrowest spines even one line cannot be `min` across: as large as they allow, then.
  const least = Math.min(min, width * across[0]);
  const layout = (s) => {
    let best = null;
    for (let n = 1; n <= (width >= THREE_LINES ? 3 : 2); n++) {
      const lines = splitLines(s, n);
      if (!lines) break;
      const size = Math.min(max, width * across[n - 1], avail / (Math.max(...lines.map((l) => l.length)) * adv));
      // Another line only when it makes the letters a good deal larger, or large enough at all.
      if (!best || size > best.size * 1.12 || (best.size < least && size > best.size)) best = { size, lines };
    }
    return best;
  };
  const full = layout(t);
  if (full.size >= least) return full;
  if (whole) return null;   // a name that does not fit whole is better left off
  // Shortened at a word: the most words that fit at the least size, not ending on a little word.
  const words = t.split(' ');
  const little = (w) => LITTLE.has(w.toLowerCase().replace(/[^\p{L}]/gu, ''));
  for (let k = words.length - 1; k >= 1; k--) {
    const kept = words.slice(0, k);
    while (kept.length > 1 && little(kept[kept.length - 1])) kept.pop();
    if (kept.length === 1 && little(kept[0])) break;
    const s = `${kept.join(' ').replace(/[\s,;:.–—-]+$/, '')}…`;
    const l = layout(s);
    if (l.size >= least) return { size: l.size, lines: l.lines, short: true };
  }
  // A single long word: cut it, on one line at the least size.
  let s = t;
  while (s.length > 2 && `${s}…`.length * least * adv > avail) s = s.slice(0, -1);
  return { size: least, lines: [s.length < t.length ? `${s.trimEnd()}…` : s], short: s.length < t.length };
}

/**
 * Lettering along the spine, centred on x, between y0 and y1 (fitLettering says how): SVG <text>s.
 */
export function lettering(text, { x, y0, y1, width, font, caps, fill, dir, max = 15, min = 6, weight, whole = false }) {
  const fit = fitLettering(text, { y0, y1, width, font, caps, max, min, whole });
  if (!fit) return '';
  const { size, lines } = fit;
  const cy = (y0 + y1) / 2;
  const rot = dir === 'up' ? -90 : 90;
  const gap = size * (lines.length > 1 ? LINE_GAP : 1.08);
  return lines.map((ln, i) => {
    // Across the spine, the lines sit side by side; the first nearest the spine's top edge as it reads.
    const off = (i - (lines.length - 1) / 2) * gap * (dir === 'up' ? 1 : -1);
    return `<text x="0" y="0" transform="translate(${(x + off).toFixed(2)} ${cy.toFixed(2)}) rotate(${rot})" text-anchor="middle" dominant-baseline="central" font-family="${FAMILIES[font]}" font-size="${size.toFixed(2)}" font-weight="${weight ?? WEIGHT[font]}" letter-spacing="${(SPACING[font] * size).toFixed(2)}" fill="${fill}">${esc(ln)}</text>`;
  }).join('');
}

/** A small gilt fleuron of four kinds, centred at (x, y), `r` across. */
function fleuron(kind, x, y, r, fill) {
  const k = kind % 4;
  if (k === 0) return `<path d="M${x} ${y - r}L${x + r * 0.55} ${y}L${x} ${y + r}L${x - r * 0.55} ${y}Z" fill="${fill}"/>`;
  if (k === 1) return `<circle cx="${x}" cy="${y}" r="${r * 0.38}" fill="${fill}"/><circle cx="${x}" cy="${y - r * 0.75}" r="${r * 0.18}" fill="${fill}"/><circle cx="${x}" cy="${y + r * 0.75}" r="${r * 0.18}" fill="${fill}"/>`;
  if (k === 2) return `<path d="M${x} ${y - r}C${x + r * 0.6} ${y - r * 0.3} ${x + r * 0.6} ${y + r * 0.3} ${x} ${y + r}C${x - r * 0.6} ${y + r * 0.3} ${x - r * 0.6} ${y - r * 0.3} ${x} ${y - r}Z" fill="none" stroke="${fill}" stroke-width="${r * 0.16}"/><circle cx="${x}" cy="${y}" r="${r * 0.16}" fill="${fill}"/>`;
  return `<path d="M${x - r * 0.6} ${y}H${x + r * 0.6}M${x} ${y - r}V${y + r}" stroke="${fill}" stroke-width="${r * 0.2}"/><circle cx="${x}" cy="${y}" r="${r * 0.26}" fill="${fill}"/>`;
}

/** A pair of gilt rules across the spine at y. */
const rules = (w, y, fill, gap = 2.2, sw = 0.7) => `<path d="M1.5 ${y}H${w - 1.5}M1.5 ${y + gap}H${w - 1.5}" stroke="${fill}" stroke-width="${sw}"/>`;

/**
 * The spine's SVG markup. `book`: { id, title, by (a surname to letter, or ''), spine }. Options:
 * `scale` (pixels per unit, for the width and height attributes), `standalone` (with its own
 * definitions and xmlns, for an image), `x` (a position inside a larger SVG, instead of an <svg>).
 */
export function spineSvg(book, { scale = 1, standalone = false, x = null, y = 0, cls = 'spine' } = {}) {
  const m = book.spine;
  const w = m.width; const h = m.height;
  const ink = INKS[m.ink];
  // Gilt reads on dark cloth; on mid-tone yellows and oranges dark ink reads better.
  const dark = m.l < 58 && !(m.h >= 28 && m.h < 72 && m.l >= 38);
  const parts = [];
  const cloth = hsl(m);
  parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="1.6" fill="${cloth}"/>`);
  parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="1.6" fill="url(#${m.style === 'calf' || m.style === 'labels' ? 'sh-grain' : 'sh-weave'})"/>`);
  const title = book.title;
  const by = book.by || '';
  const font = m.font;
  const caps = CAPS[m.style];
  const accent = hsl(m.accent);
  const cx = w / 2;

  if (m.style === 'calf' || m.style === 'labels') {
    const bands = 5;
    const top = h * 0.1; const bottom = h * 0.92;
    const ys = Array.from({ length: bands }, (_, i) => top + ((bottom - top) * i) / (bands - 1));
    for (const y of ys) {
      parts.push(`<rect x="0" y="${(y - 1.8).toFixed(2)}" width="${w}" height="3.6" fill="${hsl(m, -6)}"/><rect x="0" y="${(y - 1.8).toFixed(2)}" width="${w}" height="3.6" fill="url(#sh-band)"/>`);
      if (m.style === 'labels') parts.push(rules(w, y - 3.2, GILT_DEEP, 6.4, 0.55));
    }
    // The lettering piece: a panel of another leather between the first bands and the third, or
    // the fourth for a title too long for that.
    const p0 = ys[0] + 3.4;
    const titleIn = (end) => ({ y0: p0 + 3, y1: ys[end] - 3.4 - 3, width: w - 5, font, caps, max: 12 });
    const long = fitLettering(title, titleIn(2)).short && !fitLettering(title, titleIn(3)).short;
    const p1 = ys[long ? 3 : 2] - 3.4;
    // A dark leather, for the gilt to read on: the accent if it is dark, else oxblood (navy on red).
    const red = m.h >= 340 || m.h < 20;
    const panel = m.l <= 45 && m.accent.l <= 30 ? accent : red ? 'hsl(222 40% 22%)' : 'hsl(354 48% 24%)';
    parts.push(`<rect x="1.6" y="${p0.toFixed(2)}" width="${(w - 3.2).toFixed(2)}" height="${(p1 - p0).toFixed(2)}" fill="${panel}"/><rect x="2.4" y="${(p0 + 0.8).toFixed(2)}" width="${(w - 4.8).toFixed(2)}" height="${(p1 - p0 - 1.6).toFixed(2)}" fill="none" stroke="${INKS.gilt}" stroke-width=".5"/>`);
    parts.push(lettering(title, { x: cx, y0: p0 + 3, y1: p1 - 3, width: w - 5, font, caps, fill: INKS.gilt, dir: m.dir, max: 12 }));
    // The author's name in the last panel, if it fits whole; small tools in the others.
    const name = by && h > 110 ? lettering(by, { x: cx, y0: ys[3] + 3, y1: ys[4] - 3, width: w - 6, font, caps: true, fill: GILT_DEEP, dir: m.dir, max: 6.5, min: 4.5, whole: true }) : '';
    for (let i = long ? 3 : 2; i < bands - 1 - (name ? 1 : 0); i++) parts.push(fleuron(m.ornament, cx, (ys[i] + ys[i + 1]) / 2, Math.min(w * 0.22, 4.5), GILT_DEEP));
    parts.push(name);
  } else if (m.style === 'gilt') {
    const g = dark ? INKS.gilt : GILT_DEEP;
    // A title too long for the panel between the inner rules takes the fleuron's place too.
    const titleFrom = (y0) => ({ y0, y1: h * 0.78, width: w - 3, font, caps, max: 11 });
    const long = fitLettering(title, titleFrom(h * 0.2)).short;
    parts.push(rules(w, h * 0.055, g), rules(w, h * 0.945 - 2.2, g));
    if (!long) parts.push(fleuron(m.ornament, cx, h * 0.12, Math.min(w * 0.26, 5), g), rules(w, h * 0.17, g, 1.6, 0.45));
    parts.push(rules(w, h * 0.8, g, 1.6, 0.45));
    parts.push(lettering(title, { ...titleFrom(long ? h * 0.09 : h * 0.2), x: cx, fill: dark ? INKS.gilt : INKS.dark, dir: m.dir }));
    if (by) parts.push(lettering(by, { x: cx, y0: h * 0.82, y1: h * 0.92, width: w - 4, font, caps: true, fill: g, dir: m.dir, max: 6.5, min: 4.5, whole: true }));
  } else if (m.style === 'cloth') {
    // A stamped vine climbing from the foot, in the style of the decorated cloth of the 1890s.
    const g = dark ? INKS.gilt : hsl(m, -30, -0.1);
    const vy = h * 0.68;
    const leaf = (y, side) => `<path d="M${cx} ${y}q${side * w * 0.32} ${-3} ${side * w * 0.34} ${-9}q${-side * w * 0.16} ${1} ${-side * w * 0.34} ${9}Z" fill="${g}"/>`;
    parts.push(`<path d="M${cx} ${h * 0.94}C${cx - w * 0.2} ${h * 0.86} ${cx + w * 0.2} ${h * 0.78} ${cx} ${vy}" stroke="${g}" stroke-width="1" fill="none"/>`);
    parts.push(leaf(h * 0.9, 1), leaf(h * 0.84, -1), leaf(h * 0.77, 1));
    parts.push(fleuron(m.ornament + 1, cx, vy - 3, Math.min(w * 0.24, 4.2), g));
    parts.push(`<path d="M2 ${h * 0.05}H${w - 2}" stroke="${g}" stroke-width=".8"/>`);
    parts.push(lettering(title, { x: cx, y0: h * 0.08, y1: h * 0.55, width: w - 3, font, caps, fill: dark ? INKS.gilt : INKS.dark, dir: m.dir, max: 13 }));
    if (by) parts.push(lettering(by, { x: cx, y0: h * 0.56, y1: h * 0.64, width: w - 4, font, caps: false, fill: g, dir: m.dir, max: 7, min: 4.5, whole: true }));
  } else {
    // Modern cloth: a band of colour, plain lettering, a little round mark at the foot.
    const bandTop = m.ornament % 2 === 0;
    const b0 = bandTop ? h * 0.08 : h * 0.78; const bh = h * 0.1;
    parts.push(`<rect x="0" y="${b0.toFixed(2)}" width="${w}" height="${bh.toFixed(2)}" fill="${accent}"/>`);
    parts.push(`<path d="M0 ${(b0 - 1.2).toFixed(2)}H${w}M0 ${(b0 + bh + 1.2).toFixed(2)}H${w}" stroke="${ink}" stroke-width=".5" stroke-opacity=".7"/>`);
    const t0 = bandTop ? b0 + bh + 4 : h * 0.06; const t1 = bandTop ? h * 0.84 : b0 - 4;
    const byAt = bandTop ? [h * 0.85, h * 0.95] : [b0 + bh + 3, h * 0.95];
    parts.push(lettering(title, { x: cx, y0: t0 + (by ? 0 : 0), y1: by && !bandTop ? t1 : t1, width: w - 3, font, caps, fill: ink, dir: m.dir, max: 13 }));
    if (by) parts.push(lettering(by, { x: cx, y0: byAt[0], y1: byAt[1], width: w - 4, font, caps: true, fill: ink, dir: m.dir, max: 7, min: 4.5, whole: true }));
    parts.push(`<circle cx="${cx}" cy="${(h * 0.975).toFixed(2)}" r="${Math.min(2, w * 0.1)}" fill="none" stroke="${ink}" stroke-width=".6"/>`);
  }
  parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="1.6" fill="url(#sh-round)"/>`);
  parts.push(`<rect x="0" y="0" width="${w}" height="1.4" fill="#000" fill-opacity=".22"/>`);
  const body = parts.join('');
  if (x !== null) return `<g transform="translate(${x} ${y})">${body}</g>`;
  const defs = standalone ? `<defs>${spineDefs()}</defs>` : '';
  const ns = standalone ? ' xmlns="http://www.w3.org/2000/svg"' : '';
  return `<svg${ns} class="${cls}" viewBox="0 0 ${w} ${h}" width="${(w * scale).toFixed(2)}" height="${(h * scale).toFixed(2)}" role="img" aria-label="${esc(book.title)}${book.author ? `, ${esc(book.author)}` : ''}">${defs}${body}</svg>`;
}
