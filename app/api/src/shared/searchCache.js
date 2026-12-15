// Search Cache: in-memory LRU with a time-to-live (ADR-007, tactic: maintain multiple copies of data).
export function createSearchCache({ ttlMs = 60_000, max = 500 } = {}) {
  const map = new Map();
  let hits = 0, misses = 0;
  return {
    get(key) {
      const e = map.get(key);
      if (!e || e.expires < Date.now()) { map.delete(key); misses++; return undefined; }
      map.delete(key); map.set(key, e); hits++;
      return e.value;
    },
    set(key, value) {
      map.set(key, { value, expires: Date.now() + ttlMs });
      if (map.size > max) map.delete(map.keys().next().value);
    },
    clear() { map.clear(); },
    stats: () => ({ size: map.size, hits, misses }),
  };
}
