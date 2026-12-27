// Reading Project Gutenberg's pg_catalog.csv: a CSV reader (quoted fields may hold commas, quotes
// and new lines), and the catalog's ways of writing titles and authors.
import { readFileSync } from 'node:fs';

/** Parses CSV text into rows of fields. */
export function parseCsv(text) {
  const rows = [];
  let row = []; let field = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** The catalog's rows: { id, type, issued, title, languages, authors, subjects, locc, bookshelves }. */
export function readCatalog(file) {
  const [head, ...rows] = parseCsv(readFileSync(file, 'utf8'));
  const at = (k) => head.indexOf(k);
  const split = (s) => s.split(';').map((x) => x.trim()).filter(Boolean);
  return rows.filter((r) => r.length >= head.length).map((r) => ({
    id: r[at('Text#')], type: r[at('Type')], issued: r[at('Issued')], title: r[at('Title')],
    languages: split(r[at('Language')]), authors: r[at('Authors')], subjects: split(r[at('Subjects')]),
    locc: split(r[at('LoCC')]), bookshelves: split(r[at('Bookshelves')]).map((b) => b.replace(/^Category: /, '')),
  }));
}

/** Lower case, without accents or punctuation: for comparing names and titles. */
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * A book's main title: the catalog's title up to its first line break, colon or semicolon (the
 * subtitle and the "Or, ..." go), trimmed of trailing punctuation.
 */
export function mainTitle(t) {
  let s = String(t || '').split(/\r?\n/)[0];
  s = s.split(/\s*[;:]\s+/)[0];
  s = s.replace(/,\s*(or|ovvero|ossia|o)\s*,?.*$/i, '');
  s = s.replace(/[,.—–-]*\s*(complete|completo|completa|unabridged|illustrated|volume \d+|vol\. ?\d+|v\. ?\d+|part \d+|tome \d+|tomo \d+)\s*$/i, '');
  return s.replace(/[\s.,;:—–-]+$/, '').trim();
}

/**
 * The catalog's authors ("Dickens, Charles, 1812-1870; Browne, Hablot Knight, 1815-1882 [Illustrator]")
 * as { name, surname, role, born, died }, authors first.
 */
export function catalogAuthors(s) {
  return String(s || '').split(';').map((x) => x.trim()).filter(Boolean).map((a) => {
    const role = /\[([^\]]+)\]\s*$/.exec(a)?.[1] || null;
    const plain = a.replace(/\s*\[[^\]]+\]\s*$/, '');
    const years = /,\s*(-?\d{1,4})\??(?:\s*BCE)?-(-?\d{1,4})?\??(?:\s*BCE)?\s*$/.exec(plain);
    const name = plain.replace(/,\s*[^,]*\d[^,]*$/, '');
    const parts = name.split(',').map((x) => x.trim());
    const surname = parts[0];
    const given = parts.slice(1).join(' ').replace(/\(([^)]*)\)/g, '').trim();
    // "Hammurabi, King of Babylonia" and "Catherine, of Siena, Saint" keep their order.
    const titled = /\bof\b|^(king|queen|emperor|empress|saint|pope|prince|princess|duke|earl|lord|lady)\b/i.test(given);
    return { name: given ? (titled ? `${surname}, ${given}` : `${given} ${surname}`) : surname, surname, role, born: years ? Number(years[1]) : null, died: years && years[2] ? Number(years[2]) : null };
  }).sort((a, b) => (a.role ? 1 : 0) - (b.role ? 1 : 0));
}
