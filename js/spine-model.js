// A book's spine, drawn by us from its data and nothing else: the same book always gets the same
// spine. The cloth's colour comes from a palette for its kind (sea stories in navies and teals,
// ghosts in blacks and plums...) picked by a hash of the ebook number, the height from its form and
// age, the thickness from the length of its text, and the binding's style from the year it was
// first published: calf with raised bands, lettering pieces, Victorian gilt, decorated cloth,
// plain modern cloth. Used by the dataset builder (tools/books/build.mjs), which stores the result
// in each book, and by the tests; the drawing itself is js/spine-svg.js.

/** FNV-1a over a string: a 32-bit number. */
export function hash(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
/** A number in [0, 1) from a key and a salt. */
const unit = (key, salt) => hash(`${key}:${salt}`) / 4294967296;

/** Book cloths and leathers, [hue, saturation, lightness] (saturation 0-1, lightness 0-100). */
export const CLOTHS = {
  oxblood: [354, 0.52, 27], crimson: [350, 0.55, 36], rust: [16, 0.58, 38], terracotta: [14, 0.48, 50],
  mustard: [43, 0.68, 47], ochre: [36, 0.58, 40], olive: [68, 0.34, 32], sage: [98, 0.2, 54],
  forest: [142, 0.38, 24], bottle: [162, 0.44, 22], teal: [182, 0.44, 30], slate: [206, 0.24, 40],
  navy: [222, 0.48, 24], sky: [204, 0.42, 60], indigo: [238, 0.32, 30], plum: [302, 0.28, 28],
  heather: [282, 0.2, 50], rose: [346, 0.4, 62], tan: [30, 0.4, 54], cream: [42, 0.42, 83],
  brown: [24, 0.4, 24], charcoal: [212, 0.1, 19], ivory: [46, 0.3, 89], calf: [26, 0.46, 34],
  moss: [84, 0.3, 40], coral: [8, 0.55, 58], sand: [38, 0.32, 70], lilac: [268, 0.28, 66],
};

/** Each kind of book's cloths, most likely first. */
export const PALETTES = {
  sea: ['navy', 'teal', 'slate', 'sky', 'bottle'],
  adventure: ['rust', 'forest', 'ochre', 'crimson', 'tan'],
  mystery: ['oxblood', 'charcoal', 'mustard', 'crimson', 'slate'],
  gothic: ['charcoal', 'plum', 'oxblood', 'indigo', 'bottle'],
  scifi: ['teal', 'coral', 'slate', 'indigo', 'mustard'],
  fantasy: ['rose', 'sky', 'heather', 'lilac', 'moss'],
  love: ['rose', 'plum', 'cream', 'crimson', 'lilac'],
  history: ['oxblood', 'brown', 'olive', 'navy', 'calf'],
  war: ['olive', 'moss', 'brown', 'slate', 'sand'],
  humour: ['mustard', 'coral', 'sky', 'terracotta', 'sage'],
  children: ['crimson', 'sky', 'mustard', 'coral', 'forest'],
  poetry: ['cream', 'sage', 'plum', 'ivory', 'heather'],
  drama: ['crimson', 'charcoal', 'ochre', 'plum', 'navy'],
  travel: ['tan', 'teal', 'olive', 'sand', 'rust'],
  nature: ['forest', 'sage', 'moss', 'brown', 'bottle'],
  science: ['navy', 'slate', 'charcoal', 'teal', 'ivory'],
  faith: ['charcoal', 'brown', 'indigo', 'plum', 'cream'],
  lives: ['tan', 'navy', 'brown', 'sand', 'slate'],
  myth: ['ochre', 'rust', 'teal', 'oxblood', 'moss'],
  west: ['tan', 'rust', 'sand', 'terracotta', 'brown'],
  family: ['sage', 'rose', 'cream', 'sky', 'tan'],
  society: ['slate', 'navy', 'charcoal', 'olive', 'sand'],
  other: ['calf', 'oxblood', 'forest', 'navy', 'tan', 'ochre', 'plum', 'teal'],
};
const LEATHERS = ['calf', 'brown', 'oxblood', 'tan', 'olive', 'bottle'];

/** The binding's style for a year of first publication. */
export function styleFor(year) {
  if (year < 1780) return 'calf';
  if (year < 1830) return 'labels';
  if (year < 1880) return 'gilt';
  if (year < 1915) return 'cloth';
  return 'modern';
}
export const FONTS = { calf: 'fell', labels: 'fell', gilt: 'bodoni', cloth: 'cormorant', modern: 'barlow' };

/** A colour's family, for groups, stripes and mirrors: red, orange, yellow, green, blue, purple, pink, brown, cream, grey, black. */
export function family({ h, s, l }) {
  if (l >= 78 && s < 0.6) return 'cream';
  if (l < 17) return 'black';
  if (s < 0.14) return 'grey';
  if ((h >= 345 || h < 15) && l >= 56) return 'pink';
  if (h >= 345 || h < 15) return 'red';
  if (h < 42) return l < 36 || s < 0.42 ? 'brown' : 'orange';
  if (h < 66) return 'yellow';
  if (h < 170) return 'green';
  if (h < 255) return 'blue';
  if (h < 320) return 'purple';
  return l >= 50 ? 'pink' : 'red';
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round1 = (x) => Math.round(x * 10) / 10;

/**
 * The spine of a book: { h, s, l, family, height, width, style, font, dir, ornament, accent, ink }.
 * `book` needs: pg (the ebook number), year, genres (friendly kinds, most telling first), form,
 * language, bytes (the plain text's size, or null).
 */
export function spineFor(book) {
  const key = `pg${book.pg}`;
  const style = styleFor(book.year);
  const primary = book.genres.find((g) => PALETTES[g]) || 'other';
  // Two books in three take the colour of their first kind, the rest of their second, if any.
  const kind = book.genres.length > 1 && unit(key, 'second') > 0.66 ? (PALETTES[book.genres[1]] ? book.genres[1] : primary) : primary;
  let pal = PALETTES[kind];
  // Old bindings are leather, mostly: half the time a leather, else the kind's darker cloths.
  if (style === 'calf' || (style === 'labels' && unit(key, 'leather') < 0.6)) pal = unit(key, 'leather') < 0.7 ? LEATHERS : pal.slice(0, 3);
  const r = unit(key, 'cloth');
  const pick = pal[Math.min(pal.length - 1, Math.floor((r * r) * pal.length))];   // the first are likelier
  let [h, s, l] = CLOTHS[pick];
  h = (h + (unit(key, 'hue') - 0.5) * 16 + 360) % 360;
  s = clamp(s + (unit(key, 'sat') - 0.5) * 0.1, 0.04, 0.9);
  l = clamp(l + (unit(key, 'light') - 0.5) * 10, 12, 92);
  if (style === 'modern') { s = clamp(s + 0.06, 0, 0.9); l = clamp(l + 4, 12, 92); }
  if (style === 'calf') { s = clamp(s - 0.06, 0.05, 0.9); l = clamp(l - 3, 12, 92); }
  const colour = { h: Math.round(h), s: round1(s * 10) / 10, l: Math.round(l) };

  // Height, in the shelf's units (a shelf is 150 high): by form and age, with a little variety.
  const base = { poetry: 0.74, drama: 0.8, stories: 0.84, novel: 0.87, nonfiction: 0.91 }[book.form] ?? 0.86;
  const tall = (book.genres.includes('children') ? 0.06 : 0) + (style === 'calf' || style === 'labels' ? 0.04 : 0);
  const height = Math.round(clamp(140 * (base + tall + (unit(key, 'height') - 0.5) * 0.12), 92, 140));
  // Thickness from the length of the text: a short story is thin, War and Peace is not.
  const bytes = book.bytes || 300000;
  const width = Math.round(clamp(10 + 6 * Math.log2(Math.max(bytes, 40000) / 40000), 13, 44));

  const dark = colour.l < 58;
  const accentPick = ['oxblood', 'charcoal', 'navy', 'forest', 'cream', 'mustard'][Math.floor(unit(key, 'accent') * 6)];
  const accent = CLOTHS[accentPick === pick ? 'charcoal' : accentPick];
  return {
    ...colour, family: family(colour), height, width, style, font: FONTS[style],
    // English spines read top to bottom; Italian, French, German and most of Europe bottom to top.
    dir: book.language === 'en' ? 'down' : 'up',
    ornament: Math.floor(unit(key, 'ornament') * 4),
    accent: { h: accent[0], s: accent[1], l: accent[2] },
    ink: style === 'modern' ? (dark ? 'light' : 'dark') : dark ? 'gilt' : 'dark',
  };
}
