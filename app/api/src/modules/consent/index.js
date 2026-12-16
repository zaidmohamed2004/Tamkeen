// Consent Module. Owns: consents, sensitive_records, card_files (all in the Sensitive Store).
// The ONLY code that receives the vault connection (ADR-003). Other modules get booleans.
import { Router } from 'express';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { check, Problem, problems } from '../../shared/problem.js';
import { newId, now } from '../../shared/ids.js';

export function createConsentModule({ vault, key, keys = {}, activeKeyId, bus }) {
  const legacyKey = key ? Buffer.from(key, 'hex') : null;
  const keyring = new Map(Object.entries(keys).map(([id, value]) => [id, Buffer.from(value, 'base64')]));
  for (const [id, value] of keyring) {
    if (value.length !== 32) throw new Error(`VAULT_KEYS entry ${id} must decode to 32 bytes`);
  }
  if (keyring.size && !activeKeyId) throw new Error('VAULT_ACTIVE_KEY_ID must be set when VAULT_KEYS is used');
  if (activeKeyId && !keyring.has(activeKeyId)) throw new Error('VAULT_ACTIVE_KEY_ID must name a key in VAULT_KEYS');
  if (!keyring.size && !legacyKey) throw new Error('VAULT_KEY or VAULT_KEYS must be configured');
  const consents = () => vault.collection('consents');
  const records = () => vault.collection('sensitive_records');
  const cards = () => vault.collection('card_files');

  function activeKey() {
    return keyring.size
      ? { keyId: activeKeyId, key: keyring.get(activeKeyId) }
      : { keyId: 'legacy', key: legacyKey };
  }
  function keyFor(keyId) {
    const selected = keyId && keyId !== 'legacy' ? keyring.get(keyId) : legacyKey;
    if (selected) return selected;
    throw new Problem(500, 'vault-key-unavailable', 'Sensitive data cannot be read because its encryption key is unavailable');
  }
  function encrypt(obj, selected = activeKey()) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', selected.key, iv);
    const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
    return { keyId: selected.keyId, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  }
  function decrypt(box, keyId = box.keyId) {
    const d = createDecipheriv('aes-256-gcm', keyFor(keyId), Buffer.from(box.iv, 'base64'));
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
      const box = encrypt({ nameOnCard, cardNumber, validUntil, fileBase64 });
      await cards().insertOne({ _id: requestId, uid, box, keyId: box.keyId, createdAt: now() });
    },
    // View-only copy for the verifier: masked number and a watermark, never the raw file id.
    async viewCard(requestId, viewerName) {
      const c = await cards().findOne({ _id: requestId });
      if (!c) return null;
      const v = decrypt(c.box, c.keyId || c.box.keyId);
      return { nameOnCard: v.nameOnCard, cardNumberMasked: v.cardNumber.replace(/.(?=.{4})/g, '•'), validUntil: v.validUntil, hasImage: Boolean(v.fileBase64), watermark: `Viewed by ${viewerName} on ${now().slice(0, 10)}. Do not copy.` };
    },
    async recordResult(uid, verified, requestId) {
      const box = encrypt({ verified, decidedAt: now() });
      await records().updateOne({ _id: uid }, { $set: { verifiedPwd: verified, statusBox: box, keyId: box.keyId, withdrawnAt: null } }, { upsert: true });
      await cards().deleteOne({ _id: requestId }); // scan deleted after the decision
    },
    async rotateKeys() {
      const target = activeKey();
      let changed = 0;
      for (const collectionName of ['sensitive_records', 'card_files']) {
        const collection = vault.collection(collectionName);
        let skip = 0;
        for (;;) {
          const batch = await collection.find({}, { sort: { _id: 1 }, skip, limit: 100 });
          if (!batch.length) break;
          for (const record of batch) {
            const field = collectionName === 'sensitive_records' ? 'statusBox' : 'box';
            const box = record[field];
            if (!box || (record.keyId || box.keyId) === target.keyId) continue;
            const plain = decrypt(box, record.keyId || box.keyId);
            const rotated = encrypt(plain, target);
            await collection.updateOne({ _id: record._id }, { $set: { [field]: rotated, keyId: target.keyId } });
            changed++;
          }
          skip += batch.length;
        }
      }
      return { changed };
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
