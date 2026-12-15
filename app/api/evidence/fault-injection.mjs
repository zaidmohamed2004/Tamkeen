// QAS-5 / T-AV-05: fault injection. The API process is killed (SIGKILL) in the middle of a submit,
// 20 times, and started again. The client is the web app's own API Client (same retry, backoff and
// Idempotency-Key code). Pass: 0 lost and 0 duplicate applications; each submit completes <= 90 s
// after /health answers again. Needs MongoDB (data must survive the restart): MONGO_URL.
import { spawn } from 'node:child_process';
import { MongoClient } from 'mongodb';
import { writeFileSync } from 'node:fs';
import { createApiClient } from '../../web/src/lib/apiClient.js';

const RUNS = Number(process.env.RUNS || 20);
const PORT = 8090;
const BASE = `http://127.0.0.1:${PORT}/v1`;
const MONGO_URL = process.env.MONGO_URL;
if (!MONGO_URL) { console.error('MONGO_URL is required'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let api;
function start() {
  api = spawn(process.execPath, ['src/server.js'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, PORT: String(PORT), MAIN_DB: 'fault_main', VAULT_DB: 'fault_vault', FAULT_DELAY_AFTER_COMMIT_MS: '1500', MAIL_MODE: 'log' },
    stdio: 'ignore',
  });
}
async function waitHealthy() {
  for (;;) { try { if ((await fetch(`${BASE}/health`)).ok) return Date.now(); } catch {} await sleep(100); }
}

const client = new MongoClient(MONGO_URL);
await client.connect();
await client.db('fault_main').dropDatabase(); await client.db('fault_vault').dropDatabase();
start(); await waitHealthy();
const token = (await (await fetch(`${BASE}/dev/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'salma@daleelna.example' }) })).json()).token;
const jobs = (await (await fetch(`${BASE}/jobs?page=2`)).json()).items.slice(0, RUNS);

const rows = [];
for (let i = 0; i < RUNS; i++) {
  const key = `fault-run-${i}`;
  const events = [];
  const apiClient = createApiClient({ baseUrl: BASE, getToken: () => token, onStatus: (s) => events.push(s.kind), timeoutMs: 10_000 });
  const t0 = Date.now();
  const submit = apiClient.post('/applications', { jobId: jobs[i].id, sharedNeeds: [], coverNote: `fault run ${i}` }, { idempotencyKey: key });
  // Kill somewhere between "request received" and "reply sent": half before commit, half in the window after commit.
  const killAfter = 200 + Math.floor(Math.random() * 1600);
  await sleep(killAfter);
  api.kill('SIGKILL');
  await sleep(1000 + Math.floor(Math.random() * 2000)); // the API is down for 1-3 s
  start();
  const healthyAt = await waitHealthy();
  let result, error;
  try { result = await submit; } catch (e) { error = e.message; }
  const doneAt = Date.now();
  rows.push({ run: i + 1, killAfterMs: killAfter, status: result?.status ?? 'error', attempts: result?.attempts, replayed: result?.replayed, secondsAfterHealthy: +((doneAt - healthyAt) / 1000).toFixed(1), totalSeconds: +((doneAt - t0) / 1000).toFixed(1), statusMessages: events.length, error });
  console.log(JSON.stringify(rows.at(-1)));
}

const apps = client.db('fault_main').collection('applications');
const stored = await apps.countDocuments({ uid: 'u_salma', idempotencyKey: { $regex: '^fault-run-' } });
const dupes = await apps.aggregate([{ $match: { idempotencyKey: { $regex: '^fault-run-' } } }, { $group: { _id: '$idempotencyKey', n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }]).toArray();
api.kill('SIGKILL');
await client.db('fault_main').dropDatabase(); await client.db('fault_vault').dropDatabase();
await client.close();

const summary = {
  runs: RUNS,
  succeeded: rows.filter((r) => r.status === 201).length,
  applicationsStored: stored,
  lost: RUNS - stored,
  duplicates: dupes.length,
  maxSecondsAfterHealthy: Math.max(...rows.map((r) => r.secondsAfterHealthy)),
  medianSecondsAfterHealthy: rows.map((r) => r.secondsAfterHealthy).sort((a, b) => a - b)[Math.floor(RUNS / 2)],
  replayedResponses: rows.filter((r) => r.replayed).length,
};
summary.pass = summary.lost === 0 && summary.duplicates === 0 && summary.maxSecondsAfterHealthy <= 90;
writeFileSync(process.env.OUT || 'fault-injection.json', JSON.stringify({ summary, rows }, null, 2));
console.log('SUMMARY', JSON.stringify(summary));
process.exit(summary.pass ? 0 : 1);
