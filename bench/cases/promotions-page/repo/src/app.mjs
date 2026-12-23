import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

export function createApp({ promotionsFile, publicDir }) {
  return async (request, response) => {
    const send = (status, type, body) => response.writeHead(status, { 'content-type': type }).end(body);
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      if (pathname === '/api/promotions') {
        const promotions = JSON.parse(await readFile(promotionsFile, 'utf8'));
        return send(200, TYPES['.json'], JSON.stringify(promotions));
      }
      const file = join(publicDir, decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
      if (!file.startsWith(publicDir + sep)) return send(404, TYPES['.json'], '{"error":"not found"}');
      return send(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
    } catch (error) {
      if (request.url.startsWith('/api/')) return send(500, TYPES['.json'], '{"error":"unavailable"}');
      return send(404, TYPES['.json'], '{"error":"not found"}');
    }
  };
}
