// Jobs Module. Owns: jobs, job_reports, fee_phrases.
// Postings with the support offered, search through the Search Cache, scam checks and reports.
import { Router } from 'express';
import { check, problems } from '../../shared/problem.js';
import { newId, now } from '../../shared/ids.js';
import { findFeeText } from './scamCheck.js';
import { normalizeText } from './normalize.js';

const PAGE = 20;
const HIDE_AFTER_REPORTS = 3;
const ACCOMMODATIONS = ['screen_reader_software', 'step_free_access', 'accessible_toilet', 'written_instructions', 'sign_language_interpreter', 'captioned_meetings', 'flexible_hours', 'remote_work', 'quiet_space', 'job_coach_support'];

export function createJobsModule({ store, cache, companies, bus, audit }) {
  const jobs = () => store.collection('jobs');
  const reports = () => store.collection('job_reports');
  const phrases = () => store.collection('fee_phrases');

  async function search({ q, city, remote, accommodations = [], page = 1, companyId }) {
    const key = JSON.stringify({ q, city, remote, accommodations: [...accommodations].sort(), page, companyId });
    const hit = cache.get(key);
    if (hit) return hit;
    const filter = { status: 'open' };
    if (city) filter.city = city;
    if (companyId) filter.companyId = companyId;
    if (remote !== undefined) filter.remote = remote;
    if (accommodations.length) filter.accommodations = { $all: accommodations };
    let items;
    let total;
    if (q) {
      const tokens = normalizeText(q).split(' ').filter(Boolean);
      const all = await jobs().find(filter, { sort: { postedAt: -1 } });
      const matched = all.filter((j) => {
        const hay = normalizeText(`${j.title || ''} ${(j.requiredSkills || []).join(' ')}`);
        return tokens.every((tok) => hay.includes(tok));
      });
      total = matched.length;
      items = matched.slice((page - 1) * PAGE, page * PAGE);
    } else {
      [items, total] = await Promise.all([
        jobs().find(filter, { sort: { postedAt: -1 }, skip: (page - 1) * PAGE, limit: PAGE }),
        jobs().countDocuments(filter),
      ]);
    }
    const result = { items: items.map(view), page, pageSize: PAGE, total };
    cache.set(key, result);
    return result;
  }

  const service = {
    getJob: (id) => jobs().findOne({ _id: id }),
    findOpen: (limit = 200) => jobs().find({ status: 'open' }, { sort: { postedAt: -1 }, limit }),
    search,
  };

  const router = Router();
  router.get('/jobs', async (req, res) => {
    const q = req.query;
    const page = Math.max(1, Number(q.page) || 1);
    const accommodations = q.accommodations ? String(q.accommodations).split(',').filter((a) => ACCOMMODATIONS.includes(a)) : [];
    const result = await search({ q: q.q ? String(q.q).slice(0, 100) : undefined, city: q.city, remote: q.remote === undefined ? undefined : q.remote === 'true', accommodations, page, companyId: q.companyId ? String(q.companyId) : undefined });
    if (req.user?.role === 'member' && req.match) {
      const items = await Promise.all(result.items.map(async (j) => ({ ...j, match: await req.match(req.user._id, j) })));
      return res.json({ ...result, items });
    }
    res.json(result);
  });

  router.get('/jobs/:jobId', async (req, res) => {
    const job = await service.getJob(req.params.jobId);
    if (!job || job.status === 'hidden') throw problems.notFound('This job');
    const out = view(job);
    if (req.user?.role === 'member' && req.match) out.match = await req.match(req.user._id, job);
    res.json(out);
  });

  router.post('/jobs', async (req, res) => {
    check(req.body, {
      title: { type: 'string', max: 120 }, description: { type: 'string', max: 5000 }, city: { type: 'string' },
      remote: { type: 'boolean' }, accommodations: { type: 'array', enum: ACCOMMODATIONS },
      interviewFormats: { type: 'array', enum: ['written', 'video_captioned', 'in_person', 'with_interpreter'] },
      requiredSkills: { type: 'array', optional: true },
    });
    const c = req.body.confirmations || {};
    if (c.realJob !== true || c.neverAskForMoney !== true) throw problems.confirmationMissing();
    const list = (await phrases().find({})).map((p) => p.phrase);
    const found = findFeeText(`${req.body.title}\n${req.body.description}`, list);
    const company = await companies.getCompany(req.user.companyId);
    if (found) {
      await audit.record({ kind: 'JOB_FEE_TEXT_BLOCKED', companyId: req.user.companyId, actor: req.user._id, summary: `Job "${req.body.title}" blocked: "${found}"` });
      throw problems.feeText(found);
    }
    if (!company?.verified) throw problems.forbiddenRole();
    const job = {
      _id: newId(), companyId: company._id, companyName: company.name,
      title: req.body.title, description: req.body.description, city: req.body.city, remote: req.body.remote,
      accommodations: req.body.accommodations, interviewFormats: req.body.interviewFormats,
      requiredSkills: req.body.requiredSkills || [], confirmations: { realJob: true, neverAskForMoney: true },
      // First job of a newly verified company waits for a verifier.
      status: company.firstJobPosted ? 'open' : 'in_review',
      postedAt: now(), reportCount: 0, reporters: [],
    };
    await jobs().insertOne(job);
    if (!company.firstJobPosted) await companies.markFirstJobPosted(company._id);
    cache.clear();
    res.status(201).json(view(job));
  });

  router.post('/jobs/:jobId/reports', async (req, res) => {
    check(req.body, { reason: { enum: ['asks_for_money', 'fake_company', 'unsafe_or_misleading', 'other'] }, details: { type: 'string', max: 500, optional: true } });
    const job = await service.getJob(req.params.jobId);
    if (!job) throw problems.notFound('This job');
    if (job.reporters.includes(req.user._id)) throw problems.conflict('You already reported this job');
    await reports().insertOne({ _id: newId(), jobId: job._id, reporterUid: req.user._id, reason: req.body.reason, details: req.body.details || '', createdAt: now() });
    const count = job.reportCount + 1;
    const hidden = count >= HIDE_AFTER_REPORTS;
    await jobs().updateOne({ _id: job._id }, { $set: { reportCount: count, ...(hidden ? { status: 'hidden' } : {}) }, $push: { reporters: req.user._id } });
    if (hidden) cache.clear();
    await bus.publish(bus.envelope('job.reported', 'Jobs Module', { jobId: job._id, companyId: job.companyId, reason: req.body.reason, reportCount: count, hidden }));
    res.status(202).json({ received: true, message: 'Thank you. A person from our team will look at this job.' });
  });

  router.get('/admin/fee-phrases', async (_req, res) => {
    const list = await phrases().find({});
    res.json(list.map((p) => ({ id: p._id, phrase: p.phrase })));
  });

  router.post('/admin/fee-phrases', async (req, res) => {
    check(req.body, { phrase: { type: 'string', max: 120 } });
    const normalized = normalizeText(req.body.phrase);
    if (!normalized) throw problems.validation([{ pointer: '/phrase', message: 'phrase is required' }]);
    const existing = (await phrases().find({})).find((p) => normalizeText(p.phrase) === normalized);
    if (existing) throw problems.conflict('This fee phrase already exists');
    const doc = { _id: newId(), phrase: normalized, createdBy: req.user._id, createdAt: now() };
    await phrases().insertOne(doc);
    await audit.record({ kind: 'FEE_PHRASE_ADDED', actor: req.user._id, summary: `Fee phrase "${normalized}" added by ${req.user.name || req.user._id}` });
    res.status(201).json({ id: doc._id, phrase: doc.phrase });
  });

  router.delete('/admin/fee-phrases/:id', async (req, res) => {
    const existing = await phrases().findOne({ _id: req.params.id });
    if (!existing) throw problems.notFound('This fee phrase');
    await phrases().deleteOne({ _id: existing._id });
    await audit.record({ kind: 'FEE_PHRASE_DELETED', actor: req.user._id, summary: `Fee phrase "${existing.phrase}" deleted by ${req.user.name || req.user._id}` });
    res.status(204).end();
  });

  return {
    name: 'jobs', service, router,
    indexes: [['jobs', { status: 1, city: 1, remote: 1, accommodations: 1, postedAt: -1 }]],
  };
}

function view(j) {
  const { reporters, reportCount, confirmations, ...rest } = j;
  return { id: j._id, ...rest, _id: undefined, neverAskForMoney: true };
}
export { findFeeText, DEFAULT_FEE_PHRASES } from './scamCheck.js';
