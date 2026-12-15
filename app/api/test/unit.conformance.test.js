// Conformance between the design and the code: every OpenAPI operation has an Access Policy rule
// and every rule (except dev-only sign-in) is documented in docs/api/openapi.yaml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { POLICY } from '../src/policy.js';

const oas = parse(readFileSync(new URL('../../../docs/api/openapi.yaml', import.meta.url), 'utf8'));
const fromSpec = new Set();
for (const [path, item] of Object.entries(oas.paths)) {
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) if (item[m]) fromSpec.add(`${m.toUpperCase()} /v1${path.replace(/\{(\w+)\}/g, ':$1')}`);
}
const fromPolicy = new Set(POLICY.filter((r) => !r.path.startsWith('/v1/dev/')).map((r) => `${r.method} ${r.path}`));

test('every documented operation has an access policy rule', () => {
  assert.deepEqual([...fromSpec].filter((x) => !fromPolicy.has(x)), []);
});
test('every access policy rule is documented in OpenAPI', () => {
  assert.deepEqual([...fromPolicy].filter((x) => !fromSpec.has(x)), []);
});
