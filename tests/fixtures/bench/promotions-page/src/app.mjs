import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { failurePage, promotionsPage } from './page.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

export function createApp({ promotionsFile, publicDir }) {
  const readPromotions = async () => JSON.parse(await readFile(promotionsFile, 'utf8'));
  return async (request, response) => {
    const send = (status, type, body) => response.writeHead(status, { 'content-type': type }).end(body);
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://localhost');
      if (pathname === '/api/promotions') {
        return send(200, TYPES['.json'], JSON.stringify(await readPromotions()));
      }
      if (pathname === '/') {
        const promotions = await readPromotions().catch(() => undefined);
        if (!promotions) return send(503, TYPES['.html'], failurePage());
        return send(200, TYPES['.html'], promotionsPage(promotions, searchParams.get('ver')));
      }
      const file = join(publicDir, decodeURIComponent(pathname));
      if (!file.startsWith(publicDir + sep)) return send(404, TYPES['.json'], '{"error":"not found"}');
      return send(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
    } catch (error) {
      if (request.url.startsWith('/api/')) return send(500, TYPES['.json'], '{"error":"unavailable"}');
      return send(404, TYPES['.json'], '{"error":"not found"}');
    }
  };
}
