// Loads the OpenAPI components and event schemas into ajv so tests can check real responses and events.
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';

const docs = new URL('../../../docs/api/', import.meta.url);
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const OAS_ID = 'https://daleelna.example/api/openapi.yaml';
const oas = parse(readFileSync(new URL('openapi.yaml', docs), 'utf8'));
const report = JSON.parse(readFileSync(new URL('reports/compliance-report.schema.json', docs), 'utf8'));
ajv.addSchema({ ...report, $id: 'https://daleelna.example/api/reports/compliance-report.schema.json' });
ajv.addSchema({ $id: OAS_ID, components: oas.components });
for (const f of readdirSync(new URL('events/', docs))) ajv.addSchema(JSON.parse(readFileSync(new URL(`events/${f}`, docs), 'utf8')));

export function validate(schemaName, data) {
  const v = ajv.getSchema(`${OAS_ID}#/components/schemas/${schemaName}`);
  const ok = v(data);
  return ok ? null : ajv.errorsText(v.errors);
}
export function validateEvent(e) {
  const v = ajv.getSchema(`https://daleelna.example/schemas/events/${e.type}.schema.json`);
  if (!v) return `no schema for ${e.type}`;
  return v(e) ? null : ajv.errorsText(v.errors);
}
