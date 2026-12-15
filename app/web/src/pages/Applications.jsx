// Screen 8. My applications. After a company records a hire, the member confirms she started; only then it counts.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';

export default function Applications() {
  const { api, announce } = useApp();
  const [list, setList] = useState([]);
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const load = () => api.get('/applications').then((r) => setList(r.data || []));
  useEffect(() => { load(); }, []);
  async function confirm(a) {
    const r = await api.post(`/applications/${a.id}/confirm-start`, { startedOn: day, countConsent: true }, { idempotencyKey: newKey() });
    announce(r.ok ? 'Thank you. Your job now counts for the company.' : r.data?.title); load();
  }
  return (
    <>
      <h1>My applications</h1>
      {list.map((a) => (
        <div className="card" key={a.id}>
          <strong>{a.jobTitle}</strong>, {a.companyName} <span className="badge">{a.status}</span>
          {a.hireState === 'RECORDED_NOT_COUNTED' && (
            <div className="alert">
              <p>{a.companyName} recorded that they hired you. Did you start work?</p>
              <label htmlFor={`d${a.id}`}>Day I started</label>
              <input id={`d${a.id}`} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
              <p>By confirming, you agree that this job is counted for the company's 5% quota. Your card is never shown to them.</p>
              <button className="primary" onClick={() => confirm(a)}>Yes, I started work</button>
            </div>
          )}
          {a.hireState === 'CONFIRMED' && <p className="ok">You confirmed you started on {a.startDate}. This job counts.</p>}
        </div>
      ))}
      {!list.length && <p>No applications yet.</p>}
    </>
  );
}
