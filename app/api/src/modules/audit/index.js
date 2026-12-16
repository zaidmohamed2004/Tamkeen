// Audit Module. Owns: audit_log, account_locks. Append-only trail of every event and denial,
// and the per-company security log that Company HR can read (FR-08).
// It also reacts to attacks (QAS-4 "lock the account and inform actors"): after 5 blocked cross-company
// attempts by one user within 10 minutes, that user is locked for 15 minutes and gets an email.
// The count and the lock are in the database, so they hold after a restart and across API copies.
import { Router } from 'express';
import { newId } from '../../shared/ids.js';

export const LOCK_AFTER = 5;
export const WINDOW_MS = 10 * 60_000;
export const LOCK_MS = 15 * 60_000;

export function createAuditModule({ store, bus, clock = Date.now }) {
  const log = () => store.collection('audit_log');
  const locks = () => store.collection('account_locks');
  const iso = (ms) => new Date(ms).toISOString();

  const service = {
    async record({ kind, companyId = null, actor = 'unknown', summary = '', at = iso(clock()) }) {
      await log().insertOne({ _id: newId(), at, kind, companyId, actor, summary });
    },
    async onEvent(e) {
      await log().insertOne({ _id: e.id, at: e.occurredAt, kind: `EVENT:${e.type}`, companyId: e.data.companyId || null, actor: e.producer, summary: e.type });
    },

    // Called after each CROSS_TENANT_BLOCKED entry. Locks the user on the 5th one in 10 minutes.
    async lockIfRepeated(user) {
      const t = clock();
      const attempts = await log().countDocuments({ kind: 'CROSS_TENANT_BLOCKED', actor: user._id, at: { $gte: iso(t - WINDOW_MS) } });
      if (attempts < LOCK_AFTER) return null;
      const lockedUntil = iso(t + LOCK_MS);
      const event = bus.envelope('account.locked', 'Audit Module', { uid: user._id, companyId: user.companyId || null, lockedUntil, attempts });
      try {
        // One lock row per user (_id = uid). The filter only matches a lock that already ended, so if
        // another API copy locked this user a moment ago, the upsert hits a duplicate _id and we stop.
        await store.withTransaction(async (tx) => {
          await tx.collection('account_locks').updateOne({ _id: user._id, until: { $lte: iso(t) } }, { $set: { until: lockedUntil, lockedAt: iso(t), attempts } }, { upsert: true });
          // Logged in the user's OWN company, so their HR team sees it. Nothing about the other company.
          await tx.collection('audit_log').insertOne({ _id: newId(), at: iso(t), kind: 'ACCOUNT_LOCKED', companyId: user.companyId || null, actor: user._id, summary: `${user.name} was locked until ${lockedUntil} after ${attempts} blocked attempts to open another company's data in 10 minutes` });
          await tx.collection('outbox').insertOne({ _id: event.id, event, status: 'pending', attempts: 0, createdAt: iso(t) });
        });
      } catch (e) {
        if (e.code === 11000) return null; // already locked
        throw e;
      }
      await bus.publish(event); // after commit, like the Applications Module; wakes the email dispatcher
      return lockedUntil;
    },

    // Used by the Access Policy on every signed-in request.
    async isLocked(uid) {
      const lock = await locks().findOne({ _id: uid });
      if (!lock) return null;
      const left = Date.parse(lock.until) - clock();
      return left > 0 ? { until: lock.until, retryAfter: Math.ceil(left / 1000) } : null;
    },
  };

  const router = Router();
  router.get('/companies/:companyId/security-log', async (req, res) => {
    const kinds = ['CROSS_TENANT_BLOCKED', 'ACCOUNT_LOCKED', 'NEW_DEVICE_SIGN_IN', 'FAILED_SIGN_IN', 'ROLE_CHANGED', 'REPORT_DOWNLOADED', 'JOB_FEE_TEXT_BLOCKED'];
    const rows = await log().find({ companyId: req.params.companyId, kind: { $in: kinds } }, { sort: { at: -1 }, limit: 100 });
    res.json(rows.map(({ at, kind, actor, summary }) => ({ at, kind, actor, summary })));
  });
  return { name: 'audit', service, router, indexes: [['audit_log', { companyId: 1, at: -1 }], ['audit_log', { actor: 1, kind: 1, at: -1 }]] };
}
