// Serves this folder on http://localhost:8123 for looking at the app on this computer.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), port = +process.env.PORT || 8123;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
createServer(async (q, r) => {
  const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)), file = join(root, path.endsWith(sep) ? path + 'index.html' : path);
  try { if (!file.startsWith(root)) throw 0; const d = await readFile(file); r.writeHead(200, { 'Content-Type': TYPE[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(d); } catch { r.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/?demo`));
