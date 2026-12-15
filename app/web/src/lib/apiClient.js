// API Client (ADR-005). Every POST carries an Idempotency-Key. On a timeout, a network error or a 5xx,
// it waits (2, 4, 8, 16, 30, 30 s, at most 120 s), checks GET /health, and sends the SAME request again.
// Plain JavaScript with fetch only, so the fault-injection script in Node uses the exact same code.
export const BACKOFF_S = [2, 4, 8, 16, 30, 30];

export function createApiClient({ baseUrl, getToken = () => null, onStatus = () => {}, timeoutMs = 10_000, backoff = BACKOFF_S, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  async function once(method, path, body, headers) {
    const h = { ...headers };
    if (body !== undefined) h['content-type'] = 'application/json';
    const token = await getToken();
    if (token) h.authorization = `Bearer ${token}`;
    const res = await fetch(baseUrl + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { title: text }; }
    return { status: res.status, ok: res.ok, data, replayed: res.headers.get('idempotent-replayed') === 'true' };
  }

  async function healthy() {
    try { return (await once('GET', '/health')).ok; } catch { return false; }
  }

  // Retries only things that are safe to retry: reads, and writes that carry an Idempotency-Key.
  async function request(method, path, body, { idempotencyKey, retry = method === 'GET' || Boolean(idempotencyKey) } = {}) {
    const headers = idempotencyKey ? { 'idempotency-key': idempotencyKey } : {};
    const started = Date.now();
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await once(method, path, body, headers);
        const busy = r.status === 409 && r.data?.type?.endsWith('/idempotency-conflict') && r.data?.title?.includes('already being processed');
        if (!retry || (r.status < 500 && !busy)) {
          if (attempt > 0) onStatus({ kind: 'done', message: 'Done. Your answers were sent.' });
          return { ...r, attempts: attempt + 1, elapsedMs: Date.now() - started };
        }
      } catch (e) {
        if (!retry) throw e;
      }
      if (attempt >= backoff.length || Date.now() - started > 120_000) {
        onStatus({ kind: 'failed', message: 'We could not reach the server. Your answers are saved on this device. Try again later.' });
        throw new Error('gave up after retries');
      }
      const wait = backoff[attempt] * 1000;
      onStatus({ kind: 'waiting', message: `The server is waking up. Your answers are saved. Trying again in ${backoff[attempt]} seconds.` });
      await sleep(wait);
      await healthy();
    }
  }

  return {
    request,
    get: (p) => request('GET', p),
    post: (p, b, o) => request('POST', p, b, o),
    put: (p, b) => request('PUT', p, b, { retry: false }),
    patch: (p, b) => request('PATCH', p, b, { retry: false }),
    del: (p) => request('DELETE', p, undefined, { retry: false }),
  };
}

export const newKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
