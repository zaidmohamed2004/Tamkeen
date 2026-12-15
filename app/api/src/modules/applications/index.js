// Applications Module. Owns: applications (and writes its events to the outbox in the same transaction).
// Apply (safe to retry), status changes, two-party hire confirmation (ADR-009).
import { Router } from 'express';
import { check, problems } from '../../shared/problem.js';
import { newId, now } from '../../shared/ids.js';

const FORWARD = ['sent', 'viewed', 'interview', 'offer', 'hired'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createApplicationsModule({ store, jobs, profiles, consent, bus, faultDelayMs = 0 }) {
  const apps = () => store.collection('applications');

  // One transaction for the change and its outbox rows; publish only after commit.
  async function commit(work, events) {
    await store.withTransaction(async (tx) => {
      await work(tx);
      for (const e of events) await tx.collection('outbox').insertOne({ _id: e.id, event: e, status: 'pending', attempts: 0, createdAt: now() });
    });
    if (faultDelayMs) await sleep(faultDelayMs); // fault-injection hook: crash window after commit, before reply
    for (const e of events) await bus.publish(e);
  }

  const router = Router();

  router.post('/applications', async (req, res) => {
    check(req.body, { jobId: { type: 'string' }, sharedNeeds: { type: 'array' }, shareVerified: { type: 'boolean', optional: true }, coverNote: { type: 'string', max: 2000, optional: true } });
    const job = await jobs.getJob(req.body.jobId);
    if (!job || job.status !== 'open') throw problems.notFound('This job');
    const key = req.get('idempotency-key') || newId();
    const existing = await apps().findOne({ uid: req.user._id, idempotencyKey: key });
    if (existing) return res.status(201).json(memberView(existing)); // a retry after a crash finds its own application
    const a = {
      _id: newId(), idempotencyKey: key, jobId: job._id, jobTitle: job.title, companyId: job.companyId, companyName: job.companyName,
      uid: req.user._id, memberName: req.user.name,
      sharedNeeds: await profiles.getSharedNeeds(req.user._id, req.body.sharedNeeds),
      shareVerified: req.body.shareVerified === true, coverNote: req.body.coverNote || '',
      status: 'sent', hireState: null, createdAt: now(),
    };
    const ev = bus.envelope('application.submitted', 'Applications Module', { applicationId: a._id, jobId: a.jobId, companyId: a.companyId, memberUid: a.uid });
    try {
      await commit((tx) => tx.collection('applications').insertOne(a), [ev]);
    } catch (e) {
      if (e.code === 11000) return res.status(201).json(memberView(await apps().findOne({ uid: req.user._id, idempotencyKey: key })));
      throw e;
    }
    res.status(201).json(memberView(a));
  });

  router.get('/applications', async (req, res) => {
    const list = await apps().find({ uid: req.user._id }, { sort: { createdAt: -1 } });
    res.json(list.map(memberView));
  });

  router.get('/jobs/:jobId/applications', async (req, res) => {
    const job = await jobs.getJob(req.params.jobId);
    if (!job) throw problems.notFound('This job');
    await req.assertCompany(job.companyId);
    const list = await apps().find({ jobId: job._id }, { sort: { createdAt: -1 } });
    res.json(await Promise.all(list.map((a) => companyView(a, profiles, consent))));
  });

  router.patch('/applications/:applicationId/status', async (req, res) => {
    check(req.body, { status: { enum: ['viewed', 'interview', 'offer', 'hired', 'declined'] }, startDate: { type: 'string', optional: true }, note: { type: 'string', max: 500, optional: true } });
    const a = await apps().findOne({ _id: req.params.applicationId });
    if (!a) throw problems.notFound('This application');
    await req.assertCompany(a.companyId); // logs CROSS_TENANT_BLOCKED on mismatch
    const to = req.body.status;
    const ok = a.status !== 'hired' && a.status !== 'declined' && (to === 'declined' || FORWARD.indexOf(to) > FORWARD.indexOf(a.status));
    if (!ok) throw problems.conflict(`Cannot move from ${a.status} to ${to}`);
    const set = { status: to };
    const events = [bus.envelope('application.status_changed', 'Applications Module', { applicationId: a._id, memberUid: a.uid, from: a.status, to })];
    if (to === 'hired') {
      set.hireState = 'RECORDED_NOT_COUNTED';
      set.startDate = req.body.startDate || now().slice(0, 10);
      events.push(bus.envelope('employee.hired', 'Applications Module', { applicationId: a._id, companyId: a.companyId, memberUid: a.uid, startDate: set.startDate, hireState: 'RECORDED_NOT_COUNTED', recordedBy: req.user._id }, 2));
    }
    await commit((tx) => tx.collection('applications').updateOne({ _id: a._id }, { $set: set }), events);
    const updated = { ...a, ...set };
    res.json({ ...(await companyView(updated, profiles, consent)), message: to === 'hired' ? 'Recorded, not counted yet. It counts after the employee confirms.' : undefined });
  });

  router.post('/applications/:applicationId/confirm-start', async (req, res) => {
    check(req.body, { startedOn: { type: 'string' }, countConsent: { type: 'boolean' } });
    if (req.body.countConsent !== true) throw problems.validation([{ pointer: '/countConsent', message: 'Please agree that this job is counted' }]);
    const a = await apps().findOne({ _id: req.params.applicationId });
    if (!a) throw problems.notFound('This application');
    if (a.uid !== req.user._id) throw problems.forbiddenRole(); // only the member who applied
    if (a.hireState === 'CONFIRMED') return res.json(memberView(a));
    if (a.status !== 'hired') throw problems.conflict('There is no hire to confirm yet');
    await consent.giveConsent(a.uid, 'quota_counting');
    const set = { hireState: 'CONFIRMED', startDate: req.body.startedOn, confirmedAt: now() };
    const ev = bus.envelope('hire.confirmed', 'Applications Module', { applicationId: a._id, companyId: a.companyId, memberUid: a.uid, startDate: set.startDate, confirmedAt: set.confirmedAt });
    await commit((tx) => tx.collection('applications').updateOne({ _id: a._id }, { $set: set }), [ev]);
    res.json(memberView({ ...a, ...set }));
  });

  return { name: 'applications', service: {}, router, indexes: [['applications', { uid: 1, idempotencyKey: 1 }, { unique: true }]] };
}

function memberView(a) {
  return { id: a._id, jobId: a.jobId, jobTitle: a.jobTitle, companyName: a.companyName, status: a.status, hireState: a.hireState, startDate: a.startDate, sharedNeeds: a.sharedNeeds, shareVerified: a.shareVerified, createdAt: a.createdAt };
}

// Company projection: only what the member chose to share. Never disability status (QAS-3).
async function companyView(a, profiles, consent) {
  const p = await profiles.getProfile(a.uid);
  const v = { id: a._id, jobId: a.jobId, candidateName: a.memberName, headline: p?.headline || '', skills: p?.skills || [], sharedNeeds: a.sharedNeeds, status: a.status };
  if (a.hireState) v.hireState = a.hireState;
  if (a.shareVerified) v.verifiedBadge = await consent.isVerifiedPwd(a.uid);
  return v;
}
