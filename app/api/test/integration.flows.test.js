// Integration tests across component boundaries: pipeline -> modules -> event bus -> other modules -> store.
// Each test names the M3 test id from docs/traceability/traceability.csv it gives evidence for.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, DEMO } from './helpers.js';
import { validate, validateEvent } from './contract.js';
import { JOBS } from '../src/seed.js';
import { importReport, importLog } from '../tools/auditor-tool.js';

let api; const events = [];
const NILE = DEMO.companies.nile, DELTA = DEMO.companies.delta;
before(async () => { api = await startApi(); api.built.bus.subscribe('*', 'test-recorder', (e) => events.push(e)); });
after(async () => api.stop());

const apply = (key, jobId = JOBS.support, extra = {}) => api.call(DEMO.member, 'POST', '/applications', { jobId, sharedNeeds: ['screen_reader_software', 'remote_work'], coverNote: 'I use NVDA daily and can start in January', ...extra }, { 'idempotency-key': key });

test('T-AV-05 (part): the same Idempotency-Key never creates two applications', async () => {
  const [a, b] = await Promise.all([apply('dup-1'), apply('dup-1')]);
  assert.ok([a.status, b.status].includes(201));
  const c = await apply('dup-1');
  assert.equal(c.status, 201);
  assert.equal(c.headers.get('idempotent-replayed'), 'true');
  const mine = await api.call(DEMO.member, 'GET', '/applications');
  assert.equal(mine.body.filter((x) => x.jobId === JOBS.support).length, 1);
  const other = await api.call(DEMO.member, 'POST', '/applications', { jobId: JOBS.dataEntry, sharedNeeds: [] }, { 'idempotency-key': 'dup-1' });
  assert.equal(other.status, 409, 'same key with a different body is refused');
});

test('T-SEC-04: 20 cross-company requests are denied, return nothing and are logged within 1 s', async () => {
  const { body: [app] } = await api.call(DEMO.member, 'GET', '/applications');
  const attempts = [];
  for (let i = 0; i < 5; i++) {
    attempts.push(['GET', `/companies/${NILE}/quota`], ['GET', `/companies/${NILE}/quota/report?month=2026-12`], ['PATCH', `/applications/${app.id}/status`, { status: 'viewed' }], ['GET', `/jobs/${JOBS.support}/applications`]);
  }
  // The 20 requests come from 5 fresh Delta Textiles HR users, 4 each, so nobody reaches the account lock
  // (5 in 10 minutes). The lock itself is tested in integration.lockout.test.js.
  const deltaHr = [];
  for (let i = 1; i <= 5; i++) {
    const u = { _id: `u_delta_hr_${i}`, email: `hr${i}@deltatextiles.example`, name: `Delta HR ${i}`, role: 'hr', companyId: DELTA, companyName: 'Delta Textiles' };
    await api.store.collection('users').insertOne(u);
    deltaHr.push(u);
  }
  // The Access Policy awaits the audit write before it answers 403, so a reply in < 1 s means logged in < 1 s.
  for (const [i, [m, p, b]] of attempts.entries()) {
    const t = Date.now();
    const r = await api.call(deltaHr[Math.floor(i / 4)].email, m, p, b);
    assert.ok(Date.now() - t < 1000, 'denied and logged within 1 s');
    assert.equal(r.status, 403, `${m} ${p}`);
    assert.equal(r.headers.get('content-type'), 'application/problem+json; charset=utf-8');
    assert.ok(!JSON.stringify(r.body).includes('Salma'), 'no data from the other company');
  }
  const log = await api.call(DEMO.hr, 'GET', `/companies/${NILE}/security-log`);
  const blocked = log.body.filter((e) => e.kind === 'CROSS_TENANT_BLOCKED');
  assert.equal(blocked.length, 20);
  assert.ok(blocked.every((e) => deltaHr.some((u) => u._id === e.actor)), 'every actor is a Delta HR user');
  const own = await api.call(DEMO.otherHr, 'GET', `/companies/${DELTA}/security-log`);
  assert.equal(own.status, 200);
});

