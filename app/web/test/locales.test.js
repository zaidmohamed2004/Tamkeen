import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const ar = JSON.parse(readFileSync(new URL('../src/locales/ar.json', import.meta.url), 'utf8'));

test('en.json and ar.json have identical keys and non-empty values', () => {
  const enKeys = Object.keys(en).sort();
  const arKeys = Object.keys(ar).sort();
  const missingInAr = enKeys.filter((k) => !(k in ar));
  const missingInEn = arKeys.filter((k) => !(k in en));
  assert.deepEqual(missingInAr, [], `Keys missing in ar.json: ${missingInAr.join(', ')}`);
  assert.deepEqual(missingInEn, [], `Keys missing in en.json: ${missingInEn.join(', ')}`);
  for (const key of enKeys) {
    assert.ok(String(en[key]).trim().length > 0, `Empty value in en.json for ${key}`);
    assert.ok(String(ar[key]).trim().length > 0, `Empty value in ar.json for ${key}`);
  }
});
