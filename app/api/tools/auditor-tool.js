// Stand-in for the auditor's tool in QAS-8 (the "other system" that imports our reports).
// It only knows the published contract: the JSON Schema and the checksum rule
// (SHA-256 over canonical JSON with keys sorted, sha256 field left out).
// It does not import any Daleelna code, so it checks the interface the way an outside tool would.
// With --jwks and --sig it also checks the Ed25519 signature (ADR-016): that Daleelna made the report,
// not only that nobody edited it. The signature is the Report-Signature header saved next to the report.
//
// Use from the command line:  node tools/auditor-tool.js report.json [more.json ...]
//                    or:       node tools/auditor-tool.js --jwks report-keys.json --sig report.sig report.json
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { compactVerify, createLocalJWKSet } from 'jose';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const schema = JSON.parse(readFileSync(new URL('../../../docs/api/reports/compliance-report.schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const checkSchema = ajv.compile(schema);

function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

export const importLog = [];

// Schema, checksum and number checks. Returns the reason for rejecting, or null.
function checkContent(report) {
  if (!checkSchema(report)) return `schema: ${ajv.errorsText(checkSchema.errors)}`;
  const { sha256, ...rest } = report;
  if (createHash('sha256').update(canonical(rest)).digest('hex') !== sha256) return 'checksum does not match the content';
  const counted = report.hires.filter((h) => h.counts).length;
  if (counted !== report.verifiedHires) return `verifiedHires is ${report.verifiedHires} but ${counted} hires are marked as counted`;
  if (report.gap !== Math.max(0, report.required - report.verifiedHires)) return 'gap is not required minus verifiedHires';
  if (report.hires.some((h) => h.counts !== (h.reason === 'counts'))) return 'a hire is counted without reason "counts"';
  return null;
}

// Signature check. The signature is a compact JWS with the payload left out ("header..signature");
// the payload is the canonical JSON of the whole report, sha256 included. Returns a reason or null.
export async function checkSignature(report, signature, jwks) {
  const parts = String(signature || '').trim().split('.');
  if (parts.length !== 3 || parts[1] !== '' || !parts[0] || !parts[2]) return 'signature is missing or not in the "header..signature" form';
  const payload = Buffer.from(canonical(report), 'utf8').toString('base64url');
  try {
    await compactVerify(`${parts[0]}.${payload}.${parts[2]}`, createLocalJWKSet(jwks), { algorithms: ['EdDSA'] });
    return null;
  } catch (e) {
    if (e.code === 'ERR_JWKS_NO_MATCHING_KEY') return 'signature was made with a key that is not in the published key set';
    return 'signature does not match the report and the published keys';
  }
}

function logResult(report, source, reason) {
  importLog.push({ at: new Date().toISOString(), source, companyId: report?.companyId, month: report?.month, accepted: !reason, reason });
  return { accepted: !reason, reason };
}

// Returns { accepted, reason }. Every result is written to the import log (accepted and rejected).
export function importReport(report, source = 'upload') {
  return logResult(report, source, checkContent(report));
}

// Same checks plus the signature. jwks is the key set from GET /v1/.well-known/report-keys.
export async function importSignedReport(report, source = 'upload', { signature, jwks }) {
  const reason = checkContent(report) || (await checkSignature(report, signature, jwks));
  return logResult(report, source, reason);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
  const jwksFile = option('--jwks');
  const sigFile = option('--sig');
  if (Boolean(jwksFile) !== Boolean(sigFile) || (sigFile && args.length !== 1)) {
    console.error('Use --jwks <file> and --sig <file> together, with exactly one report.');
    process.exit(2);
  }
  let bad = 0;
  for (const f of args) {
    const report = JSON.parse(readFileSync(f, 'utf8'));
    const r = sigFile
      ? await importSignedReport(report, f, { signature: readFileSync(sigFile, 'utf8'), jwks: JSON.parse(readFileSync(jwksFile, 'utf8')) })
      : importReport(report, f);
    console.log(`${r.accepted ? 'ACCEPTED' : 'REJECTED'}  ${f}${sigFile && r.accepted ? '  (signature checked)' : ''}${r.reason ? `  (${r.reason})` : ''}`);
    if (!r.accepted) bad++;
  }
  process.exit(bad ? 1 : 0);
}
