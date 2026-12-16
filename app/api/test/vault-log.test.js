import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createMemoryStore } from '../src/adapters/store/memoryStore.js';
import { createDevIdentity } from '../src/adapters/identity/devTokens.js';
import { createLogMailer } from '../src/adapters/mail/mailers.js';
import { seed, DEMO } from '../src/seed.js';
import { createConsentModule } from '../src/modules/consent/index.js';

const legacyKey = 'ab'.repeat(32);
const testKey = (fill) => Buffer.alloc(32, fill).toString('base64');
const keys = { k1: testKey(1), k2: testKey(2) };

function asLogLine(value) {
  if (value instanceof Error) return `${value.name}: ${value.message}\n${value.stack || ''}`;
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value); } catch { return String(value); }
}

async function captureLogs(action) {
  const lines = [];
  const methods = ['log', 'info', 'warn', 'error', 'debug', 'dir', 'trace'];
  const originalMethods = Object.fromEntries(methods.map((name) => [name, console[name]]));
  const stdoutWrite = process.stdout.write; const stderrWrite = process.stderr.write;
  for (const name of methods) console[name] = (...values) => lines.push(values.map(asLogLine).join(' '));
  const captureStream = (chunk, encoding, callback) => {
    lines.push(Buffer.isBuffer(chunk) ? chunk.toString() : String(chunk));
    const done = typeof encoding === 'function' ? encoding : callback;
    if (done) done();
    return true;
  };
  process.stdout.write = captureStream;
  process.stderr.write = captureStream;
  try { await action((...values) => lines.push(values.map(asLogLine).join(' '))); }
  finally {
    for (const name of methods) console[name] = originalMethods[name];
    process.stdout.write = stdoutWrite; process.stderr.write = stderrWrite;
  }
  return lines;
}

function assertNoPlaintext(lines, plaintextValues) {
  const output = lines.join('\n');
  for (const value of plaintextValues) assert.ok(!output.includes(value), `plaintext value appeared in logs: ${value}`);
}

test('vault rotation and card viewing never log plaintext record values', async () => {
  const values = {
    memberName: 'LOG_TEST_MEMBER_NAME_7391',
    nameOnCard: 'LOG_TEST_CARDHOLDER_NAME_6254',
    cardNumber: 'LOG_TEST_CARD_NUMBER_8472',
    validUntil: '2036-07-21',
    scanText: 'LOG_TEST_SCAN_CONTENT_9318',
  };
  const fileBase64 = Buffer.from(values.scanText).toString('base64');
  const plaintextValues = [...Object.values(values), fileBase64];
  const store = createMemoryStore('vault-log-main');
  const vault = createMemoryStore('vault-log-sensitive');
  await seed({ store, vault, vaultKey: legacyKey, vaultKeys: { k1: keys.k1 }, vaultActiveKeyId: 'k1', log: () => {} });

  const requestId = 'log-test-request';
  const writer = createConsentModule({ vault, key: legacyKey, keys: { k1: keys.k1 }, activeKeyId: 'k1' }).service;
  await writer.storeCard('u_laila', requestId, {
    nameOnCard: values.nameOnCard,
    cardNumber: values.cardNumber,
    validUntil: values.validUntil,
    fileBase64,
  });
  await store.collection('verification_requests').insertOne({
    _id: requestId, uid: 'u_laila', memberName: values.memberName, kind: 'pwd', state: 'pending',
    checks: [{ name: 'name_matches_profile', passed: false }], reviewers: [], createdAt: '2036-01-01T00:00:00.000Z',
  });

  let rotatedCount = 0;
  const rotationLogs = await captureLogs(async () => {
    const rotator = createConsentModule({ vault, key: legacyKey, keys, activeKeyId: 'k2' }).service;
    const result = await rotator.rotateKeys();
    rotatedCount = result.changed;
  });
  assert.ok(rotatedCount > 0);
  assertNoPlaintext(rotationLogs, plaintextValues);

  const apiLogs = await captureLogs(async (apiLog) => {
    const identity = createDevIdentity('vault-log-test-secret');
    const mailer = createLogMailer(apiLog);
    const config = {
      vaultKey: legacyKey, vaultKeys: keys, vaultActiveKeyId: 'k2', corsOrigin: '*',
      rateLimitPerMin: 10_000, anonRateLimitPerMin: 10_000, faultDelayAfterCommitMs: 0,
    };
    const built = await createApp({ store, vault, identity, mailer, config, log: apiLog });
    const server = await new Promise((resolve) => { const listening = built.app.listen(0, () => resolve(listening)); });
    try {
      const base = `http://127.0.0.1:${server.address().port}/v1`;
      const tokenResponse = await fetch(`${base}/dev/token`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: DEMO.verifier }),
      });
      const { token } = await tokenResponse.json();
      const response = await fetch(`${base}/verification-requests/${requestId}`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.card.nameOnCard, values.nameOnCard);
      assert.ok(body.card.cardNumberMasked.endsWith('8472'));
    } finally {
      built.stop();
      await new Promise((resolve) => server.close(resolve));
    }
  });
  assertNoPlaintext(apiLogs, plaintextValues);
  await store.close(); await vault.close();
});
