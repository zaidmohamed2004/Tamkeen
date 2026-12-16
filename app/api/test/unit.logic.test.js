// Unit tests for the pure rules inside modules (no HTTP, no database).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { required, canonical } from '../src/modules/quota/index.js';
import { findFeeText, DEFAULT_FEE_PHRASES, createJobsModule } from '../src/modules/jobs/index.js';
import { normalizeText } from '../src/modules/jobs/normalize.js';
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

test('normalize: Arabic letters, tashkeel, tatweel, Arabic digits, English case and spaces', () => {
  assert.equal(normalizeText('  أحمد   إبراهيم  آدم  '), 'احمد ابراهيم ادم');
  assert.equal(normalizeText('شركة مُتخصّصة فى التـدريب'), 'شركه متخصصه في التدريب');
  assert.equal(normalizeText('رُسُوم تَدْرِيب ٥٠٠ جنيه'), 'رسوم تدريب 500 جنيه');
  assert.equal(normalizeText('  Training   FEE  500 EGP '), 'training fee 500 egp');
});

test('scam check: catches Arabic tashkeel, alef forms, tatweel and Arabic digits', () => {
  assert.ok(findFeeText('يرجى دفع رُسوم تَدريب قبل البدء', DEFAULT_FEE_PHRASES));
  assert.ok(findFeeText('مطلوب رسوم التـقديم علي الوظيفه', ['رسوم التقديم']));
  assert.ok(findFeeText('رسوم تسجيل إدارية', ['رسوم تسجيل ادارية']));
  assert.ok(findFeeText('المطلوب ٥٠٠ جنيه رسوم قبل المقابلة', DEFAULT_FEE_PHRASES));
  assert.ok(findFeeText('دفع رسوم ٥٠٠ جنيه للتدريب', DEFAULT_FEE_PHRASES));
});

test('scam check: handles leading al- on phrase words in both directions and order', () => {
  assert.ok(findFeeText('يرجى دفع رسوم التدريب قبل البدء', ['رسوم تدريب']));
  assert.ok(findFeeText('يرجى دفع رسوم تدريب قبل البدء', ['رسوم التدريب']));
  assert.equal(findFeeText('وظيفة مكتبية بدون أي رسوم', DEFAULT_FEE_PHRASES), null);
  assert.equal(findFeeText('التدريب مجاني ولا توجد أي رسوم', ['رسوم تدريب']), null);
});

test('jobs search: Arabic query finds tashkeel and definite article variants', async () => {
  const s = createMemoryStore();
  const c = createSearchCache({ ttlMs: 10_000 });
  const jobsMod = createJobsModule({ store: s, cache: c, companies: {}, bus: {}, audit: {} });
  await s.collection('jobs').insertOne({ _id: 'j1', status: 'open', title: 'رُسوم تَدريب', requiredSkills: [], postedAt: '2026-01-02T00:00:00Z' });
  await s.collection('jobs').insertOne({ _id: 'j2', status: 'open', title: 'رسوم التدريب', requiredSkills: [], postedAt: '2026-01-01T00:00:00Z' });
  await s.collection('jobs').insertOne({ _id: 'j3', status: 'open', title: 'Remote Support Agent', requiredSkills: [], postedAt: '2026-01-01T00:00:00Z' });
  const res = await jobsMod.service.search({ q: 'رسوم تدريب' });
  assert.equal(res.total, 2);
  assert.deepEqual(res.items.map((i) => i.id), ['j1', 'j2']);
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

test('memory store: updateOne returns modifiedCount consistently', async () => {
  const s = createMemoryStore();
  const col = s.collection('rows');
  await col.insertOne({ _id: 'r1', status: 'pending' });
  assert.deepEqual(await col.updateOne({ _id: 'r1' }, { $set: { status: 'pending' } }), { matchedCount: 1, modifiedCount: 0 });
  const claim = await col.updateOne({ _id: 'r1', status: 'pending' }, { $set: { status: 'sending', leaseUntil: 1000 } });
  assert.equal(claim.matchedCount, 1);
  assert.equal(claim.modifiedCount, 1);
  const race = await col.updateOne({ _id: 'r1', status: 'pending' }, { $set: { status: 'sending', leaseUntil: 2000 } });
  assert.equal(race.matchedCount, 0);
  assert.equal(race.modifiedCount, 0);
  const unset = await col.updateOne({ _id: 'r1' }, { $unset: { leaseUntil: '' } });
  assert.equal(unset.modifiedCount, 1);
  const unsetAgain = await col.updateOne({ _id: 'r1' }, { $unset: { leaseUntil: '' } });
  assert.equal(unsetAgain.modifiedCount, 0);
});

test('search cache: expires after its TTL', async () => {
  const c = createSearchCache({ ttlMs: 20 });
  c.set('k', 1);
  assert.equal(c.get('k'), 1);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(c.get('k'), undefined);
});
