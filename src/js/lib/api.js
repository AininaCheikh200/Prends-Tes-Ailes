// Fetch helper for paginated JSON endpoints.
// - Always asks for one page at a time (?page=&size=), never a whole collection.
// - Responses are kept in a small LRU cache (20 pages, 60 s) so going back is instant
//   without the cache growing over a long session.
// - The caller's AbortSignal cancels the request when the page is left.
import { BoundedCache } from './bounded-cache.js';

const cache = new BoundedCache({ max: 20, ttlMs: 60_000 });
export const MAX_PAGE_SIZE = 50;

export async function getPage(path, { page = 1, size = 20, signal } = {}) {
  const url = new URL(path, location.origin);
  url.searchParams.set('page', String(Math.max(1, page | 0)));
  url.searchParams.set('size', String(Math.min(MAX_PAGE_SIZE, Math.max(1, size | 0))));
  const key = url.pathname + url.search;

  const cached = cache.get(key);
  if (cached) return cached;

  const res = await fetch(url, { signal, headers: { Accept: 'application/json' }, credentials: 'same-origin' });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url.pathname}`);
  const data = await res.json(); // expected shape: { items: [], total: number }
  cache.set(key, data);
  return data;
}

export function clearApiCache() {
  cache.clear();
}
