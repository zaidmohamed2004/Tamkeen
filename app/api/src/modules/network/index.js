// Network Module. Owns: posts, connections, mentorships (ADR-008).
// Home feed (posts from my network plus up to 3 matching jobs), posts, invitations and mentors.
import { Router } from 'express';
import { check, problems } from '../../shared/problem.js';
import { newId, now } from '../../shared/ids.js';

export function createNetworkModule({ store, accounts, profiles, matching, findFeeText, feePhrases }) {
  const posts = () => store.collection('posts');
  const connections = () => store.collection('connections');

  async function myNetwork(uid) {
    const rows = await connections().find({ $or: [{ fromUid: uid }, { toUid: uid }] });
    return rows;
  }
  const other = (row, uid) => (row.fromUid === uid ? row.toUid : row.fromUid);

  const router = Router();
  router.get('/feed', async (req, res) => {
    const uid = req.user._id;
    const net = (await myNetwork(uid)).filter((c) => c.state === 'connected').map((c) => other(c, uid));
    const companyIds = [...new Set((await store.collection('posts').find({ authorRole: 'hr' }, { limit: 50 })).map((p) => p.companyId))];
    const items = await posts().find({ $or: [{ authorUid: { $in: [uid, ...net] } }, { companyId: { $in: companyIds } }] }, { sort: { createdAt: -1 }, limit: 20 });
    const top = await matching.topMatches(uid, 3);
    res.json({
      posts: items.map(({ _id, ...p }) => ({ id: _id, ...p })),
      matchingJobs: top.map(({ job, match }) => ({ id: job._id, title: job.title, companyName: job.companyName, city: job.city, remote: job.remote, match })),
      nextCursor: null,
    });
  });

  router.post('/posts', async (req, res) => {
    check(req.body, { text: { type: 'string', max: 3000 } });
    if (req.user.role === 'hr') {
      const found = findFeeText(req.body.text, await feePhrases());
      if (found) throw problems.validation([{ pointer: '/text', message: `Posts can't ask for money ("${found}")` }]);
    }
    const p = await profiles.getProfile(req.user._id);
    const post = { _id: newId(), authorUid: req.user._id, authorName: req.user.name, authorHeadline: p?.headline || req.user.headline || '', authorRole: req.user.role, companyId: req.user.companyId || null, text: req.body.text, createdAt: now() };
    await posts().insertOne(post);
    const { _id, ...rest } = post;
    res.status(201).json({ id: _id, ...rest });
  });

  router.get('/connections', async (req, res) => {
    const uid = req.user._id;
    const rows = (await myNetwork(uid)).filter((c) => c.state !== 'ignored');
    const people = await accounts.listUsers(rows.map((r) => other(r, uid)));
    const byId = Object.fromEntries(people.map((u) => [u._id, u]));
    res.json(rows.map((r) => ({
      id: r._id, otherUid: other(r, uid), otherName: byId[other(r, uid)]?.name, otherHeadline: byId[other(r, uid)]?.headline || '',
      kind: r.kind, state: r.state, direction: r.fromUid === uid ? 'sent' : 'received',
    })));
  });

  router.post('/connections', async (req, res) => {
    check(req.body, { toUid: { type: 'string' }, kind: { enum: ['connection', 'mentorship'] }, message: { type: 'string', max: 300, optional: true } });
    if (req.body.toUid === req.user._id) throw problems.validation([{ pointer: '/toUid', message: 'You cannot invite yourself' }]);
    if (!(await accounts.getUser(req.body.toUid))) throw problems.notFound('This person');
    const exists = await connections().findOne({ fromUid: req.user._id, toUid: req.body.toUid, kind: req.body.kind });
    if (exists) throw problems.conflict('You already sent this invitation');
    const row = { _id: newId(), fromUid: req.user._id, toUid: req.body.toUid, kind: req.body.kind, message: req.body.message || '', state: 'invited', createdAt: now() };
    await connections().insertOne(row);
    res.status(201).json({ id: row._id, otherUid: row.toUid, kind: row.kind, state: row.state, direction: 'sent' });
  });

  router.put('/connections/:connectionId', async (req, res) => {
    check(req.body, { answer: { enum: ['accept', 'ignore'] } });
    const row = await connections().findOne({ _id: req.params.connectionId });
    if (!row) throw problems.notFound('This invitation');
    if (row.toUid !== req.user._id) throw problems.forbiddenRole();
    const state = req.body.answer === 'accept' ? 'connected' : 'ignored';
    await connections().updateOne({ _id: row._id }, { $set: { state } });
    res.json({ id: row._id, otherUid: row.fromUid, kind: row.kind, state, direction: 'received' });
  });

  return { name: 'network', service: {}, router, indexes: [['posts', { authorUid: 1, createdAt: -1 }]] };
}
