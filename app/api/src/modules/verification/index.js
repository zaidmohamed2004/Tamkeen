// Verification Module. Owns: verification_requests.
// Card checks (name matches profile, card still valid), second reviewer when a check fails (FR-09, FR-19).
import { Router } from 'express';
import { check, problems } from '../../shared/problem.js';
import { newId, now } from '../../shared/ids.js';

const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function createVerificationModule({ store, consent, accounts, audit }) {
  const requests = () => store.collection('verification_requests');
  const router = Router();

  router.post('/verification-requests', async (req, res) => {
    check(req.body, { kind: { enum: ['pwd'] }, consentId: { type: 'string' }, nameOnCard: { type: 'string' }, cardNumber: { type: 'string' }, validUntil: { type: 'string' }, fileBase64: { type: 'string', optional: true } });
    if (req.body.fileBase64 && Buffer.byteLength(req.body.fileBase64, 'base64') > 2 * 1024 * 1024) throw problems.tooLarge();
    if (!(await consent.hasConsent(req.user._id, 'pwd_verification'))) throw problems.validation([{ pointer: '/consentId', message: 'Please give consent first' }]);
    const id = newId();
    const checks = [
      { name: 'name_matches_profile', passed: norm(req.body.nameOnCard) === norm(req.user.name) },
      { name: 'card_still_valid', passed: req.body.validUntil >= now().slice(0, 10) },
    ];
    await consent.storeCard(req.user._id, id, req.body);
    const r = { _id: id, uid: req.user._id, memberName: req.user.name, kind: 'pwd', state: 'pending', checks, reviewers: [], createdAt: now() };
    await requests().insertOne(r);
    res.status(201).json(view(r));
  });

  router.get('/verification-requests', async (_req, res) => {
    const list = await requests().find({ state: { $in: ['pending', 'needs_second_review'] } }, { sort: { createdAt: 1 } });
    res.json(list.map(view));
  });

  router.get('/verification-requests/:requestId', async (req, res) => {
    const r = await requests().findOne({ _id: req.params.requestId });
    if (!r) throw problems.notFound('This request');
    const card = await consent.viewCard(r._id, req.user.name);
    await audit.record({ kind: 'CARD_VIEWED', actor: req.user._id, summary: `Card for request ${r._id} viewed` });
    res.json({ ...view(r), card });
  });

  router.post('/verification-requests/:requestId/second-review', async (req, res) => {
    const r = await requests().findOne({ _id: req.params.requestId });
    if (!r) throw problems.notFound('This request');
    if (r.state !== 'pending') throw problems.conflict('A second review was already requested');
    await requests().updateOne({ _id: r._id }, { $set: { state: 'needs_second_review', reviewers: [req.user._id] } });
    await audit.record({ kind: 'SECOND_REVIEW_ASKED', actor: req.user._id, summary: `Second reviewer asked for request ${r._id}` });
    res.status(202).json(view({ ...r, state: 'needs_second_review', reviewers: [req.user._id] }));
  });

  router.put('/verification-requests/:requestId/decision', async (req, res) => {
    check(req.body, { decision: { enum: ['approved', 'rejected'] }, reason: { type: 'string', max: 500, optional: true } });
    const r = await requests().findOne({ _id: req.params.requestId });
    if (!r) throw problems.notFound('This request');
    if (!['pending', 'needs_second_review'].includes(r.state)) throw problems.conflict('This request was already decided');
    const failed = r.checks.some((c) => !c.passed);
    if (req.body.decision === 'approved' && failed) {
      // Approve stays disabled for one verifier alone. Only a different second reviewer can approve.
      if (r.state !== 'needs_second_review') throw problems.conflict('A check failed. Ask a second reviewer before approving');
      if (r.reviewers.includes(req.user._id)) throw problems.conflict('The second reviewer must be a different verifier');
    }
    await consent.recordResult(r.uid, req.body.decision === 'approved', r._id);
    const reviewers = [...r.reviewers, req.user._id];
    await requests().updateOne({ _id: r._id }, { $set: { state: req.body.decision, reviewers, reason: req.body.reason || '', decidedAt: now() } });
    await audit.record({ kind: 'CARD_DECIDED', actor: req.user._id, summary: `Request ${r._id} ${req.body.decision}` });
    res.json(view({ ...r, state: req.body.decision, reviewers }));
  });

  return { name: 'verification', service: {}, router, indexes: [] };
}

function view(r) {
  return { id: r._id, kind: r.kind, memberName: r.memberName, state: r.state, checks: r.checks, reviewers: r.reviewers, createdAt: r.createdAt };
}