test('FR-14 job safety (extension of QAS-4): 10 job posts with fee text or a missing confirmation get 422 and are logged', async () => {
  const base = { title: 'Accounts Payable Assistant', city: 'Nasr City', remote: false, accommodations: ['flexible_hours'], interviewFormats: ['written'], confirmations: { realJob: true, neverAskForMoney: true } };
  const bad = ['500 EGP training fee', 'registration fee required', 'pay to apply today', 'security deposit of 1000 EGP', 'WhatsApp us and transfer by Vodafone Cash', 'رسوم تدريب 300 جنيه', 'application fee', 'processing fee 200 LE', 'fee of 250 EGP'];
  for (const text of bad) {
    const r = await api.call(DEMO.hr, 'POST', '/jobs', { ...base, description: `Hybrid, 3 remote days. ${text}.` });
    assert.equal(r.status, 422, text);
  }
  const noTick = await api.call(DEMO.hr, 'POST', '/jobs', { ...base, description: 'Fine job', confirmations: { realJob: true } });
  assert.equal(noTick.status, 422);
  const log = await api.call(DEMO.hr, 'GET', `/companies/${NILE}/security-log`);
  assert.equal(log.body.filter((e) => e.kind === 'JOB_FEE_TEXT_BLOCKED').length, 9);
  const good = await api.call(DEMO.hr, 'POST', '/jobs', { ...base, description: 'Hybrid, 3 remote days. We never ask for money.' });
  assert.equal(good.status, 201);
});

test('T-SEC-03: company-facing responses match the OpenAPI schemas and carry no disability data', async () => {
  const shared = await apply('share-1', JOBS.dataEntry, { shareVerified: true });
  assert.equal(shared.status, 201);
  const list = await api.call(DEMO.hr, 'GET', `/jobs/${JOBS.dataEntry}/applications`);
  assert.equal(list.status, 200);
  for (const a of list.body) assert.equal(validate('CompanyApplicationView', a), null);
  assert.equal(list.body[0].verifiedBadge, true, 'badge only because she ticked it');
  const listSupport = await api.call(DEMO.hr, 'GET', `/jobs/${JOBS.support}/applications`);
  assert.equal(listSupport.body[0].verifiedBadge, undefined, 'sharing verified is off by default');
  const q = await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota`);
  assert.equal(validate('QuotaSnapshot', q.body), null);
  const hires = await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota/hires`);
  for (const h of hires.body) assert.equal(validate('QuotaHire', h), null);
  const sec = await api.call(DEMO.hr, 'GET', `/companies/${NILE}/security-log`);
  for (const s of sec.body) assert.equal(validate('SecurityEvent', s), null);
  const all = JSON.stringify([list.body, q.body, hires.body, sec.body]);
  for (const word of ['disability', 'ISC-', 'cardNumber', 'statusCipher', 'diagnosis']) assert.ok(!all.includes(word), word);
});

test('FR-15 + T-INT-08: hire is recorded, then counted only after the member confirms', async () => {
  const before = (await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota`)).body;
  assert.deepEqual([before.required, before.current, before.gap], [6, 2, 4]);
  const { body: apps } = await api.call(DEMO.member, 'GET', '/applications');
  const a = apps.find((x) => x.jobId === JOBS.support);
  const hired = await api.call(DEMO.hr, 'PATCH', `/applications/${a.id}/status`, { status: 'hired', startDate: '2026-12-01' });
  assert.equal(hired.body.hireState, 'RECORDED_NOT_COUNTED');
  const mid = (await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota`)).body;
  assert.equal(mid.gap, 4, 'not counted before the member confirms');
  const wrong = await api.call(DEMO.verifier, 'POST', `/applications/${a.id}/confirm-start`, { startedOn: '2026-12-01', countConsent: true });
  assert.equal(wrong.status, 403);
  const ok = await api.call(DEMO.member, 'POST', `/applications/${a.id}/confirm-start`, { startedOn: '2026-12-01', countConsent: true }, { 'idempotency-key': 'confirm-1' });
  assert.equal(ok.body.hireState, 'CONFIRMED');
  const after = (await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota`)).body;
  assert.deepEqual([after.current, after.gap], [3, 3]);
  const hires = (await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota/hires`)).body;
  assert.equal(hires.find((h) => h.name === 'Hana Mostafa').reason, 'not_confirmed_by_employee');
  assert.equal(hires.find((h) => h.name === 'Laila Mahmoud').reason, 'card_not_verified');
});

