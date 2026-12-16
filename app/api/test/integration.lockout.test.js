// QAS-4 "react" tactic: lock the account and inform actors after repeated attempts.
// 5 blocked cross-company attempts within 10 minutes lock that user for 15 minutes (423 on every request),
// ACCOUNT_LOCKED goes to the user's own company security log and the user gets an email.
// The clock is fake, so we can move time forward without waiting.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, DEMO, VAULT_KEY } from './helpers.js';
import { validate, validateEvent } from './contract.js';
import { createApp } from '../src/app.js';
import { createDevIdentity } from '../src/adapters/identity/devTokens.js';
import { createLogMailer } from '../src/adapters/mail/mailers.js';

const NILE = DEMO.companies.nile, DELTA = DEMO.companies.delta;
const MIN = 60_000;
let api, t = Date.now();
const events = [];

before(async () => {
  api = await startApi({ clock: () => t });
  api.built.bus.subscribe('*', 'test-recorder', (e) => events.push(e));
});
after(async () => api.stop());

// A fresh Delta Textiles HR user for each test, so the tests do not affect each other.
let n = 0;
async function freshDeltaHr() {
  n++;
  const u = { _id: `u_lock_${n}`, email: `lock${n}@deltatextiles.example`, name: `Delta Tester ${n}`, role: 'hr', companyId: DELTA, companyName: 'Delta Textiles' };
  await api.store.collection('users').insertOne(u);
  return u;
}
const tryNile = (u) => api.call(u.email, 'GET', `/companies/${NILE}/quota`);
const ownQuota = (u) => api.call(u.email, 'GET', `/companies/${DELTA}/quota`);
async function attempts(u, count) {
  for (let i = 0; i < count; i++) assert.equal((await tryNile(u)).status, 403, `attempt ${i + 1} is a normal 403`);
}

test('4 attempts do not lock', async () => {
  const u = await freshDeltaHr();
  await attempts(u, 4);
  assert.equal((await ownQuota(u)).status, 200);
  assert.equal(await api.built.services.audit.isLocked(u._id), null);
});

test('attempts spread over more than 10 minutes do not lock', async () => {
  const u = await freshDeltaHr();
  await attempts(u, 4);
  t += 11 * MIN;
  await attempts(u, 1);
  assert.equal((await ownQuota(u)).status, 200, 'only 1 attempt in the last 10 minutes');
});

test('the 5th attempt locks: 423 problem+json on every request, logged in the own company, email sent', async () => {
  const u = await freshDeltaHr();
  await attempts(u, 5);
  const until = new Date(t + 15 * MIN).toISOString();

  // Every request is refused now: own company data, own account, and even public pages.
  for (const [m, p] of [['GET', `/companies/${DELTA}/quota`], ['GET', '/me'], ['GET', '/jobs'], ['GET', `/companies/${NILE}/quota`]]) {
    const r = await api.call(u.email, m, p);
    assert.equal(r.status, 423, `${m} ${p}`);
    assert.equal(r.headers.get('content-type'), 'application/problem+json; charset=utf-8');
    assert.equal(r.headers.get('retry-after'), String(15 * 60));
    assert.equal(r.body.type, 'https://daleelna.example/problems/account-locked');
    assert.equal(r.body.title, 'Your account is locked for a short time');
    assert.equal(r.body.lockedUntil, until);
    assert.match(r.body.detail, /unlocks at .* Cairo time/);
  }
  // Locked requests do not reach the policy, so they add no more CROSS_TENANT_BLOCKED entries.
  const nileLog = (await api.call(DEMO.hr, 'GET', `/companies/${NILE}/security-log`)).body;
  assert.equal(nileLog.filter((e) => e.actor === u._id && e.kind === 'CROSS_TENANT_BLOCKED').length, 5);
  assert.equal(nileLog.filter((e) => e.kind === 'ACCOUNT_LOCKED').length, 0, 'not in the other company log');

  // ACCOUNT_LOCKED is in the user's own company log (Delta), read here by Tamer, who is not locked.
  const deltaLog = (await api.call(DEMO.otherHr, 'GET', `/companies/${DELTA}/security-log`)).body;
  const locked = deltaLog.filter((e) => e.kind === 'ACCOUNT_LOCKED' && e.actor === u._id);
  assert.equal(locked.length, 1);
  for (const e of deltaLog) assert.equal(validate('SecurityEvent', e), null);

  // The event matches its schema, and the email reaches the locked HR user without the other company's details.
  const e = events.find((x) => x.type === 'account.locked' && x.data.uid === u._id);
  assert.equal(validateEvent(e), null);
  assert.deepEqual(e.data, { uid: u._id, companyId: DELTA, lockedUntil: until, attempts: 5 });
  await api.built.services.notifications.dispatch();
  const mail = api.mailer.sent.find((m) => m.to === u.email);
  assert.ok(mail, 'email sent to the locked user');
  assert.match(mail.subject, /locked for 15 minutes/);
  assert.match(mail.text, /unlocks by itself at .* Cairo time/);
  for (const word of ['Nile', NILE, 'Mariam', 'Salma']) assert.ok(!JSON.stringify([mail, e, locked]).includes(word), word);
});

