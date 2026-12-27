// Reads Project Gutenberg's RDF catalog (cache/rdf-files.tar.bz2, streamed through tar, never
// unpacked to disk) into cache/rdf-index.json: for every ebook, its downloads in the last 30 days
// (how much it is read, to choose the best-known books) and the size in bytes of its plain text
// (how long it is, for the thickness of its spine), and its rights statement ("Public domain in the
// USA.", or a copyright notice for the few that are not).
//
//   docker run --rm -v $PWD:/w -w /w node:22 node tools/books/rdf.mjs
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CACHE = join(dirname(fileURLToPath(import.meta.url)), 'cache');
const tar = spawn('tar', ['-xjOf', join(CACHE, 'rdf-files.tar.bz2')]);
const index = {};
let buf = '';

function take(rec) {
  const id = /<pgterms:ebook rdf:about="ebooks\/(\d+)"/.exec(rec)?.[1];
  if (!id) return;
  const downloads = Number(/<pgterms:downloads[^>]*>(\d+)</.exec(rec)?.[1] || 0);
  let txt = 0; let any = 0;
  for (const m of rec.matchAll(/<pgterms:file rdf:about="([^"]+)">([\s\S]*?)<\/pgterms:file>/g)) {
    const extent = Number(/<dcterms:extent[^>]*>(\d+)</.exec(m[2])?.[1] || 0);
    if (/text\/plain/.test(m[2]) && !/\.zip$/.test(m[1])) txt = Math.max(txt, extent);
    if (/text\/html/.test(m[2]) && !/\.zip$/.test(m[1])) any = Math.max(any, extent);
  }
  const rights = /<dcterms:rights>([^<]*)</.exec(rec)?.[1] || null;
  index[id] = { downloads, txt, html: any, rights };
}

tar.stdout.setEncoding('utf8');
tar.stdout.on('data', (chunk) => {
  buf += chunk;
  let start = 0; let k;
  while ((k = buf.indexOf('</rdf:RDF>', start)) >= 0) {
    take(buf.slice(start, k));
    start = k + 10;
  }
  // A copy of the rest, so that the slices taken do not keep the whole text alive.
  buf = Buffer.from(buf.slice(start), 'utf8').toString('utf8');
});
tar.on('close', (code) => {
  if (code) { console.error(`tar exited ${code}`); process.exit(1); }
  writeFileSync(join(CACHE, 'rdf-index.json'), JSON.stringify(index));
  console.log(`rdf-index.json: ${Object.keys(index).length} ebooks`);
});
