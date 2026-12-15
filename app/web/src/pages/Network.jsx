// Screen 5. Network: invitations, connections and mentors.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';

export default function Network() {
  const { api, announce } = useApp();
  const [rows, setRows] = useState([]);
  const load = () => api.get('/connections').then((r) => setRows(r.data || []));
  useEffect(() => { load(); }, []);
  async function answer(id, a) { await api.put(`/connections/${id}`, { answer: a }); announce(a === 'accept' ? 'Invitation accepted.' : 'Invitation ignored.'); load(); }
  const inv = rows.filter((r) => r.state === 'invited' && r.direction === 'received');
  const con = rows.filter((r) => r.state === 'connected' && r.kind === 'connection');
  const men = rows.filter((r) => r.state === 'connected' && r.kind === 'mentorship');
  return (
    <>
      <h1>My network</h1>
      <h2>Invitations ({inv.length})</h2>
      {inv.map((r) => (
        <div className="card row" key={r.id}>
          <span><strong>{r.otherName}</strong> {r.otherHeadline} {r.kind === 'mentorship' && <span className="badge">offers mentoring</span>}</span>
          <button className="primary" onClick={() => answer(r.id, 'accept')}>Accept</button>
          <button onClick={() => answer(r.id, 'ignore')}>Ignore</button>
        </div>
      ))}
      <h2>Connections ({con.length})</h2>
      <ul>{con.map((r) => <li key={r.id}>{r.otherName}, {r.otherHeadline}</li>)}</ul>
      <h2>Mentors ({men.length})</h2>
      <ul>{men.map((r) => <li key={r.id}>{r.otherName}, {r.otherHeadline}</li>)}</ul>
    </>
  );
}
