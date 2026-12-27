// The static site (tools/assemble.sh): it assembles, every file the page, its modules, its styles
// and the game folder ask for is in it, and nothing is asked for by an absolute path, so that it
// works under any base path (https://ingmmo.com/loose-order/ on GitHub Pages).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const out = join(mkdtempSync(join(tmpdir(), 'loose-order-')), '_site');
execFileSync('sh', [join(ROOT, 'tools/assemble.sh'), out], { stdio: 'pipe' });
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(out);

test('the site holds the page, the engine, the game folder, the books, the fonts and the icon', () => {
  for (const f of ['index.html', 'style.css', 'js/main.js', 'vendor/opencurator/src/browser.js', 'game/game.toml', 'game/params.toml', 'data/books.json', 'icons/icon.svg', '.nojekyll', 'LICENSE']) assert.ok(existsSync(join(out, f)), f);
  assert.ok(!files.some((f) => /\/(tests|tools|shots|node_modules|\.git)\//.test(f.slice(out.length))), 'no tests, tools or screenshots');
});

test('every relative import, stylesheet, font and script resolves inside the site, and none is absolute', () => {
  const refs = [];
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    if (f.endsWith('.js')) for (const m of s.matchAll(/^\s*(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)) refs.push([f, m[1] || m[2]]);
    if (f.endsWith('.html')) for (const m of s.matchAll(/(?:src|href)="([^"#]+)"/g)) refs.push([f, m[1]]);
    if (f.endsWith('.css')) for (const m of s.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) if (!m[1].startsWith('data:')) refs.push([f, m[1]]);
  }
  // The photo's fonts, fetched by path (js/photo.js), and the books the game folder names.
  for (const m of readFileSync(join(out, 'js/photo.js'), 'utf8').matchAll(/'(fonts\/[^']+)'/g)) refs.push([join(out, 'index.html'), m[1]]);
  refs.push([join(out, 'game/game.toml'), /file = "([^"]+)"/.exec(readFileSync(join(out, 'game/game.toml'), 'utf8'))[1]]);
  assert.ok(refs.length > 20, `${refs.length} references`);
  for (const [from, ref] of refs) {
    if (/^(https:\/\/|node:)/.test(ref)) continue;   // the web, and Node's own modules (src/node.js)
    assert.ok(!ref.startsWith('/'), `${from.slice(out.length)} asks for ${ref} by an absolute path`);
    const target = resolve(dirname(from), ref.split('?')[0]);
    assert.ok(target.startsWith(out) && existsSync(target), `${from.slice(out.length)}: ${ref} is not in the site`);
  }
});

test('the page names the game and its address', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  assert.match(html, /<title>Loose Order · Ordine sparso<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ingmmo\.com\/loose-order\/">/);
  assert.ok(!/cozy shelves|scaffali/i.test(html));
});
