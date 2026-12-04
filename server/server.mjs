// Zero-dependency static server for the NightShift site.
//   node server/server.mjs --root=src     (development, native ES modules, no build)
//   NODE_ENV=production node server/server.mjs --root=dist
//
// Memory choices: files are streamed from disk (never buffered whole), compression is done
// once at build time (.br/.gz files) instead of per request, the rate limiter has a hard
// key cap, and no response or file content is cached in the process.
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRateLimiter } from './rate-limit.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.webmanifest']);

export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  // Cross-origin isolation: lets the page call performance.measureUserAgentSpecificMemory().
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

const HASHED = /-[A-Z0-9]{8}\.(?:js|css)$/; // esbuild [hash] output names

export function createServer({ root, production = false, rateLimit = 600, trustProxy = false, hsts = false } = {}) {
  root = path.resolve(root);
  const limiter = createRateLimiter({ max: rateLimit });
  const headers = { ...SECURITY_HEADERS };
  if (hsts) headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';

  async function statFile(p) {
    try {
      const s = await stat(p);
      return s.isFile() ? s : null;
    } catch {
      return null;
    }
  }

  /**
   * Parses a single `Range: bytes=…` header against a file size: { start, end } (inclusive),
   * null when there is none, or 'invalid' (malformed, several ranges, or outside the file).
   * Browsers need it to move around inside an audio file.
   */
  function parseRange(header, size) {
    if (header === undefined) return null;
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
    if (!m || (m[1] === '' && m[2] === '')) return 'invalid';
    let start;
    let end;
    if (m[1] === '') {
      start = Math.max(0, size - Number(m[2])); // suffix: the last N bytes
      end = size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
    return start > end || start >= size ? 'invalid' : { start, end };
  }

  function plain(res, code, body = '') {
    res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  }

  async function sendFile(req, res, filePath, s) {
    const ext = path.extname(filePath).toLowerCase();
    const h = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream' };
    h['Cache-Control'] =
      !production || ext === '.html'
        ? 'no-cache'
        : HASHED.test(filePath)
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600';

    let source = filePath;
    let size = s.size;
    if (COMPRESSIBLE.has(ext)) {
      h.Vary = 'Accept-Encoding';
      const accept = String(req.headers['accept-encoding'] ?? '');
      for (const [enc, suffix] of [
        ['br', '.br'],
        ['gzip', '.gz'],
      ]) {
        if (!accept.includes(enc)) continue;
        const cs = await statFile(filePath + suffix);
        if (cs) {
          source = filePath + suffix;
          size = cs.size;
          h['Content-Encoding'] = enc;
          break;
        }
      }
    }
    const etag = `W/"${size.toString(36)}-${Math.trunc(s.mtimeMs).toString(36)}${h['Content-Encoding'] ? '-' + h['Content-Encoding'] : ''}"`;
    h.ETag = etag;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, h);
      return res.end();
    }
    let range = null;
    if (!COMPRESSIBLE.has(ext)) {
      h['Accept-Ranges'] = 'bytes';
      range = parseRange(req.headers.range, size);
      if (range === 'invalid') {
        res.writeHead(416, { 'Content-Range': `bytes */${size}`, 'Cache-Control': 'no-store' });
        return res.end();
      }
    }
    if (range) {
      h['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
      h['Content-Length'] = range.end - range.start + 1;
      res.writeHead(206, h);
    } else {
      h['Content-Length'] = size;
      res.writeHead(200, h);
    }
    if (req.method === 'HEAD') return res.end();
    await pipeline(createReadStream(source, { highWaterMark: 16 * 1024, ...range }), res);
  }

  async function handle(req, res) {
    for (const k in headers) res.setHeader(k, headers[k]);

    const ip =
      (trustProxy &&
        String(req.headers['x-forwarded-for'] ?? '')
          .split(',')[0]
          .trim()) ||
      req.socket.remoteAddress ||
      '?';
    if (!limiter.hit(ip)) {
      res.setHeader('Retry-After', '60');
      return plain(res, 429, 'Trop de requêtes. Réessayez dans une minute.');
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return plain(res, 405);
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return plain(res, 400, 'Requête invalide');
    }
    if (pathname.includes('\0') || pathname.includes('\\')) return plain(res, 400, 'Requête invalide');

    if (pathname === '/healthz') return plain(res, 200, 'ok');

    // No dotfiles (.env, .git, ..) and nothing outside the web root.
    if (pathname.split('/').some((seg) => seg.startsWith('.'))) return plain(res, 404, 'Introuvable');
    const filePath = path.join(root, pathname === '/' ? '/index.html' : pathname);
    if (!filePath.startsWith(root + path.sep)) return plain(res, 404, 'Introuvable');

    const s = await statFile(filePath);
    if (s) return sendFile(req, res, filePath, s);

    // Client-side routes (no file extension) get the app shell; missing files get a 404.
    if (!path.extname(pathname)) {
      const index = path.join(root, 'index.html');
      const is = await statFile(index);
      if (is) return sendFile(req, res, index, is);
    }
    return plain(res, 404, 'Introuvable');
  }

  const server = http.createServer({ maxHeaderSize: 8 * 1024 }, (req, res) => {
    handle(req, res).catch((err) => {
      if (err?.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('[server]', err?.message ?? err);
      if (!res.headersSent) plain(res, 500, 'Erreur interne');
      else res.destroy();
    });
  });
  // Slow-client protection; also stops idle sockets from piling up in memory.
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 50;
  server.on('close', () => limiter.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name, def) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? def;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const production = process.env.NODE_ENV === 'production';
  const root = path.resolve(here, '..', arg('root', production ? 'dist' : 'src'));
  const port = Number(process.env.PORT ?? 8080);
  const host = process.env.HOST ?? '127.0.0.1';

  const server = createServer({
    root,
    production,
    rateLimit: Number(process.env.RATE_LIMIT ?? 600),
    trustProxy: process.env.TRUST_PROXY === '1',
    hsts: process.env.HSTS === '1',
  });
  server.listen(port, host, () =>
    console.log(
      `NightShift: http://${host}:${port} (${production ? 'production' : 'développement'}, racine ${path.relative(process.cwd(), root) || '.'})`,
    ),
  );

  if (process.env.MEM_LOG === '1') {
    setInterval(() => {
      const m = process.memoryUsage();
      console.log(
        `[mem] rss=${(m.rss / 1048576).toFixed(1)}MB heapUsed=${(m.heapUsed / 1048576).toFixed(1)}MB external=${(m.external / 1048576).toFixed(1)}MB`,
      );
    }, 30_000).unref();
  }
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
