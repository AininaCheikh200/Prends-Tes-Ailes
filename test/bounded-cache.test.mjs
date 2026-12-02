import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoundedCache } from '../src/js/lib/bounded-cache.js';
import { createRateLimiter } from '../server/rate-limit.mjs';

test('BoundedCache never exceeds max entries and evicts least recently used', () => {
  const c = new BoundedCache({ max: 3, ttlMs: 1000 });
  c.set('a', 1, 0).set('b', 2, 0).set('c', 3, 0);
  assert.equal(c.get('a', 1), 1); // a becomes most recent
  c.set('d', 4, 2);
  assert.equal(c.size, 3);
  assert.equal(c.get('b', 3), undefined, 'b was least recently used');
  assert.equal(c.get('a', 3), 1);
  for (let i = 0; i < 10_000; i++) c.set(`k${i}`, i, 4);
  assert.equal(c.size, 3);
});

test('BoundedCache expires entries after ttl', () => {
  const c = new BoundedCache({ max: 10, ttlMs: 100 });
  c.set('x', 1, 0);
  assert.equal(c.get('x', 99), 1);
  assert.equal(c.get('x', 100), undefined);
  assert.equal(c.size, 0, 'expired entry removed on read');
});

test('rate limiter blocks after max hits and resets after the window', () => {
  const rl = createRateLimiter({ max: 2, windowMs: 1000 });
  assert.equal(rl.hit('ip', 0), true);
  assert.equal(rl.hit('ip', 1), true);
  assert.equal(rl.hit('ip', 2), false);
  assert.equal(rl.hit('other', 2), true);
  assert.equal(rl.hit('ip', 1000), true, 'new window');
  rl.close();
});

test('rate limiter key map is capped', () => {
  const rl = createRateLimiter({ max: 5, windowMs: 60_000, maxKeys: 100 });
  for (let i = 0; i < 5000; i++) rl.hit(`10.0.${i >> 8}.${i & 255}`, 0);
  assert.equal(rl.size, 100);
  rl.close();
});
