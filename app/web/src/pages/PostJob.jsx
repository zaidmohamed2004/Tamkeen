// Screen 10. Post a job: two confirmations, and fee or payment wording is caught before posting.
import { useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';
import { NEEDS } from '../i18n.js';

export default function PostJob() {
  const { api, announce, go } = useApp();
  const [f, setF] = useState({ title: '', description: '', city: '', remote: false, accommodations: [], realJob: false, neverAskForMoney: false });
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault(); setError(null);
    const r = await api.post('/jobs', { title: f.title, description: f.description, city: f.city, remote: f.remote, accommodations: f.accommodations, interviewFormats: ['written', 'video_captioned'], confirmations: { realJob: f.realJob, neverAskForMoney: f.neverAskForMoney } }, { idempotencyKey: newKey() });
    if (r.ok) { announce(r.data.status === 'in_review' ? 'Saved. Your first job goes live after a quick review.' : 'Job posted.'); go('dashboard'); }
    else setError(r.data);
  }
  return (
    <form onSubmit={submit}>
      <h1>Post a job</h1>
      <label htmlFor="t">Job title</label><input id="t" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required />
      <label htmlFor="d">Description</label><textarea id="d" rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required />
      <label htmlFor="c">City</label><input id="c" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} required />
      <label className="check"><input type="checkbox" checked={f.remote} onChange={(e) => setF({ ...f, remote: e.target.checked })} />Remote</label>
      <fieldset><legend>Support we offer</legend>
        <div className="grid">{Object.entries(NEEDS).map(([k, v]) => (
          <label className="check" key={k}><input type="checkbox" checked={f.accommodations.includes(k)} onChange={(e) => setF({ ...f, accommodations: e.target.checked ? [...f.accommodations, k] : f.accommodations.filter((x) => x !== k) })} />{v}</label>
        ))}</div>
      </fieldset>
      <fieldset><legend>Please confirm</legend>
        <label className="check"><input type="checkbox" checked={f.realJob} onChange={(e) => setF({ ...f, realJob: e.target.checked })} />This is a real job at our company.</label>
        <label className="check"><input type="checkbox" checked={f.neverAskForMoney} onChange={(e) => setF({ ...f, neverAskForMoney: e.target.checked })} />We will never ask applicants for money.</label>
      </fieldset>
      {error && <div className="alert" role="alert"><strong>{error.title}</strong>{error.detail && <p>{error.detail}</p>}</div>}
      <button className="primary">Post job</button>
    </form>
  );
}