test('T-INT-08: 12 reports (3 companies x 4 months, rule change in month 3) are schema-valid and equal the dashboard', async () => {
  const rule = await api.call(DEMO.admin, 'POST', '/admin/quota-rules', { version: 'EG-L10-2018-A22-v2', percent: 6, minHeadcount: 20, rounding: 'up', effectiveFrom: '2027-02-01', legalReference: 'test rule for the exercise' });
  assert.equal(rule.status, 201);
  const { createHash } = await import('node:crypto');
  const { canonical } = await import('../src/modules/quota/index.js');
  let n = 0; const good = [];
  for (const [cid, email] of [[NILE, DEMO.hr], [DELTA, DEMO.otherHr], [DEMO.companies.cairo, DEMO.admin]]) {
    for (const m of ['2026-12', '2027-01', '2027-02', '2027-03']) {
      const r = await api.call(email, 'GET', `/companies/${cid}/quota/report?month=${m}`);
      assert.equal(r.status, 200);
      assert.equal(validate('ComplianceReport', r.body), null);
      const snap = await api.built.services.quota.recalc(cid, m);
      assert.deepEqual([r.body.required, r.body.verifiedHires, r.body.gap, r.body.ruleVersion], [snap.required, snap.current, snap.gap, snap.ruleVersion]);
      assert.equal(r.body.ruleVersion, m >= '2027-02' ? 'EG-L10-2018-A22-v2' : 'EG-L10-2018-A22-v1');
      const { sha256, ...rest } = r.body;
      assert.equal(createHash('sha256').update(canonical(rest)).digest('hex'), sha256);
      assert.ok(r.body.hires.every((h) => h.counts === (h.reason === 'counts')), 'unconfirmed hires never counted');
      good.push(r.body);
      n++;
    }
  }
  assert.equal(n, 12);

  // QAS-8 response: the auditor's tool accepts 100% of the real reports ...
  for (const r of good) assert.deepEqual(importReport(r, 'daleelna'), { accepted: true, reason: null });
  // ... and rejects 100% of edited or broken ones, and logs each rejection.
  const nile = good.find((r) => r.companyId === NILE && r.hires.length > 0);
  const copy = () => structuredClone(nile);
  const broken = {
    'number changed, checksum left as is': (() => { const r = copy(); r.gap = Math.max(0, r.gap - 1); return r; })(),
    'required field missing': (() => { const r = copy(); delete r.ruleVersion; return r; })(),
    'extra disability field added': (() => { const r = copy(); r.hires[0].disabilityType = 'visual'; return r; })(),
    'wrong checksum': (() => { const r = copy(); r.sha256 = '0'.repeat(64); return r; })(),
    'unconfirmed hire counted, checksum recomputed': (() => {
      const r = copy(); const h = r.hires.find((x) => !x.counts); h.counts = true; r.verifiedHires += 1; r.gap = Math.max(0, r.required - r.verifiedHires);
      const { sha256, ...rest } = r; r.sha256 = createHash('sha256').update(canonical(rest)).digest('hex'); return r;
    })(),
  };
  const before = importLog.filter((e) => !e.accepted).length;
  for (const [name, r] of Object.entries(broken)) {
    const res = importReport(r, name);
    assert.equal(res.accepted, false, name);
  }
  assert.equal(importLog.filter((e) => !e.accepted).length - before, 5, 'every rejection is logged');
});

test('T-MOD-07: a new rule version changes the result with no code change; past months keep v1', async () => {
  const denied = await api.call(DEMO.hr, 'GET', '/admin/quota-rules');
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('content-type'), 'application/problem+json; charset=utf-8');
  const list = await api.call(DEMO.admin, 'GET', '/admin/quota-rules');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.map((rule) => rule.version), ['EG-L10-2018-A22-v2', 'EG-L10-2018-A22-v1']);
  const dec = await api.built.services.quota.recalc(NILE, '2026-12');
  const mar = await api.built.services.quota.recalc(NILE, '2027-03');
  assert.equal(dec.required, 6); // 5% of 120
  assert.equal(mar.required, 8); // 6% of 120 = 7.2, rounded up
});

test('FR-09: a failed card check cannot be approved by one verifier; a second, different verifier can', async () => {
  const list = await api.call(DEMO.verifier, 'GET', '/verification-requests');
  const r = list.body.find((x) => x.memberName === 'Laila Mahmoud');
  assert.ok(r.checks.some((c) => !c.passed));
  const view = await api.call(DEMO.verifier, 'GET', `/verification-requests/${r.id}`);
  assert.equal(view.body.card.nameOnCard, 'Laila Mostafa');
  assert.ok(view.body.card.cardNumberMasked.endsWith('3-02') && !view.body.card.cardNumberMasked.includes('ISC'));
  assert.ok(view.body.card.watermark.includes('Heba Samir'));
  const encryptedCard = await api.vault.collection('card_files').findOne({ _id: r.id });
  await api.vault.collection('card_files').updateOne({ _id: r.id }, { $set: { keyId: 'missing-key' } });
  const unknownKey = await api.call(DEMO.verifier, 'GET', `/verification-requests/${r.id}`);
  assert.equal(unknownKey.status, 500);
  assert.equal(unknownKey.headers.get('content-type'), 'application/problem+json; charset=utf-8');
  assert.match(unknownKey.body.title, /encryption key is unavailable/);
  await api.vault.collection('card_files').updateOne({ _id: r.id }, { $set: { keyId: encryptedCard.keyId } });
  assert.equal((await api.call(DEMO.verifier, 'PUT', `/verification-requests/${r.id}/decision`, { decision: 'approved' })).status, 409);
  assert.equal((await api.call(DEMO.verifier, 'POST', `/verification-requests/${r.id}/second-review`)).status, 202);
  assert.equal((await api.call(DEMO.verifier, 'PUT', `/verification-requests/${r.id}/decision`, { decision: 'approved' })).status, 409, 'same verifier again');
  const second = await api.call(DEMO.verifier2, 'PUT', `/verification-requests/${r.id}/decision`, { decision: 'rejected', reason: 'Name and date do not match' });
  assert.equal(second.status, 200);
  assert.equal(await api.built.services.consent.leftoverCards(), 0, 'scan deleted after the decision');
});

