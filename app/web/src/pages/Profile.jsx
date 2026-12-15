// Screen 4. Professional profile. Shows the Verified badge; the card is never shown.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { NEEDS } from '../i18n.js';

export default function Profile() {
  const { api, me, announce } = useApp();
  const [p, setP] = useState(null);
  useEffect(() => { api.get('/profiles/me').then((r) => setP(r.ok ? r.data : { headline: '', city: '', skills: [], workNeeds: [], experience: [] })); }, []);
  async function save(e) {
    e.preventDefault();
    const r = await api.put('/profiles/me', { headline: p.headline, city: p.city, skills: p.skills, workNeeds: p.workNeeds, experience: p.experience });
    announce(r.ok ? 'Profile saved.' : r.data?.title);
  }
  if (!p) return <p>Loading…</p>;
  return (
    <form onSubmit={save}>
      <h1>{me.name} {me.verified && <span className="badge ok">Verified</span>}</h1>
      <p>{me.verified ? 'Your disability card was checked. Companies only see this badge if you choose to share it. Nobody sees the card.' : 'Not verified yet.'}</p>
      <label htmlFor="hl">Headline</label><input id="hl" value={p.headline} onChange={(e) => setP({ ...p, headline: e.target.value })} />
      <label htmlFor="ct">City</label><input id="ct" value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })} />
      <label htmlFor="sk">Skills (comma separated)</label><input id="sk" value={p.skills.join(', ')} onChange={(e) => setP({ ...p, skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
      <fieldset><legend>What helps me work (never a diagnosis)</legend>
        <div className="grid">{Object.entries(NEEDS).map(([k, v]) => (
          <label className="check" key={k}><input type="checkbox" checked={p.workNeeds.includes(k)} onChange={(e) => setP({ ...p, workNeeds: e.target.checked ? [...p.workNeeds, k] : p.workNeeds.filter((x) => x !== k) })} />{v}</label>
        ))}</div>
      </fieldset>
      <h2>Experience</h2>
      <ul>{p.experience.map((x, i) => <li key={i}>{x.title}, {x.years} years</li>)}</ul>
      <button className="primary">Save profile</button>
    </form>
  );
}
