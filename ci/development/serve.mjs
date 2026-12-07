import { createReadStream, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { sep, resolve } from 'node:path';

const [webOrFeed, packages] = process.argv.slice(2);
if (!webOrFeed) throw new Error('Usage : serve.mjs [COPIE/www] DOSSIER_FEED');
const web = packages ? realpathSync(webOrFeed) : null;
const feed = realpathSync(packages || webOrFeed);
const types = { js: 'text/javascript', html: 'text/html', css: 'text/css', json: 'application/json',
  svg: 'image/svg+xml', png: 'image/png', wasm: 'application/wasm', zip: 'application/zip', pdf: 'application/pdf' };

createServer((req, res) => {
  const origin = req.headers.origin;
  if (req.headers.host !== '127.0.0.1:8766' || (origin && !['http://127.0.0.1:8766', 'https://siteteam-development.localhost'].includes(origin))) {
    res.writeHead(403).end(); return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  try {
    const path = new URL(req.url, 'http://127.0.0.1:8766').pathname;
    const isFeed = path.startsWith('/feed/');
    const name = path === '/' ? 'index.html' : path.slice(isFeed ? 6 : 1);
    if (isFeed && !/^(latest\.json|[a-f0-9]{64}\.zip)$/.test(name)) throw new Error();
    const root = isFeed ? feed : web;
    if (!root) { res.writeHead(404).end(); return; }
    const file = realpathSync(resolve(root, name)), info = statSync(file);
    if (!file.startsWith(root + sep) || !info.isFile()) throw new Error();
    const headers = { 'content-length': info.size, 'content-type': types[name.split('.').pop()] || 'application/octet-stream',
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    if (origin) headers['access-control-allow-origin'] = origin;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404).end(); }
}).listen(8766, '127.0.0.1', () => console.log('SiteTeam Development : http://127.0.0.1:8766/'));
