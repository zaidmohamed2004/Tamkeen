// Unit tests for the pure rules inside modules (no HTTP, no database).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { required, canonical } from '../src/modules/quota/index.js';
import { findFeeText, DEFAULT_FEE_PHRASES } from '../src/modules/jobs/index.js';
import { score } from '../src/modules/matching/index.js';
import { createMemoryStore } from '../src/adapters/store/memoryStore.js';
import { createSearchCache } from '../src/shared/searchCache.js';

const v1 = { percent: 5, minHeadcount: 20, rounding: 'up' };

test('quota: 5% rounded up, nothing below 20 employees', () => {
  assert.equal(required(120, v1), 6);
  assert.equal(required(30, v1), 2);
  assert.equal(required(19, v1), 0);
  assert.equal(required(30, { ...v1, rounding: 'down' }), 1);
});

test('quota: canonical JSON sorts keys at every level', () => {
  assert.equal(canonical({ b: 1, a: [{ d: 1, c: 2 }] }), '{"a":[{"c":2,"d":1}],"b":1}');
});

test('scam check: catches fee wording, amounts and WhatsApp payment requests', () => {
  assert.equal(findFeeText('Hybrid job. 500 EGP training fee before start.', DEFAULT_FEE_PHRASES), '500 EGP training fee');
  assert.ok(findFeeText('Please pay a registration fee', DEFAULT_FEE_PHRASES));
  assert.ok(findFeeText('Send the deposit of 300 EGP', DEFAULT_FEE_PHRASES));
  assert.ok(findFeeText('Contact us on WhatsApp and transfer via Vodafone Cash', DEFAULT_FEE_PHRASES));
  assert.ok(findFeeText('يرجى دفع رسوم تدريب', DEFAULT_FEE_PHRASES));
  assert.equal(findFeeText('We never ask for money. Salary 9,000 EGP.', DEFAULT_FEE_PHRASES), null);
});

test('matching: score and plain reasons', () => {
  const p = { workNeeds: ['screen_reader_software', 'remote_work'], skills: ['english', 'arabic'] };
  const m = score(p, { accommodations: ['screen_reader_software', 'remote_work'], requiredSkills: ['english', 'arabic'] });
  assert.equal(m.score, 100);
  const half = score(p, { accommodations: ['screen_reader_software'], requiredSkills: ['english', 'excel'] });
  assert.equal(half.score, 50);
  assert.ok(half.reasons.some((r) => r.includes('matches 1 of 2 skills')));
});

test('memory store: transaction rolls back on error, unique index holds', async () => {
  const s = createMemoryStore();
  await s.createIndex('a', { k: 1 }, { unique: true });
  await s.collection('a').insertOne({ _id: '1', k: 'x' });
  await assert.rejects(s.withTransaction(async (tx) => { await tx.collection('a').insertOne({ _id: '2', k: 'y' }); throw new Error('boom'); }));
  assert.equal(await s.collection('a').countDocuments({}), 1);
  await assert.rejects(s.collection('a').insertOne({ _id: '3', k: 'x' }), (e) => e.code === 11000);
  await assert.rejects(s.collection('a').insertOne({ _id: '1', k: 'z' }), (e) => e.code === 11000);
});

test('search cache: expires after its TTL', async () => {
  const c = createSearchCache({ ttlMs: 20 });
  c.set('k', 1);
  assert.equal(c.get('k'), 1);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(c.get('k'), undefined);
});
