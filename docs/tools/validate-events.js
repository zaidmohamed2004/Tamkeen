// Validates every example event against its JSON Schema (draft 2020-12).
const Ajv2020 = require('ajv/dist/2020'); const addFormats = require('ajv-formats');
const fs = require('fs'); const path = require('path');
const dir = process.argv[2] || 'docs/api/events'; const exDir = process.argv[3] || 'docs/api/examples';
const ajv = new Ajv2020({ strict: false, allErrors: true }); addFormats(ajv);
ajv.addSchema(JSON.parse(fs.readFileSync(path.join(dir, 'envelope.schema.json'))));
let fail = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.schema.json') && f !== 'envelope.schema.json')) {
  const schema = JSON.parse(fs.readFileSync(path.join(dir, f))); const v = ajv.compile(schema);
  const name = f.replace('.schema.json', ''); const ex = JSON.parse(fs.readFileSync(path.join(exDir, name + '.json')));
  const ok = v(ex); console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) { fail++; console.log(v.errors); }
  const bad = JSON.parse(JSON.stringify(ex)); bad.data.disabilityStatus = 'visual';
  const leak = v(bad); console.log((leak ? 'FAIL ' : 'PASS ') + name + ' rejects extra field disabilityStatus'); if (leak) fail++;
}
// Compliance report (QAS-8, T-INT-08): the example must match the published schema.
const rep = JSON.parse(fs.readFileSync('docs/api/reports/compliance-report.schema.json'));
const rv = ajv.compile(rep); const rex = JSON.parse(fs.readFileSync('docs/api/reports/compliance-report.example.json'));
if (rv(rex)) console.log('PASS compliance-report example'); else { fail++; console.log('FAIL compliance-report example', rv.errors); }
const rbad = JSON.parse(JSON.stringify(rex)); rbad.hires[0].disabilityType = 'visual';
if (rv(rbad)) { fail++; console.log('FAIL compliance-report accepts disabilityType'); } else console.log('PASS compliance-report rejects extra field disabilityType');
process.exit(fail ? 1 : 0);
