// A small static server for the play-through: serves a folder under a base path, as GitHub Pages
// serves the site (https://ingmmo.com/loose-order/).
//   node tests/play/serve.mjs [folder=_site] [port=8841] [base=/loose-order/]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, resolve } from 'node:path';

const [dir = '_site', port = '8841', base = '/loose-order/'] = process.argv.slice(2);
const root = resolve(dir);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.toml': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === base.replace(/\/$/, '')) { res.writeHead(301, { location: base }); res.end(); return; }
  if (!path.startsWith(base)) { res.writeHead(404); res.end('not under the base path'); return; }
  let file = normalize(join(root, path.slice(base.length)));
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(Number(port), '127.0.0.1', () => console.log(`serving ${root} at http://127.0.0.1:${port}${base}`));
