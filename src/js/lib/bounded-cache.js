// LRU cache with a hard entry limit and a time-to-live.
// A Map keeps insertion order, so the first key is always the least recently used one.
export class BoundedCache {
  #map = new Map();
  #max;
  #ttl;

  constructor({ max = 50, ttlMs = 60_000 } = {}) {
    if (!(max > 0)) throw new RangeError('max must be > 0');
    this.#max = max;
    this.#ttl = ttlMs;
  }

  get size() {
    return this.#map.size;
  }

  get(key, now = Date.now()) {
    const hit = this.#map.get(key);
    if (!hit) return undefined;
    if (hit.expires <= now) {
      this.#map.delete(key);
      return undefined;
    }
    this.#map.delete(key); // move to most-recent position
    this.#map.set(key, hit);
    return hit.value;
  }

  set(key, value, now = Date.now()) {
    this.#map.delete(key);
    this.#map.set(key, { value, expires: now + this.#ttl });
    while (this.#map.size > this.#max) this.#map.delete(this.#map.keys().next().value);
    return this;
  }

  delete(key) {
    return this.#map.delete(key);
  }
  clear() {
    this.#map.clear();
  }
}
