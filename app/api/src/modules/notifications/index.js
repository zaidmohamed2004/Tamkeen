// Notifications Module. Owns: outbox. Sends pending outbox rows through the mail adapter,
// with conditional claiming, leases, retries and backoff (ADR-004). Survives restarts and multiple API copies.
import { cairoTime } from '../../shared/ids.js';

const LEASE_MS = 60_000;

function errorStatus(err) {
  if (Number.isInteger(err?.status)) return err.status;
  if (Number.isInteger(err?.statusCode)) return err.statusCode;
  const match = /(?:replied|status)\s+([45]\d{2})\b/i.exec(err?.message || '');
  return match ? Number(match[1]) : null;
}

function isPermanentError(status) {
  return status !== null && status >= 400 && status < 500 && status !== 429;
}

export function createNotificationsModule({ store, accounts, mailer, audit, log = () => {}, clock = Date.now }) {
  const outbox = () => store.collection('outbox');
  const MAX = 8;
  let running = false;

  function emailFor(e, user) {
    switch (e.type) {
      case 'application.submitted': return { subject: 'Your application was sent', text: `Hi ${user.name}, your application was sent. We will email you when it changes.` };
      case 'application.status_changed': return { subject: `Your application is now: ${e.data.to}`, text: `Hi ${user.name}, the company moved your application to "${e.data.to}".` };
      case 'employee.hired': return { subject: 'Please confirm you started work', text: `Congratulations ${user.name}! Open My applications and confirm the day you started, so your job is counted.` };
      // Says what happened and when it ends, but nothing about the other company.
      case 'account.locked': return { subject: 'Your Daleelna account is locked for 15 minutes', text: `Hi ${user.name}, your account tried to open another company's data ${e.data.attempts} times in 10 minutes, so we locked it for 15 minutes to keep everyone's data safe. It unlocks by itself at ${cairoTime(e.data.lockedUntil)} Cairo time. If this was not you, please tell your company's Daleelna admin.` };
      default: return null;
    }
  }

  async function dispatch() {
    if (running) return;
    running = true;
    try {
      const current = clock();
      const expired = await outbox().find({ status: 'sending', leaseUntil: { $lte: current } }, { limit: 50 });
      for (const row of expired) {
        await outbox().updateOne(
          { _id: row._id, status: 'sending', leaseUntil: { $lte: current } },
          { $set: { status: 'pending' }, $unset: { leaseUntil: '' } },
        );
      }
      const rows = await outbox().find({ status: 'pending', nextTryAt: { $lte: current } }, { limit: 50 });
      const fresh = await outbox().find({ status: 'pending', nextTryAt: { $exists: false } }, { limit: 50 });
      for (const row of [...fresh, ...rows]) {
        const claim = await outbox().updateOne(
          { _id: row._id, status: 'pending' },
          { $set: { status: 'sending', leaseUntil: clock() + LEASE_MS } },
        );
        if (claim.modifiedCount !== 1) continue;
        const e = row.event;
        const uid = e.data.memberUid || e.data.uid; // members for application events, any user for account.locked
        const user = uid ? await accounts.getUser(uid) : null;
        const mail = user && emailFor(e, user);
        if (!mail) {
          await outbox().updateOne({ _id: row._id }, { $set: { status: 'skipped' }, $unset: { leaseUntil: '' } });
          continue;
        }
        try {
          await mailer.send({ to: user.email, ...mail });
          await outbox().updateOne({ _id: row._id }, { $set: { status: 'sent', sentAt: new Date(clock()).toISOString() }, $unset: { leaseUntil: '' } });
        } catch (err) {
          const attempts = (row.attempts || 0) + 1;
          const failed = isPermanentError(errorStatus(err)) || attempts >= MAX;
          const set = { attempts, status: failed ? 'failed' : 'pending', lastError: err.message };
          if (!failed) set.nextTryAt = clock() + 2 ** attempts * 1000;
          await outbox().updateOne({ _id: row._id }, { $set: set, $unset: { leaseUntil: '' } });
          if (failed) {
            log('error', `outbox ${row._id} failed (${e.type}): ${err.message}`);
            if (audit?.record) {
              await audit.record({
                kind: 'EMAIL_FAILED',
                companyId: e.data?.companyId || null,
                actor: 'notifications',
                summary: `Outbox ${row._id} (${e.type}) failed: ${err.message}`,
              });
            }
          }
        }
      }
    } finally { running = false; }
  }

  return {
    name: 'notifications',
    service: { dispatch },
    router: null,
    indexes: [['outbox', { status: 1, nextTryAt: 1 }], ['outbox', { status: 1, leaseUntil: 1 }]],
  };
}
