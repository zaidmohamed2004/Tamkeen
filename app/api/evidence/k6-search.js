// QAS-6 / T-PERF-06: 100 virtual users, 5 minutes of filtered job searches and feed loads against the warm API.
// Pass: p95 < 1.5 s and 0% failed requests. Each virtual user signs in as its own member account.
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.API_URL || 'http://127.0.0.1:8080/v1';
const VUS = Number(__ENV.VUS || 100);
export const options = {
  scenarios: { search: { executor: 'constant-vus', vus: VUS, duration: __ENV.DURATION || '5m' } },
  thresholds: { http_req_duration: ['p(95)<1500'], http_req_failed: ['rate==0'] },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const CITIES = ['Cairo', 'Giza', 'Alexandria', 'Mansoura', 'Tanta', 'Assiut'];
const ACC = ['screen_reader_software', 'step_free_access', 'written_instructions', 'captioned_meetings', 'remote_work'];
const WORDS = ['assistant', 'agent', 'developer', 'clerk', 'translator', ''];

export function setup() {
  const tokens = [];
  for (let i = 0; i < VUS; i++) {
    const r = http.post(`${BASE}/dev/token`, JSON.stringify({ email: `load${i}@daleelna.example` }), { headers: { 'content-type': 'application/json' } });
    tokens.push(r.json('token'));
  }
  http.get(`${BASE}/jobs`); // warm-up
  return { tokens };
}

export default function (data) {
  const headers = { authorization: `Bearer ${data.tokens[(__VU - 1) % data.tokens.length]}` };
  const i = Math.floor(Math.random() * 1000);
  const p = [`city=${CITIES[i % CITIES.length]}`, `accommodations=${ACC[i % ACC.length]}`];
  if (i % 2) p.push('remote=true');
  if (WORDS[i % WORDS.length]) p.push(`q=${WORDS[i % WORDS.length]}`);
  if (i % 3 === 0) p.push(`page=${1 + (i % 3)}`);
  const r = http.get(`${BASE}/jobs?${p.join('&')}`, { headers, tags: { name: 'search' } });
  check(r, { 'search 200': (x) => x.status === 200 });
  if (__ITER % 3 === 0) {
    const f = http.get(`${BASE}/feed`, { headers, tags: { name: 'feed' } });
    check(f, { 'feed 200': (x) => x.status === 200 });
  }
  sleep(1);
}
