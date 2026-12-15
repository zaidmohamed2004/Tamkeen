// Draft Store (ADR-005): keeps form answers and their Idempotency-Key in IndexedDB until the API confirms.
// Drafts are cleared on sign-out so the next person on a shared device does not see them.
const DB = 'daleelna-drafts', STORE = 'drafts';
function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode); const s = t.objectStore(STORE);
    const req = fn(s);
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}
export const drafts = {
  get: (id) => tx('readonly', (s) => s.get(id)).catch(() => null),
  save: (id, value) => tx('readwrite', (s) => s.put({ ...value, savedAt: Date.now() }, id)).catch(() => {}),
  remove: (id) => tx('readwrite', (s) => s.delete(id)).catch(() => {}),
  clear: () => tx('readwrite', (s) => s.clear()).catch(() => {}),
};
