// Screen 11. Card verification. Name-match and still-valid checks. If a check fails, Approve is disabled
// and a second reviewer is asked. The scan is view-only with a watermark and deleted after the decision.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';

const LABEL = { name_matches_profile: 'Name on card matches the profile', card_still_valid: 'Card is still valid' };

export default function Verify() {
  const { api, me, announce } = useApp();
  const [queue, setQueue] = useState([]); const [cur, setCur] = useState(null);
  const load = () => api.get('/verification-requests').then((r) => setQueue(r.data || []));
  useEffect(() => { load(); }, []);
  async function open(id) { setCur((await api.get(`/verification-requests/${id}`)).data); }
  async function second() { const r = await api.post(`/verification-requests/${cur.id}/second-review`, undefined, { idempotencyKey: newKey() }); announce(r.ok ? 'A second reviewer was asked.' : r.data?.title); setCur(null); load(); }
  async function decide(decision) { const r = await api.put(`/verification-requests/${cur.id}/decision`, { decision }); announce(r.ok ? `Request ${decision}. The scan was deleted.` : r.data?.title); setCur(null); load(); }
  const failed = cur?.checks.some((c) => !c.passed);
  const iAmSecond = cur?.state === 'needs_second_review' && !cur.reviewers.includes(me.uid);
  const canApprove = cur && (!failed || iAmSecond);
  return (
    <>
      <h1>Card verification</h1>
      <ul>{queue.map((r) => <li key={r.id}><button onClick={() => open(r.id)}>{r.memberName}</button> {r.state === 'needs_second_review' ? '(second review)' : ''} {r.checks.some((c) => !c.passed) && <span className="badge warn">check failed</span>}</li>)}</ul>
      {!queue.length && <p>The queue is empty.</p>}
      {cur && (
        <section className="card" aria-labelledby="vh">
          <h2 id="vh">{cur.memberName}</h2>
          <div className="watermark" data-mark={cur.card?.watermark}>
            <p>Name on card: <strong>{cur.card?.nameOnCard}</strong></p>
            <p>Card number: {cur.card?.cardNumberMasked}</p>
            <p>Valid until: {cur.card?.validUntil}</p>
            <p className="muted">{cur.card?.watermark}</p>
          </div>
          <ul>{cur.checks.map((c) => <li key={c.name} className={c.passed ? 'ok' : 'bad'}>{c.passed ? 'Passed' : 'Failed'}: {LABEL[c.name]}</li>)}</ul>
          <div className="row">
            <button className="primary" disabled={!canApprove} aria-describedby={canApprove ? undefined : 'why'} onClick={() => decide('approved')}>Approve</button>
            <button onClick={() => decide('rejected')}>Reject</button>
            {failed && cur.state === 'pending' && <button onClick={second}>Ask a second reviewer</button>}
          </div>
          {!canApprove && <p id="why" className="warn">A check failed, so one verifier cannot approve alone. Ask a second reviewer.</p>}
        </section>
      )}
    </>
  );
}