test('the lock ends after 15 minutes', async () => {
  const u = await freshDeltaHr();
  await attempts(u, 5);
  t += 15 * MIN - 1000;
  const almost = await ownQuota(u);
  assert.equal(almost.status, 423);
  assert.equal(almost.headers.get('retry-after'), '1');
  t += 1000;
  assert.equal((await ownQuota(u)).status, 200);
  await attempts(u, 1); // a new attempt after the lock is a normal 403 and starts a new count
  assert.equal((await ownQuota(u)).status, 200);
});

test('normal users are never affected, before, during or after a lock', async () => {
  const u = await freshDeltaHr();
  const normal = async () => {
    assert.equal((await api.call(DEMO.member, 'GET', '/feed')).status, 200);
    assert.equal((await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota`)).status, 200);
    assert.equal((await api.call(DEMO.otherHr, 'GET', `/companies/${DELTA}/quota`)).status, 200, 'same company as the locked user');
    assert.equal((await api.call(null, 'GET', '/jobs')).status, 200);
  };
  await normal();
  await attempts(u, 5);
  assert.equal((await ownQuota(u)).status, 423);
  await normal();
  t += 15 * MIN;
  await normal();
});

test('the lock is in the database: a second API copy on the same database sees it', async () => {
  const u = await freshDeltaHr();
  await attempts(u, 5);
  const row = await api.store.collection('account_locks').findOne({ _id: u._id });
  assert.equal(row.until, new Date(t + 15 * MIN).toISOString());
  // Another copy trying to lock the same user at the same moment does nothing: one lock, one log entry, one email.
  const again = await Promise.all([api.built.services.audit.lockIfRepeated(u), api.built.services.audit.lockIfRepeated(u)]);
  assert.deepEqual(again, [null, null]);
  const own = (await api.call(DEMO.otherHr, 'GET', `/companies/${DELTA}/security-log`)).body;
  assert.equal(own.filter((e) => e.kind === 'ACCOUNT_LOCKED' && e.actor === u._id).length, 1);
  assert.equal(events.filter((e) => e.type === 'account.locked' && e.data.uid === u._id).length, 1);

  // A second copy (or the same API after a restart) shares nothing in memory with the first one.
  const config = { vaultKey: VAULT_KEY, corsOrigin: '*', rateLimitPerMin: 10_000, anonRateLimitPerMin: 10_000, faultDelayAfterCommitMs: 0, clock: () => t };
  const second = await createApp({ store: api.store, vault: api.vault, identity: createDevIdentity('test-secret'), mailer: createLogMailer(() => {}), config });
  const server = await new Promise((r) => { const s = second.app.listen(0, () => r(s)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}/v1`;
    const post = (email) => fetch(`${base}/dev/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) }).then((r) => r.json());
    const { token } = await post(u.email);
    const r = await fetch(`${base}/companies/${DELTA}/quota`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(r.status, 423);
  } finally {
    second.stop();
    server.close();
  }
});
