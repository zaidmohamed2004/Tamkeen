// Audit Module. Owns: audit_log. Append-only trail of every event and denial,
// and the per-company security log that Company HR can read (FR-20).
import { Router } from 'express';
import { newId, now } from '../../shared/ids.js';

export function createAuditModule({ store }) {
  const log = () => store.collection('audit_log');
  const service = {
    async record({ kind, companyId = null, actor = 'unknown', summary = '', at = now() }) {
      await log().insertOne({ _id: newId(), at, kind, companyId, actor, summary });
    },
    async onEvent(e) {
      await log().insertOne({ _id: e.id, at: e.occurredAt, kind: `EVENT:${e.type}`, companyId: e.data.companyId || null, actor: e.producer, summary: e.type });
    },
  };
  const router = Router();
  router.get('/companies/:companyId/security-log', async (req, res) => {
    const kinds = ['CROSS_TENANT_BLOCKED', 'NEW_DEVICE_SIGN_IN', 'FAILED_SIGN_IN', 'ROLE_CHANGED', 'REPORT_DOWNLOADED', 'JOB_FEE_TEXT_BLOCKED'];
    const rows = await log().find({ companyId: req.params.companyId, kind: { $in: kinds } }, { sort: { at: -1 }, limit: 100 });
    res.json(rows.map(({ at, kind, actor, summary }) => ({ at, kind, actor, summary })));
  });
  return { name: 'audit', service, router, indexes: [['audit_log', { companyId: 1, at: -1 }]] };
}
