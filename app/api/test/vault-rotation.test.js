import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../src/adapters/store/memoryStore.js';
import { createConsentModule } from '../src/modules/consent/index.js';

const key = (byte) => Buffer.alloc(32, byte).toString('base64');
const legacyHex = 'ab'.repeat(32);

test('vault records rotate from k1 to k2, old records remain readable, and a second run changes nothing', async () => {
  const vault = createMemoryStore('rotation-test-vault');
  const legacy = createConsentModule({ vault, key: legacyHex }).service;
  const legacyRecord = await vault.collection('sensitive_records').insertOne({ _id: 'old', verifiedPwd: true });
  await legacy.recordResult('old', true, 'no-card');
  const oldDoc = await vault.collection('sensitive_records').findOne({ _id: 'old' });
  delete oldDoc.keyId;
  delete oldDoc.statusBox.keyId;
  await vault.collection('sensitive_records').updateOne({ _id: 'old' }, { $set: { statusBox: oldDoc.statusBox }, $unset: { keyId: 1 } });

  const firstKey = { k1: key(1) };
  const writer = createConsentModule({ vault, key: legacyHex, keys: firstKey, activeKeyId: 'k1' }).service;
  await writer.recordResult('new', true, 'no-card');
  await writer.storeCard('new', 'card-1', { nameOnCard: 'Example Person', cardNumber: 'SENSITIVE-CARD-NUMBER', validUntil: '2030-01-01', fileBase64: '' });

  const keyring = { ...firstKey, k2: key(2) };
  const rotator = createConsentModule({ vault, key: legacyHex, keys: keyring, activeKeyId: 'k2' }).service;
  assert.equal(await rotator.isVerifiedPwd('old'), true);
  assert.equal((await rotator.viewCard('card-1', 'Reviewer')).nameOnCard, 'Example Person');
  assert.equal((await rotator.rotateKeys()).changed, 3);

  const rotatedOld = await vault.collection('sensitive_records').findOne({ _id: 'old' });
  const rotatedNew = await vault.collection('sensitive_records').findOne({ _id: 'new' });
  const rotatedCard = await vault.collection('card_files').findOne({ _id: 'card-1' });
  assert.equal(rotatedOld.keyId, 'k2');
  assert.equal(rotatedOld.statusBox.keyId, 'k2');
  assert.equal(rotatedNew.statusBox.keyId, 'k2');
  assert.equal(rotatedCard.keyId, 'k2');
  assert.equal((await rotator.viewCard('card-1', 'Reviewer')).cardNumberMasked.endsWith('MBER'), true);
  const beforeSecondRun = structuredClone(rotatedCard.box);
  assert.equal((await rotator.rotateKeys()).changed, 0);
  assert.deepEqual((await vault.collection('card_files').findOne({ _id: 'card-1' })).box, beforeSecondRun);
  assert.equal(legacyRecord.insertedId, 'old');
});
