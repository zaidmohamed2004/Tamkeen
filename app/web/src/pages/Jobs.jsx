// Screen 6. Jobs: search and filter by the support a company offers.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { NEEDS } from '../i18n.js';

export default function Jobs() {
  const { api, go } = useApp();
  const [q, setQ] = useState(''); const [city, setCity] = useState(''); const [remote, setRemote] = useState(false);
  const [acc, setAcc] = useState([]); const [res, setRes] = useState(null);
  async function search(e) {
    e?.preventDefault();
    const p = new URLSearchParams();
    if (q) p.set('q', q); if (city) p.set('city', city); if (remote) p.set('remote', 'true'); if (acc.length) p.set('accommodations', acc.join(','));
    const r = await api.get(`/jobs?${p}`);
    setRes(r.data);
  }
  useEffect(() => { search(); }, []);
  return (
    <>
      <h1>Jobs</h1>
      <form onSubmit={search} className="card">
        <div className="grid">
          <div><label htmlFor="q">Keyword</label><input id="q" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div><label htmlFor="city">City</label><input id="city" value={city} onChange={(e) => setCity(e.target.value)} /></div>
        </div>
        <label className="check"><input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} />Remote only</label>
        <fieldset><legend>Support I need</legend>
          <div className="grid">{Object.entries(NEEDS).map(([k, v]) => (
            <label className="check" key={k}><input type="checkbox" checked={acc.includes(k)} onChange={(e) => setAcc(e.target.checked ? [...acc, k] : acc.filter((x) => x !== k))} />{v}</label>
          ))}</div>
        </fieldset>
        <button className="primary">Search</button>
      </form>
      {res && <p role="status">{res.total} jobs found</p>}
      {res?.items.map((j) => (
        <div className="card" key={j.id}>
          <strong>{j.title}</strong>, {j.companyName}, {j.city}{j.remote ? ' (remote)' : ''} {j.match && <span className="badge">{j.match.score}% match</span>}
          <div>{j.accommodations.map((a) => NEEDS[a]).join(', ')}</div>
          <button onClick={() => go('job', { id: j.id })}>View job</button>
        </div>
      ))}
    </>
  );
}
