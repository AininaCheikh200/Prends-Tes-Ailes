import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECURITY_HEADERS } from '../server/server.mjs';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('vercel.json sends exactly the security headers of server/server.mjs', () => {
  const all = vercel.headers.find((h) => h.source === '/(.*)');
  const sent = Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(sent[k], v, k);
});

test('vercel.json builds with the project scripts into dist/', () => {
  assert.equal(vercel.buildCommand, 'npm run build');
  assert.equal(vercel.outputDirectory, 'dist');
});

test('SPA rewrite: app routes go to index.html, files (with a dot) are never rewritten', () => {
  const re = new RegExp(`^${vercel.rewrites[0].source.replace('/(', '/(')}$`);
  for (const p of ['/', '/salle/espace', '/oeuvre/crispr', '/visite/express', '/collection']) assert.ok(re.test(p), p);
  for (const p of ['/js/app-ABC.js', '/data/musee/index.json', '/favicon.svg', '/missing.png'])
    assert.ok(!re.test(p), p);
});

test('audio files: cached 1 hour like the data, same as the server for non-hashed files', () => {
  const block = vercel.headers.find((h) => h.source === '/audio/(.*)');
  assert.ok(block, 'an /audio/(.*) header block exists');
  assert.deepEqual(block.headers, [{ key: 'Cache-Control', value: 'public, max-age=3600' }]);
});
