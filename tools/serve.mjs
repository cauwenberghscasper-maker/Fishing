// Tiny static file server for smoke tests (no dependencies). Returns { url, close }.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { join, extname, normalize } from 'node:path';

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

export function serve(root, port = 0) {
  const server = createServer(async (req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const safe = normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
    const file = join(root, safe.endsWith('/') ? safe + 'index.html' : safe);
    try {
      let body = await readFile(file); const gz = process.env.GZ && /\.(js|css|html)$/.test(file); if (gz) body = gzipSync(body); // GZ=1: like a host that compresses text
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', ...(gz ? { 'content-encoding': 'gzip' } : {}) });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () =>
      resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() }),
    ),
  );
}
