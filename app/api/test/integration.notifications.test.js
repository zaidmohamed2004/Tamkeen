// Outbox claiming, lease recovery, error classification, and store updateOne consistency.
// Uses MongoDB when TEST_MONGO_URL is set (CI), otherwise the in-memory store.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createMemoryStore } from '../src/adapters/store/memoryStore.js';
import { createMongoStore } from '../src/adapters/store/mongoStore.js';
import { createDevIdentity } from '../src/adapters/identity/devTokens.js';
import { createBrevoMailer } from '../src/adapters/mail/mailers.js';
import { createEventBus } from '../src/shared/eventBus.js';
import { seed } from '../src/seed.js';

const VAULT_KEY = 'ab'.repeat(32);
const url = process.env.TEST_MONGO_URL;
const bus = createEventBus();

let store, vault, t, sent, sendHandler, app1, app2;

function outboxRow(id, extra = {}) {
  const event = bus.envelope('application.submitted', 'Applications Module', {
    applicationId: `app_${id}`,
    jobId: 'j00000000000000000support',
    companyId: 'c0000000000000000000nile',
    memberUid: 'u_salma',
  });
  return { _id: id, event, status: 'pending', attempts: 0, createdAt: new Date(t).toISOString(), ...extra };
}

before(async () => {
  const suffix = Math.random().toString(36).slice(2, 8);
  store = url ? await createMongoStore(url, `test_notif_${suffix}`) : createMemoryStore('notif_main');
  vault = url ? await createMongoStore(url, `test_notif_${suffix}_vault`) : createMemoryStore('notif_vault');
  await seed({ store, vault, vaultKey: VAULT_KEY });

  t = Date.UTC(2026, 11, 17, 10, 0, 0);
  sent = [];
  sendHandler = async (msg) => { sent.push(msg); };

  const mailer = { kind: 'test', send: (msg) => sendHandler(msg) };
  const identity = createDevIdentity('test-secret');
  const config = { vaultKey: VAULT_KEY, corsOrigin: '*', rateLimitPerMin: 10_000, anonRateLimitPerMin: 10_000, faultDelayAfterCommitMs: 0, clock: () => t };

  app1 = await createApp({ store, vault, identity, mailer, config });
  app2 = await createApp({ store, vault, identity, mailer, config });
});

beforeEach(async () => {
  sent = [];
  sendHandler = async (msg) => { sent.push(msg); };
  await store.collection('outbox').deleteMany({});
  await store.collection('audit_log').deleteMany({ kind: 'EMAIL_FAILED' });
});

after(async () => {
  app1.stop();
  app2.stop();
  if (url) {
    await store.dropAll();
    await vault.dropAll();
  }
  await store.close();
  await vault.close();
});

test('store updateOne returns consistent matchedCount and modifiedCount', async () => {
  const col = store.collection('outbox');
  await col.insertOne(outboxRow('u1'));

  const noop = await col.updateOne({ _id: 'u1' }, { $set: { status: 'pending' } });
  assert.deepEqual(noop, { matchedCount: 1, modifiedCount: 0 });

  const [a, b] = await Promise.all([
    col.updateOne({ _id: 'u1', status: 'pending' }, { $set: { status: 'sending', leaseUntil: t + 60_000 } }),
    col.updateOne({ _id: 'u1', status: 'pending' }, { $set: { status: 'sending', leaseUntil: t + 60_000 } }),
  ]);
  const counts = [a.modifiedCount, b.modifiedCount].sort();
  assert.deepEqual(counts, [0, 1]);
  assert.deepEqual([a.matchedCount, b.matchedCount].sort(), [0, 1]);

  const missing = await col.updateOne({ _id: 'does_not_exist' }, { $set: { status: 'sent' } });
  assert.deepEqual(missing, { matchedCount: 0, modifiedCount: 0 });
});

