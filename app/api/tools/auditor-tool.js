// Stand-in for the auditor's tool in QAS-8 (the "other system" that imports our reports).
// It only knows the published contract: the JSON Schema and the checksum rule
// (SHA-256 over canonical JSON with keys sorted, sha256 field left out).
// It does not import any Daleelna code, so it checks the interface the way an outside tool would.
//
// Use from the command line:  node tools/auditor-tool.js report.json [more.json ...]
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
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

// Returns { accepted, reason }. Every result is written to the import log (accepted and rejected).
export function importReport(report, source = 'upload') {
  let reason = null;
  if (!checkSchema(report)) reason = `schema: ${ajv.errorsText(checkSchema.errors)}`;
  else {
    const { sha256, ...rest } = report;
    if (createHash('sha256').update(canonical(rest)).digest('hex') !== sha256) reason = 'checksum does not match the content';
    else {
      const counted = report.hires.filter((h) => h.counts).length;
      if (counted !== report.verifiedHires) reason = `verifiedHires is ${report.verifiedHires} but ${counted} hires are marked as counted`;
      else if (report.gap !== Math.max(0, report.required - report.verifiedHires)) reason = 'gap is not required minus verifiedHires';
      else if (report.hires.some((h) => h.counts !== (h.reason === 'counts'))) reason = 'a hire is counted without reason "counts"';
    }
  }
  const entry = { at: new Date().toISOString(), source, companyId: report?.companyId, month: report?.month, accepted: !reason, reason };
  importLog.push(entry);
  return { accepted: !reason, reason };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0;
  for (const f of process.argv.slice(2)) {
    const r = importReport(JSON.parse(readFileSync(f, 'utf8')), f);
    console.log(`${r.accepted ? 'ACCEPTED' : 'REJECTED'}  ${f}${r.reason ? `  (${r.reason})` : ''}`);
    if (!r.accepted) bad++;
  }
  process.exit(bad ? 1 : 0);
}
