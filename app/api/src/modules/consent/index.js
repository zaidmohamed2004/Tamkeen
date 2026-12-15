// Consent Module. Owns: consents, sensitive_records, card_files (all in the Sensitive Store).
// The ONLY code that receives the vault connection (ADR-003). Other modules get booleans.
import { Router } from 'express';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { check, problems } from '../../shared/problem.js';
import { newId, now } from '../../shared/ids.js';

export function createConsentModule({ vault, key, bus }) {
  const k = Buffer.from(key, 'hex');
  const consents = () => vault.collection('consents');
  const records = () => vault.collection('sensitive_records');
  const cards = () => vault.collection('card_files');

  function encrypt(obj) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', k, iv);
    const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
    return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  }
  function decrypt(box) {
    const d = createDecipheriv('aes-256-gcm', k, Buffer.from(box.iv, 'base64'));
    d.setAuthTag(Buffer.from(box.tag, 'base64')); // a changed record fails here (tampering detected)
    return JSON.parse(Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8'));
  }

  const service = {
    async isVerifiedPwd(uid) {
      const r = await records().findOne({ _id: uid });
      return Boolean(r?.verifiedPwd && !r.withdrawnAt);
    },
    async hasConsent(uid, purpose) {
      return Boolean(await consents().findOne({ uid, purpose, withdrawnAt: null }));
    },
    async giveConsent(uid, purpose) {
      const existing = await consents().findOne({ uid, purpose, withdrawnAt: null });
      if (existing) return existing;
      const c = { _id: newId(), uid, purpose, givenAt: now(), withdrawnAt: null };
      await consents().insertOne(c);
      return c;
    },
    async storeCard(uid, requestId, { nameOnCard, cardNumber, validUntil, fileBase64 }) {
      await cards().insertOne({ _id: requestId, uid, box: encrypt({ nameOnCard, cardNumber, validUntil, fileBase64 }), createdAt: now() });
    },
    // View-only copy for the verifier: masked number and a watermark, never the raw file id.
    async viewCard(requestId, viewerName) {
      const c = await cards().findOne({ _id: requestId });
      if (!c) return null;
      const v = decrypt(c.box);
      return { nameOnCard: v.nameOnCard, cardNumberMasked: v.cardNumber.replace(/.(?=.{4})/g, '•'), validUntil: v.validUntil, hasImage: Boolean(v.fileBase64), watermark: `Viewed by ${viewerName} on ${now().slice(0, 10)}. Do not copy.` };
    },
    async recordResult(uid, verified, requestId) {
      await records().updateOne({ _id: uid }, { $set: { verifiedPwd: verified, statusBox: encrypt({ verified, decidedAt: now() }), withdrawnAt: null } }, { upsert: true });
      await cards().deleteOne({ _id: requestId }); // scan deleted after the decision
    },
    leftoverCards: () => cards().countDocuments({}),
  };

  const router = Router();
  router.post('/consents', async (req, res) => {
    check(req.body, { purpose: { enum: ['pwd_verification', 'quota_counting'] }, accepted: { type: 'boolean' } });
    if (req.body.accepted !== true) throw problems.validation([{ pointer: '/accepted', message: 'Consent must be accepted' }]);
    const c = await service.giveConsent(req.user._id, req.body.purpose);
    res.status(201).json({ id: c._id, purpose: c.purpose, givenAt: c.givenAt, withdrawnAt: null });
  });
  router.delete('/consents/:consentId', async (req, res) => {
    const c = await consents().findOne({ _id: req.params.consentId, uid: req.user._id });
    if (!c) throw problems.notFound('This consent');
    const purgeBefore = new Date(Date.now() + 24 * 3600e3).toISOString();
    await consents().updateOne({ _id: c._id }, { $set: { withdrawnAt: now() } });
    await records().updateOne({ _id: req.user._id }, { $set: { withdrawnAt: now(), purgeAfter: purgeBefore } });
    await bus.publish(bus.envelope('consent.withdrawn', 'Consent Module', { consentId: c._id, memberUid: req.user._id, purpose: c.purpose, purgeBefore }));
    res.status(204).end();
  });
  return { name: 'consent', service, router, indexes: [] };
}
