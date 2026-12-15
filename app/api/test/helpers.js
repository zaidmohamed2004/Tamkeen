// Starts a full Daleelna API on a random port for one test file.
// Uses MongoDB when TEST_MONGO_URL is set (CI), otherwise the in-memory store.
import { createApp } from '../src/app.js';
import { createMemoryStore } from '../src/adapters/store/memoryStore.js';
import { createMongoStore } from '../src/adapters/store/mongoStore.js';
import { createDevIdentity } from '../src/adapters/identity/devTokens.js';
import { createLogMailer } from '../src/adapters/mail/mailers.js';
import { seed, DEMO } from '../src/seed.js';

export { DEMO };
export const VAULT_KEY = 'ab'.repeat(32);

export async function startApi(extra = {}) {
  const url = process.env.TEST_MONGO_URL;
  const suffix = Math.random().toString(36).slice(2, 8);
  const store = url ? await createMongoStore(url, `test_${suffix}`) : createMemoryStore();
  const vault = url ? await createMongoStore(url, `test_${suffix}_vault`) : createMemoryStore();
  await seed({ store, vault, vaultKey: VAULT_KEY });
  const identity = createDevIdentity('test-secret');
  const mailer = createLogMailer(() => {});
  const config = { vaultKey: VAULT_KEY, corsOrigin: '*', rateLimitPerMin: 10_000, anonRateLimitPerMin: 10_000, faultDelayAfterCommitMs: 0, ...extra };
  const built = await createApp({ store, vault, identity, mailer, config });
  const server = await new Promise((r) => { const s = built.app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}/v1`;
  const tokens = {};
  async function as(email) {
    tokens[email] ||= (await (await fetch(`${base}/dev/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) })).json()).token;
    return tokens[email];
  }
  async function call(email, method, path, body, headers = {}) {
    const h = { 'content-type': 'application/json', ...headers };
    if (email) h.authorization = `Bearer ${await as(email)}`;
    const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, headers: r.headers, body: text ? JSON.parse(text) : null };
  }
  return {
    base, call, store, vault, mailer, built,
    async stop() { built.stop(); server.close(); if (url) { await store.dropAll(); await vault.dropAll(); } await store.close(); await vault.close(); },
  };
}
