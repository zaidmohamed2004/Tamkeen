// Quota Module. Owns: quota_rules, employments, quota_snapshots, compliance_reports.
// Rules are versioned data (ADR-006). A hire counts only after hire.confirmed and a verified card (ADR-009).
// Every report is signed with our Ed25519 key, so an auditor can check that Daleelna made it (ADR-016).
import { Router } from 'express';
import { createHash } from 'node:crypto';
import { CompactSign } from 'jose';
import { check, problems } from '../../shared/problem.js';
import { newId, now, month } from '../../shared/ids.js';

export function required(headcount, rule) {
  if (headcount < rule.minHeadcount) return 0;
  const raw = (headcount * rule.percent) / 100;
  return rule.rounding === 'down' ? Math.floor(raw) : rule.rounding === 'nearest' ? Math.round(raw) : Math.ceil(raw);
}

// Canonical JSON (keys sorted) so the checksum is the same in any language.
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

export function createQuotaModule({ store, companies, accounts, consent, bus, reportKey }) {
  const rules = () => store.collection('quota_rules');
  const emp = () => store.collection('employments');
  const snaps = () => store.collection('quota_snapshots');
  const reports = () => store.collection('compliance_reports');

  async function ruleFor(m) {
    const [r] = await rules().find({ effectiveFrom: { $lte: `${m}-31` } }, { sort: { effectiveFrom: -1 }, limit: 1 });
    return r;
  }

  async function recalc(companyId, m = month()) {
    const c = await companies.getCompany(companyId);
    if (!c) throw problems.notFound('This company');
    const rule = await ruleFor(m);
    const counted = await emp().countDocuments({ companyId, counts: true, startDate: { $lte: `${m}-31` } });
    const pending = await emp().countDocuments({ companyId, reason: 'not_confirmed_by_employee' });
    const req = required(c.headcount, rule);
    const snap = { companyId, companyName: c.name, month: m, headcount: c.headcount, required: req, current: counted, pendingHires: pending, gap: Math.max(0, req - counted), percent: rule.percent, ruleVersion: rule.version, computedAt: now() };
    await snaps().updateOne({ companyId, month: m }, { $set: snap }, { upsert: true });
    return snap;
  }

  // Event handlers (subscribed in app.js). Both are idempotent: they upsert by applicationId.
  async function onHired(e) {
    const u = await accounts.getUser(e.data.memberUid);
    await emp().updateOne({ _id: e.data.applicationId }, { $set: { companyId: e.data.companyId, uid: e.data.memberUid, name: u?.name || 'Unknown', startDate: e.data.startDate, counts: false, reason: 'not_confirmed_by_employee' } }, { upsert: true });
    const s = await recalc(e.data.companyId);
    await bus.publish(bus.envelope('quota.recalculated', 'Quota Module', pick(s)));
  }
  async function onConfirmed(e) {
    const verified = await consent.isVerifiedPwd(e.data.memberUid); // boolean only, no disability details
    const u = await accounts.getUser(e.data.memberUid);
    await emp().updateOne({ _id: e.data.applicationId }, { $set: { companyId: e.data.companyId, uid: e.data.memberUid, name: u?.name || 'Unknown', startDate: e.data.startDate, counts: verified, reason: verified ? 'counts' : 'card_not_verified' } }, { upsert: true });
    const s = await recalc(e.data.companyId);
    await bus.publish(bus.envelope('quota.recalculated', 'Quota Module', pick(s)));
  }

  async function buildReport(companyId, m) {
    const s = await recalc(companyId, m);
    const rule = await ruleFor(m);
    const hires = (await emp().find({ companyId }, { sort: { startDate: 1 } }))
      .map((h) => ({ name: h.name, startDate: h.startDate, counts: h.counts, reason: h.reason }));
    const body = {
      schemaVersion: '1.0', companyId, companyName: s.companyName, month: m, generatedAt: now(),
      ruleVersion: s.ruleVersion, legalReference: rule.legalReference || 'Law 10/2018, Article 22',
      headcount: s.headcount, required: s.required, verifiedHires: s.current, gap: s.gap, hires,
    };
    body.sha256 = createHash('sha256').update(canonical(body)).digest('hex');
    const signature = await sign(body);
    await reports().insertOne({ _id: newId(), companyId, month: m, ruleVersion: s.ruleVersion, sha256: body.sha256, kid: reportKey.kid, createdAt: now() });
    return { body, signature };
  }

  // Compact JWS over the same canonical JSON as the checksum (sha256 included), with the payload left out
  // ("header..signature"). The report itself does not change, so old reports still match the schema.
  async function sign(body) {
    const jws = await new CompactSign(new TextEncoder().encode(canonical(body)))
      .setProtectedHeader({ alg: 'EdDSA', kid: reportKey.kid })
      .sign(reportKey.privateKey);
    const [header, , sig] = jws.split('.');
    return `${header}..${sig}`;
  }

  const router = Router();
  router.get('/companies/:companyId/quota', async (req, res) => {
    const s = await recalc(req.params.companyId);
    res.json(pick(s, true));
  });
  router.get('/companies/:companyId/quota/hires', async (req, res) => {
    const hires = await emp().find({ companyId: req.params.companyId }, { sort: { startDate: 1 } });
    res.json(hires.map((h) => ({ name: h.name, startDate: h.startDate, counts: h.counts, reason: h.reason })));
  });
  router.get('/companies/:companyId/quota/report', async (req, res) => {
    const m = String(req.query.month || month());
    if (!/^\d{4}-\d{2}$/.test(m)) throw problems.validation([{ pointer: '/month', message: 'month must look like 2026-12' }]);
    const { body, signature } = await buildReport(req.params.companyId, m);
    res.set('Report-Signature', signature);
    res.set('Content-Disposition', `attachment; filename="daleelna-quota-${m}.json"`).json(body);
  });
  // Public keys that check report signatures (JWKS). Public on purpose: auditors have no account.
  router.get('/.well-known/report-keys', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300').json(reportKey.jwks);
  });
  router.get('/admin/quota-rules', async (_req, res) => {
    const versions = await rules().find({}, { sort: { effectiveFrom: -1, createdAt: -1 } });
    res.json(versions.map(({ _id, ...rule }) => rule));
  });
  router.post('/admin/quota-rules', async (req, res) => {
    check(req.body, { version: { type: 'string' }, percent: { type: 'number' }, minHeadcount: { type: 'number' }, rounding: { enum: ['up', 'down', 'nearest'] }, effectiveFrom: { type: 'string' }, legalReference: { type: 'string', optional: true } });
    if (await rules().findOne({ version: req.body.version })) throw problems.conflict('This rule version already exists');
    const r = { _id: newId(), ...req.body, createdBy: req.user._id, createdAt: now() };
    await rules().insertOne(r);
    const { _id, ...out } = r;
    res.status(201).json(out);
  });

  return { name: 'quota', service: { recalc, buildReport, required }, router, handlers: { onHired, onConfirmed }, indexes: [] };
}

function pick(s, full = false) {
  const base = { companyId: s.companyId, month: s.month, required: s.required, current: s.current, gap: s.gap, pendingHires: s.pendingHires, ruleVersion: s.ruleVersion };
  return full ? { ...base, headcount: s.headcount, percent: s.percent } : base;
}
