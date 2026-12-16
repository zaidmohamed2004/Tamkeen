// Notifications Module. Owns: outbox. Sends pending outbox rows through the mail adapter,
// with retries and backoff (ADR-004). Survives restarts because the outbox is in the database.
import { cairoTime } from '../../shared/ids.js';

export function createNotificationsModule({ store, accounts, mailer, log = () => {} }) {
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
      const rows = await outbox().find({ status: 'pending', nextTryAt: { $lte: Date.now() } }, { limit: 50 });
      const fresh = await outbox().find({ status: 'pending', nextTryAt: { $exists: false } }, { limit: 50 });
      for (const row of [...fresh, ...rows]) {
        const e = row.event;
        const uid = e.data.memberUid || e.data.uid; // members for application events, any user for account.locked
        const user = uid ? await accounts.getUser(uid) : null;
        const mail = user && emailFor(e, user);
        if (!mail) { await outbox().updateOne({ _id: row._id }, { $set: { status: 'skipped' } }); continue; }
        try {
          await mailer.send({ to: user.email, ...mail });
          await outbox().updateOne({ _id: row._id }, { $set: { status: 'sent', sentAt: new Date().toISOString() } });
        } catch (err) {
          const attempts = row.attempts + 1;
          await outbox().updateOne({ _id: row._id }, { $set: { attempts, status: attempts >= MAX ? 'failed' : 'pending', nextTryAt: Date.now() + 2 ** attempts * 1000, lastError: err.message } });
        }
      }
    } finally { running = false; }
  }

  return { name: 'notifications', service: { dispatch }, router: null, indexes: [] };
}
