// Signed compliance reports (ADR-016, M4 risk R3). The checksum shows a report was not edited;
// the Ed25519 signature shows Daleelna made it. The auditor tool checks both without Daleelna code.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, createPublicKey } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CompactSign, exportJWK } from 'jose';
import { startApi, DEMO } from './helpers.js';
import { validate } from './contract.js';
import { importReport, importSignedReport } from '../tools/auditor-tool.js';
import { canonical } from '../src/modules/quota/index.js';
import { loadReportKey } from '../src/infra/reportKeys.js';

const NILE = DEMO.companies.nile;
let api, report, signature, jwks;

before(async () => {
  api = await startApi();
  const r = await api.call(DEMO.hr, 'GET', `/companies/${NILE}/quota/report?month=2026-12`);
  assert.equal(r.status, 200);
  report = r.body;
  signature = r.headers.get('report-signature');
  jwks = (await api.call(null, 'GET', '/.well-known/report-keys')).body; // no sign-in: auditors have no account
});
after(async () => api.stop());

// Signs a report the way the Quota Module does, but with any key we like.
async function signWith(privateKey, kid, body) {
  const jws = await new CompactSign(new TextEncoder().encode(canonical(body))).setProtectedHeader({ alg: 'EdDSA', kid }).sign(privateKey);
  const [h, , s] = jws.split('.');
  return `${h}..${s}`;
}
async function newKey(kid) {
  const { privateKey } = generateKeyPairSync('ed25519');
  return { privateKey, jwk: { ...(await exportJWK(createPublicKey(privateKey))), kid, alg: 'EdDSA', use: 'sig' } };
}

test('a signed report verifies with the published keys, and the report itself did not change', async () => {
  assert.match(signature, /^[\w-]+\.\.[\w-]+$/, 'detached compact JWS');
  assert.equal(jwks.keys.length, 1);
  assert.equal(jwks.keys[0].crv, 'Ed25519');
  assert.equal(jwks.keys[0].d, undefined, 'the private part is never published');
  assert.equal(validate('ComplianceReport', report), null, 'same schema as before');
  assert.deepEqual(importReport(report, 'old way, no signature'), { accepted: true, reason: null });
  assert.deepEqual(await importSignedReport(report, 'daleelna', { signature, jwks }), { accepted: true, reason: null });
});

test('an edited report fails, even when the editor recomputes the checksum', async () => {
  const edited = structuredClone(report);
  edited.gap = Math.max(0, edited.gap - 1);
  edited.required = edited.verifiedHires + edited.gap;
  const { sha256, ...rest } = edited;
  edited.sha256 = createHash('sha256').update(canonical(rest)).digest('hex');
  assert.equal(importReport(edited, 'edited').accepted, true, 'the checksum alone cannot catch this');
  const res = await importSignedReport(edited, 'edited', { signature, jwks });
  assert.equal(res.accepted, false);
  assert.match(res.reason, /signature does not match/);
});

test('a report signed with another key fails, with the same kid or an unknown kid', async () => {
  const other = await newKey(jwks.keys[0].kid);
  const sameKid = await importSignedReport(report, 'forged, same kid', { signature: await signWith(other.privateKey, other.jwk.kid, report), jwks });
  assert.equal(sameKid.accepted, false);
  assert.match(sameKid.reason, /signature does not match/);
  const stranger = await newKey('someone-else');
  const unknownKid = await importSignedReport(report, 'forged, unknown kid', { signature: await signWith(stranger.privateKey, 'someone-else', report), jwks });
  assert.equal(unknownKid.accepted, false);
  assert.match(unknownKid.reason, /not in the published key set/);
  const missing = await importSignedReport(report, 'no signature', { signature: '', jwks });
  assert.equal(missing.accepted, false);
});

test('a JWKS with two kids works: reports signed with the old key and the new key both verify', async () => {
  const old = await newKey('2026-old');
  const both = { keys: [old.jwk, ...jwks.keys] };
  assert.equal((await importSignedReport(report, 'new key', { signature, jwks: both })).accepted, true);
  assert.equal((await importSignedReport(report, 'old key', { signature: await signWith(old.privateKey, '2026-old', report), jwks: both })).accepted, true);
});

test('auditor tool from the command line: --jwks and --sig accept the real report and reject an edited one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daleelna-sig-'));
  const file = (name, text) => { writeFileSync(join(dir, name), text); return join(dir, name); };
  const tool = fileURLToPath(new URL('../tools/auditor-tool.js', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' });
  const keys = file('report-keys.json', JSON.stringify(jwks));
  const sig = file('report.sig', signature);
  const good = run('--jwks', keys, '--sig', sig, file('report.json', JSON.stringify(report)));
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.match(good.stdout, /ACCEPTED .*signature checked/);
  const edited = { ...report, companyName: 'Someone Else Ltd' };
  const { sha256, ...rest } = edited;
  edited.sha256 = createHash('sha256').update(canonical(rest)).digest('hex');
  const bad = run('--jwks', keys, '--sig', sig, file('edited.json', JSON.stringify(edited)));
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /REJECTED/);
  assert.equal(run('--sig', sig, join(dir, 'report.json')).status, 2, '--sig without --jwks is a usage error');
});

test('the key: production refuses to start without it; a PEM key and kid are used as given', async () => {
  await assert.rejects(loadReportKey({ nodeEnv: 'production' }), /must be set in production/);
  const { privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  await assert.rejects(loadReportKey({ nodeEnv: 'production', reportSigningKey: pem }), /REPORT_SIGNING_KID/);
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  await assert.rejects(loadReportKey({ nodeEnv: 'production', reportSigningKey: rsa, reportSigningKid: 'x' }), /Ed25519/);
  const warnings = [];
  const prod = await loadReportKey({ nodeEnv: 'production', reportSigningKey: pem, reportSigningKid: 'daleelna-2026-12' }, (level, msg) => warnings.push(msg));
  assert.equal(prod.kid, 'daleelna-2026-12');
  assert.equal(prod.jwks.keys[0].kid, 'daleelna-2026-12');
  assert.equal(warnings.length, 0);
  await loadReportKey({ nodeEnv: 'development' }, (level, msg) => warnings.push(`${level} ${msg}`));
  assert.match(warnings[0], /^warn .*temporary key/);
});
