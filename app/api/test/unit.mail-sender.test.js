// Brevo only sends from a verified sender, so the sender comes from MAIL_FROM, not a fixed address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickMailer } from '../src/infra/adapters.js';

test('brevo mailer sends from MAIL_FROM with the brevo api key', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 201 }; };
  try {
    const mailer = pickMailer({ mailMode: 'brevo', brevoApiKey: 'test-key', mailFrom: 'sender@example.org' });
    await mailer.send({ to: 'someone@example.org', subject: 'Hi', text: 'Hello' });
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[0].init.headers['api-key'], 'test-key');
  assert.deepEqual(JSON.parse(calls[0].init.body).sender, { name: 'Daleelna Careers', email: 'sender@example.org' });
});
