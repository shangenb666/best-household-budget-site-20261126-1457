// serve.ts — a tiny static file server for the HomeBudget site.
// Node, standard library only. Run `node serve.ts` and open
// http://localhost:8080 (or `node serve.ts --port 8123` for another
// port). It serves only files under app/, with the MIME types a
// browser needs, and refuses any path that escapes that folder.
// A development convenience, not a server for the internet.
// Only files inside app/ are reachable, and every response carries
// no-store so a stale page never hides a fresh edit.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteRoot = resolve(fileURLToPath(new URL('./app', import.meta.url)));

const argv = process.argv.slice(2);
const portFlag = argv.indexOf('--port');
const requested = portFlag === -1 ? 8080 : Number(argv[portFlag + 1]);
const listenPort = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

createServer((req, res) => {
  let url;
  try {
    // A malformed request line (e.g. a bare "//") is a 400, not a
    // crash: the server should stay up for the next request.
    url = new URL(req.url ?? '/', 'http://127.0.0.1');
  } catch {
    res.writeHead(400).end('bad request');
    return;
  }
  let requestedPath = url.pathname;
  try {
    requestedPath = decodeURIComponent(requestedPath);
  } catch {
    res.writeHead(400).end('bad request');
    return;
  }
  if (requestedPath === '') requestedPath = '/';
  if (requestedPath.endsWith('/')) requestedPath += 'index.html';
  const target = resolve(join(siteRoot, normalize(requestedPath)));
  if (target !== siteRoot && !target.startsWith(siteRoot + sep)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  let bytes: number;
  try {
    const stats = statSync(target);
    if (!stats.isFile()) throw new Error('not a regular file');
    bytes = stats.size;
  } catch {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': mimeTypes[extname(target).toLowerCase()] ?? 'application/octet-stream',
    'content-length': bytes,
    'cache-control': 'no-store',
  });
  // A HEAD request gets the same headers with no body.
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(target).pipe(res);
}).listen(listenPort, '127.0.0.1', () => {
  console.log('HomeBudget is on http://localhost:' + listenPort);
});
