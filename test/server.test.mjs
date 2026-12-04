import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createServer } from '../server/server.mjs';

let dir;
let server;
let port;

// Raw request so that paths like /%2e%2e/ reach the server exactly as sent.
function req(p, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    r.on('error', reject);
    r.end();
  });
}

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'ns-'));
  const root = path.join(dir, 'www');
  await mkdir(path.join(root, 'js'), { recursive: true });
  await writeFile(path.join(dir, 'secret.txt'), 'TOP SECRET');
  await writeFile(path.join(root, '.env'), 'API_KEY=leak');
  await writeFile(path.join(root, 'index.html'), '<!doctype html><title>shell</title>');
  const js = 'export const x = 1;'.repeat(50);
  await writeFile(path.join(root, 'js', 'app-ABCDEFGH.js'), js);
  await writeFile(path.join(root, 'js', 'app-ABCDEFGH.js.br'), zlib.brotliCompressSync(js));
  await mkdir(path.join(root, 'audio'), { recursive: true });
  await writeFile(path.join(root, 'audio', 'x.mp3'), Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256)));
  server = createServer({ root, production: true, rateLimit: 40 });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
});

after(async () => {
  await new Promise((r) => server.close(r));
  await rm(dir, { recursive: true, force: true });
});

test('serves index with security headers', async () => {
  const r = await req('/');
  assert.equal(r.status, 200);
  assert.match(r.body.toString(), /shell/);
  assert.match(r.headers['content-security-policy'], /default-src 'self'/);
  assert.match(r.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.equal(r.headers['cross-origin-opener-policy'], 'same-origin');
  assert.equal(r.headers['cross-origin-embedder-policy'], 'require-corp');
  assert.equal(r.headers['cache-control'], 'no-cache');
  assert.equal(r.headers['x-powered-by'], undefined);
});

test('client routes fall back to the shell, missing files are 404', async () => {
  assert.equal((await req('/memoire')).status, 200);
  assert.match((await req('/memoire')).body.toString(), /shell/);
  assert.equal((await req('/missing.js')).status, 404);
});

test('blocks path traversal and dotfiles', async () => {
  for (const p of [
    '/../secret.txt',
    '/%2e%2e/secret.txt',
    '/..%2fsecret.txt',
    '/js/..%2f..%2fsecret.txt',
    '/%2e%2e%2f%2e%2e%2fsecret.txt',
    '/.env',
    '/js/%2e%65nv',
  ]) {
    const r = await req(p);
    assert.ok([400, 404].includes(r.status), `${p} -> ${r.status}`);
    assert.doesNotMatch(r.body.toString(), /TOP SECRET|API_KEY/, p);
  }
  assert.equal((await req('/%00')).status, 400);
  assert.equal((await req('/..%5csecret.txt')).status, 400);
  assert.equal((await req('/%E0%A4%A')).status, 400, 'malformed escape');
});

test('serves precompressed brotli with immutable caching for hashed files', async () => {
  const r = await req('/js/app-ABCDEFGH.js', { headers: { 'accept-encoding': 'gzip, br' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-encoding'], 'br');
  assert.equal(r.headers.vary, 'Accept-Encoding');
  assert.match(r.headers['cache-control'], /immutable/);
  assert.match(zlib.brotliDecompressSync(r.body).toString(), /export const x/);
  const plain = await req('/js/app-ABCDEFGH.js');
  assert.equal(plain.headers['content-encoding'], undefined);
  const again = await req('/js/app-ABCDEFGH.js', {
    headers: { 'accept-encoding': 'br', 'if-none-match': r.headers.etag },
  });
  assert.equal(again.status, 304);
});

test('only GET and HEAD are allowed; HEAD has no body', async () => {
  const p = await req('/', { method: 'POST' });
  assert.equal(p.status, 405);
  assert.equal(p.headers.allow, 'GET, HEAD');
  const h = await req('/', { method: 'HEAD' });
  assert.equal(h.status, 200);
  assert.equal(h.body.length, 0);
});

test('mp3: served as audio/mpeg, whole file without Range, Accept-Ranges announced', async () => {
  const r = await req('/audio/x.mp3');
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-type'], 'audio/mpeg');
  assert.equal(r.headers['accept-ranges'], 'bytes');
  assert.equal(r.body.length, 1000);
});

test('Range: a slice of the file with 206 and Content-Range, security headers kept', async () => {
  const a = await req('/audio/x.mp3', { headers: { range: 'bytes=0-99' } });
  assert.equal(a.status, 206);
  assert.equal(a.headers['content-range'], 'bytes 0-99/1000');
  assert.equal(a.headers['content-length'], '100');
  assert.equal(a.body.length, 100);
  assert.equal(a.body[99], 99);
  assert.match(a.headers['content-security-policy'], /default-src 'self'/);
  const b = await req('/audio/x.mp3', { headers: { range: 'bytes=900-' } });
  assert.equal(b.status, 206);
  assert.equal(b.headers['content-range'], 'bytes 900-999/1000');
  assert.equal(b.body.length, 100);
  const c = await req('/audio/x.mp3', { headers: { range: 'bytes=-10' } });
  assert.equal(c.headers['content-range'], 'bytes 990-999/1000');
  assert.equal(c.body.length, 10);
  const d = await req('/audio/x.mp3', { headers: { range: 'bytes=950-5000' } });
  assert.equal(d.headers['content-range'], 'bytes 950-999/1000');
});

test('Range: unsatisfiable or malformed ranges are 416 with the file size', async () => {
  for (const range of ['bytes=2000-', 'bytes=abc', 'bytes=50-10', 'bytes=0-1,5-9']) {
    const r = await req('/audio/x.mp3', { headers: { range } });
    assert.equal(r.status, 416, range);
    assert.equal(r.headers['content-range'], 'bytes */1000', range);
  }
});

test('rate limiting returns 429 with Retry-After', async () => {
  let last;
  for (let i = 0; i < 45; i++) last = await req('/healthz');
  assert.equal(last.status, 429);
  assert.equal(last.headers['retry-after'], '60');
});
