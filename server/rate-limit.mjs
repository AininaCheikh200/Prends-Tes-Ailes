// Fixed-window rate limiter with a hard cap on tracked keys, so an attacker rotating
// IP addresses cannot make this Map grow without bound (worst case ~maxKeys small objects).
export function createRateLimiter({ max = 600, windowMs = 60_000, maxKeys = 10_000 } = {}) {
  const hits = new Map(); // key -> { count, reset }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, windowMs);
  sweep.unref();

  return {
    /** Returns true if the request is allowed. */
    hit(key, now = Date.now()) {
      let e = hits.get(key);
      if (!e || e.reset <= now) {
        hits.delete(key);
        if (hits.size >= maxKeys) hits.delete(hits.keys().next().value); // evict oldest window
        e = { count: 0, reset: now + windowMs };
        hits.set(key, e);
      }
      e.count += 1;
      return e.count <= max;
    },
    get size() {
      return hits.size;
    },
    close() {
      clearInterval(sweep);
      hits.clear();
    },
  };
}