test('two dispatchers running at the same time send each email exactly once', async () => {
  await store.collection('outbox').insertMany([outboxRow('c1'), outboxRow('c2')]);
  sendHandler = async (msg) => {
    await new Promise((r) => setTimeout(r, 15));
    sent.push(msg);
  };

  await Promise.all([app1.services.notifications.dispatch(), app2.services.notifications.dispatch()]);

  assert.equal(sent.length, 2);
  const rows = await store.collection('outbox').find({ _id: { $in: ['c1', 'c2'] } });
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.status, 'sent');
    assert.equal(row.leaseUntil, undefined);
    assert.ok(row.sentAt);
  }
});

test('a row stuck in sending is reclaimed and sent after its lease expires', async () => {
  await store.collection('outbox').insertOne(outboxRow('l1', { status: 'sending', leaseUntil: t + 60_000 }));

  t += 30_000;
  await app1.services.notifications.dispatch();
  assert.equal(sent.length, 0);
  assert.equal((await store.collection('outbox').findOne({ _id: 'l1' })).status, 'sending');

  t += 31_000;
  await app2.services.notifications.dispatch();
  assert.equal(sent.length, 1);
  const row = await store.collection('outbox').findOne({ _id: 'l1' });
  assert.equal(row.status, 'sent');
  assert.equal(row.leaseUntil, undefined);
});

test('429 and 5xx stay pending with backoff and succeed on retry', async () => {
  await store.collection('outbox').insertOne(outboxRow('r429'));
  let calls = 0;
  sendHandler = async (msg) => {
    calls++;
    if (calls === 1) throw Object.assign(new Error('Brevo replied 429'), { status: 429 });
    if (calls === 2) throw Object.assign(new Error('Brevo replied 503'), { status: 503 });
    sent.push(msg);
  };

  await app1.services.notifications.dispatch();
  let row = await store.collection('outbox').findOne({ _id: 'r429' });
  assert.equal(row.status, 'pending');
  assert.equal(row.attempts, 1);
  assert.equal(row.nextTryAt, t + 2000);
  assert.equal(row.leaseUntil, undefined);

  t += 1999;
  await app1.services.notifications.dispatch();
  assert.equal(calls, 1);

  t += 1;
  await app1.services.notifications.dispatch();
  row = await store.collection('outbox').findOne({ _id: 'r429' });
  assert.equal(calls, 2);
  assert.equal(row.status, 'pending');
  assert.equal(row.attempts, 2);
  assert.equal(row.nextTryAt, t + 4000);

  t += 4000;
  await app1.services.notifications.dispatch();
  row = await store.collection('outbox').findOne({ _id: 'r429' });
  assert.equal(sent.length, 1);
  assert.equal(row.status, 'sent');
  assert.equal((await store.collection('audit_log').find({ kind: 'EMAIL_FAILED' })).length, 0);
});

test('400 ends as failed immediately with an audit entry', async () => {
  await store.collection('outbox').insertOne(outboxRow('f400'));
  sendHandler = async () => {
    throw Object.assign(new Error('Brevo replied 400'), { status: 400 });
  };

  await app1.services.notifications.dispatch();
  const row = await store.collection('outbox').findOne({ _id: 'f400' });
  assert.equal(row.status, 'failed');
  assert.equal(row.attempts, 1);
  assert.equal(row.lastError, 'Brevo replied 400');
  assert.equal(row.leaseUntil, undefined);
  assert.equal(row.nextTryAt, undefined);

  await app1.services.notifications.dispatch();
  assert.equal((await store.collection('outbox').findOne({ _id: 'f400' })).attempts, 1);

  const audits = await store.collection('audit_log').find({ kind: 'EMAIL_FAILED' });
  assert.equal(audits.length, 1);
  assert.match(audits[0].summary, /f400/);
  assert.match(audits[0].summary, /400/);
});

test('brevo mailer attaches HTTP status to thrown errors', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('bad request', { status: 400 });
  try {
    const brevo = createBrevoMailer('fake-key');
    await assert.rejects(
      brevo.send({ to: 'x@daleelna.example', subject: 'hi', text: 'test' }),
      (err) => err.status === 400 && /400/.test(err.message),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});
