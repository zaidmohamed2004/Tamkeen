// Idempotency Filter (fourth filter, POST only). The first request with a key is run and its
// response stored; a repeat with the same key gets the stored response back (ADR-005, QAS-5).
import { createHash } from 'node:crypto';
import { problems } from '../shared/problem.js';

const hash = (body) => createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');

export function createIdempotencyFilter({ store }) {
  const keys = () => store.collection('idempotency_keys');
  return async function idempotencyFilter(req, res, next) {
    const key = req.get('idempotency-key');
    if (req.method !== 'POST' || !key) return next();
    const id = `${req.user?.uid || 'anon'}:${key}`;
    const bodyHash = hash(req.body);
    try {
      await keys().insertOne({ _id: id, bodyHash, state: 'running', path: req.path, createdAt: new Date() });
    } catch (e) {
      if (e.code !== 11000) return next(e);
      const prev = await keys().findOne({ _id: id });
      if (prev.bodyHash !== bodyHash) return next(problems.idempotency('This key was already used for a different request'));
      if (prev.state === 'running') {
        // A request that crashed mid-way leaves a running key. After 15 s we let the retry run again.
        if (Date.now() - new Date(prev.createdAt).getTime() < 15_000) return next(problems.idempotency());
        await keys().updateOne({ _id: id }, { $set: { createdAt: new Date() } });
        return run();
      }
      res.set('Idempotent-Replayed', 'true');
      return res.status(prev.status).json(prev.body);
    }
    return run();

    function run() {
      const json = res.json.bind(res);
      res.json = (body) => {
        const done = res.statusCode < 500
          ? keys().updateOne({ _id: id }, { $set: { state: 'done', status: res.statusCode, body } })
          : keys().deleteOne({ _id: id });
        done.catch(() => {}).finally(() => json(body));
        return res;
      };
      next();
    }
  };
}