test('network: feed has posts and up to 3 matching jobs; invitations can be accepted', async () => {
  const feed = await api.call(DEMO.member, 'GET', '/feed');
  assert.equal(validate('Feed', { ...feed.body, matchingJobs: [] }), null);
  assert.ok(feed.body.posts.length >= 2);
  assert.ok(feed.body.matchingJobs.length <= 3 && feed.body.matchingJobs[0].match.score >= 80);
  const net = await api.call(DEMO.member, 'GET', '/connections');
  const inv = net.body.find((c) => c.state === 'invited' && c.direction === 'received' && c.kind === 'connection');
  const acc = await api.call(DEMO.member, 'PUT', `/connections/${inv.id}`, { answer: 'accept' });
  assert.equal(acc.body.state, 'connected');
});

test('access policy: deny by default and role checks', async () => {
  assert.equal((await api.call(null, 'GET', '/feed')).status, 401);
  assert.equal((await api.call(DEMO.member, 'GET', '/verification-requests')).status, 403);
  assert.equal((await api.call(DEMO.member, 'GET', '/not-in-the-policy-table')).status, 404);
  assert.equal((await api.call(DEMO.hr, 'POST', '/admin/quota-rules', {})).status, 403);
  assert.equal((await api.call(DEMO.member, 'GET', '/admin/quota-rules')).status, 403);
});

test('admin fee-phrases: role check, duplicate 409, audit log, live catch and delete', async () => {
  const ADMIN = 'admin@daleelna.example';
  assert.equal((await api.call(DEMO.hr, 'GET', '/admin/fee-phrases')).status, 403);
  assert.equal((await api.call(DEMO.member, 'POST', '/admin/fee-phrases', { phrase: 'كشف طبي مدفوع' })).status, 403);

  const added = await api.call(ADMIN, 'POST', '/admin/fee-phrases', { phrase: '  كشف   طِبّي  مَدفوع ' }, { 'idempotency-key': 'fp-1' });
  assert.equal(added.status, 201);
  assert.equal(added.body.phrase, 'كشف طبي مدفوع');
  const replayed = await api.call(ADMIN, 'POST', '/admin/fee-phrases', { phrase: '  كشف   طِبّي  مَدفوع ' }, { 'idempotency-key': 'fp-1' });
  assert.equal(replayed.status, 201);
  assert.equal(replayed.headers.get('idempotent-replayed'), 'true');
  assert.equal((await api.call(ADMIN, 'POST', '/admin/fee-phrases', { phrase: 'كشف طبي مدفوع' })).status, 409);

  const list = await api.call(ADMIN, 'GET', '/admin/fee-phrases');
  assert.equal(list.status, 200);
  assert.ok(list.body.some((p) => p.id === added.body.id && p.phrase === 'كشف طبي مدفوع'));

  const base = { title: 'Data Clerk', city: 'Cairo', remote: false, accommodations: ['flexible_hours'], interviewFormats: ['written'], confirmations: { realJob: true, neverAskForMoney: true } };
  const blocked = await api.call(DEMO.hr, 'POST', '/jobs', { ...base, description: 'مطلوب كشف طبي مدفوع قبل التعيين' });
  assert.equal(blocked.status, 422);

  const del = await api.call(ADMIN, 'DELETE', `/admin/fee-phrases/${added.body.id}`);
  assert.equal(del.status, 204);
  const allowed = await api.call(DEMO.hr, 'POST', '/jobs', { ...base, description: 'مطلوب كشف طبي مدفوع قبل التعيين' });
  assert.equal(allowed.status, 201);

  const logs = await api.store.collection('audit_log').find({ kind: { $in: ['FEE_PHRASE_ADDED', 'FEE_PHRASE_DELETED'] } });
  assert.equal(logs.length, 2);
  assert.ok(logs.every((l) => l.actor === 'u_admin'));
});

test('events: every event published in this run matches its JSON Schema and carries no disability data', () => {
  assert.ok(events.length >= 5);
  for (const e of events) assert.equal(validateEvent(e), null, `${e.type}: ${validateEvent(e)}`);
  const types = new Set(events.map((e) => e.type));
  for (const t of ['application.submitted', 'application.status_changed', 'employee.hired', 'hire.confirmed', 'quota.recalculated']) assert.ok(types.has(t), t);
});
