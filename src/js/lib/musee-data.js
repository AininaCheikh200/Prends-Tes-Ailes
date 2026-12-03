// Museum data access. Each page downloads only what it shows:
// the small index (rooms, one-line summaries, tours) and, when needed, ONE room's full texts.
// Responses are kept in a bounded LRU cache (8 entries, 10 min) so moving between rooms
// and exhibits is instant without the cache growing over a long visit.
import { BoundedCache } from './bounded-cache.js';

const cache = new BoundedCache({ max: 8, ttlMs: 10 * 60_000 });

async function getJSON(url, signal) {
  const hit = cache.get(url);
  if (hit) return hit;
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  const data = await res.json();
  cache.set(url, data);
  return data;
}

export const getIndex = (signal) => getJSON('/data/musee/index.json', signal);

export const getSalle = (id, signal) => getJSON(`/data/musee/salles/${encodeURIComponent(id)}.json`, signal);

/** Full exhibit + its room summary, or null if the id does not exist. */
export async function getOeuvre(id, signal) {
  const index = await getIndex(signal);
  const summary = index.oeuvres.find((o) => o.id === id);
  if (!summary) return null;
  const room = await getSalle(summary.salle, signal);
  return {
    index,
    oeuvre: room.oeuvres.find((o) => o.id === id),
    salle: index.salles.find((s) => s.id === summary.salle),
    voisines: room.oeuvres,
  };
}
