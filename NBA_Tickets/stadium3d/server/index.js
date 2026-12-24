// Production server: the built site from dist/ plus the booking API.
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './config.js';
import { createApi } from './api.js';

const DIST = path.join(ROOT, 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8',
};
const api = createApi();

http.createServer((req, res) => api(req, res, async () => {
  try {
    const { pathname } = new URL(req.url, 'http://local');
    const file = path.join(DIST, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(DIST + path.sep) || !(await stat(file)).isFile()) throw new Error('no file');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end('Not found');
  }
})).listen(Number(process.env.PORT || 8080), process.env.HOST || '127.0.0.1', function () {
  console.log(`Ticketing server on http://${this.address().address}:${this.address().port}`);
});
