// A photo of the library: the open shelves as one SVG (the same spines and decorations as on the
// page, on a drawn bookcase, with a caption), its fonts embedded so that it draws the same as an
// image, then painted on a canvas and saved as a PNG.
import { spineSvg, spineDefs } from './spine-svg.js';
import { decorSvg } from './decor-svg.js';

const FONTS = [
  ['IM Fell English', 'fonts/im-fell-english.woff2', 400],
  ['Bodoni Moda', 'fonts/bodoni-moda.woff2', '400 700'],
  ['Cormorant Garamond', 'fonts/cormorant-garamond-latin.woff2', 700],
  ['Barlow Condensed', 'fonts/barlow-condensed-600.woff2', 600],
  ['Spectral', 'fonts/spectral-400.woff2', 400],
  ['Caveat', 'fonts/caveat-500.woff2', 500],
];
let fontCss = null;
async function embeddedFonts(base) {
  if (fontCss) return fontCss;
  const parts = await Promise.all(FONTS.map(async ([family, file, weight]) => {
    try {
      const buf = await (await fetch(new URL(file, base))).arrayBuffer();
      let bin = ''; const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');font-weight:${weight};}`;
    } catch { return ''; }
  }));
  fontCss = parts.join('');
  return fontCss;
}

const SIDE = 16; const TOP = 22; const ROW = 158; const BOARD = 11; const CAPTION = 46;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The bookcase as SVG markup: `rows` are the open shelves' slots, each { book } (with title, by,
 * spine) or { deco, width }; `caption` the line under it.
 */
export function bookcaseSvg(rows, { width = 360, caption = '', fonts = '' } = {}) {
  const W = width + SIDE * 2;
  const H = TOP + rows.length * (ROW + BOARD) + 8 + CAPTION;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`);
  out.push(`<defs><style>${fonts}</style>${spineDefs()}
<linearGradient id="ph-back" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3a2618"/><stop offset="1" stop-color="#2b1b10"/></linearGradient>
<linearGradient id="ph-board" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a77a4c"/><stop offset=".35" stop-color="#8c6239"/><stop offset="1" stop-color="#6c4826"/></linearGradient>
<linearGradient id="ph-post" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6c4826"/><stop offset=".5" stop-color="#94683d"/><stop offset="1" stop-color="#6c4826"/></linearGradient>
<radialGradient id="ph-lamp" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#ffd99a" stop-opacity=".22"/><stop offset="1" stop-color="#ffd99a" stop-opacity="0"/></radialGradient></defs>`);
  out.push(`<rect width="${W}" height="${H}" fill="#f1e6d2"/>`);
  out.push(`<rect x="${SIDE}" y="${TOP - 6}" width="${width}" height="${rows.length * (ROW + BOARD) + 6}" fill="url(#ph-back)"/>`);
  out.push(`<rect x="0" y="${TOP - 14}" width="${W}" height="12" rx="2" fill="url(#ph-board)"/>`);
  out.push(`<rect x="0" y="${TOP - 6}" width="${SIDE}" height="${rows.length * (ROW + BOARD) + 8}" fill="url(#ph-post)"/><rect x="${W - SIDE}" y="${TOP - 6}" width="${SIDE}" height="${rows.length * (ROW + BOARD) + 8}" fill="url(#ph-post)"/>`);
  rows.forEach((row, r) => {
    const y0 = TOP + r * (ROW + BOARD);
    const base = y0 + ROW;
    let x = SIDE + 2;
    for (const s of row) {
      if (s.book) { out.push(spineSvg(s.book, { x, y: base - s.book.spine.height })); x += s.book.spine.width; }
      else { out.push(decorSvg(s.deco, s.width, { x, base })); x += s.width; }
    }
    out.push(`<rect x="${SIDE - 2}" y="${base}" width="${width + 4}" height="${BOARD}" fill="url(#ph-board)"/><rect x="${SIDE - 2}" y="${base}" width="${width + 4}" height="1.4" fill="#c39462"/>`);
    out.push(`<rect x="${SIDE}" y="${y0}" width="${width}" height="${ROW}" fill="url(#ph-lamp)"/>`);
  });
  out.push(`<text x="${W / 2}" y="${H - CAPTION / 2 + 2}" text-anchor="middle" dominant-baseline="central" font-family="Caveat, cursive" font-size="21" fill="#4a3322">${esc(caption)}</text>`);
  out.push('</svg>');
  return out.join('');
}

/** The photo as a PNG blob, `scale` times the bookcase's units. */
export async function photoPng(rows, { width = 360, caption = '', base = location.href, scale = 3 } = {}) {
  const fonts = await embeddedFonts(base);
  const svg = bookcaseSvg(rows, { width, caption, fonts });
  const W = Number(/width="(\d+(?:\.\d+)?)"/.exec(svg)[1]); const H = Number(/height="(\d+(?:\.\d+)?)"/.exec(svg)[1]);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.round(W * scale); c.height = Math.round(H * scale);
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no PNG'))), 'image/png'));
}
