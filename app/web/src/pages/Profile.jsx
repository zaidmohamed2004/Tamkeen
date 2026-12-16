// Screen 4. Professional profile. Shows the Verified badge; the card is never shown.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { NEED_KEYS, formatNumber } from '../i18n.js';

export default function Profile() {
  const { api, me, prefs, announce, t } = useApp();
  const [p, setP] = useState(null);
  useEffect(() => { api.get('/profiles/me').then((r) => setP(r.ok ? r.data : { headline: '', city: '', skills: [], workNeeds: [], experience: [] })); }, []);
  async function save(e) {
    e.preventDefault();
    const r = await api.put('/profiles/me', { headline: p.headline, city: p.city, skills: p.skills, workNeeds: p.workNeeds, experience: p.experience });
    announce(r.ok ? t('profile.saved') : r.data?.title);
  }
  if (!p) return <p>{t('common.loading')}</p>;
  return (
    <form onSubmit={save}>
      <h1>{me.name} {me.verified && <span className="badge ok">{t('profile.verified')}</span>}</h1>
      <p>{me.verified ? t('profile.verifiedNote') : t('profile.notVerifiedNote')}</p>
      <label htmlFor="hl">{t('profile.headline')}</label><input id="hl" value={p.headline} onChange={(e) => setP({ ...p, headline: e.target.value })} />
      <label htmlFor="ct">{t('profile.city')}</label><input id="ct" value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })} />
      <label htmlFor="sk">{t('profile.skills')}</label><input id="sk" value={p.skills.join(', ')} onChange={(e) => setP({ ...p, skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
      <fieldset><legend>{t('profile.needsLegend')}</legend>
        <div className="grid">{NEED_KEYS.map((k) => (
          <label className="check" key={k}><input type="checkbox" checked={p.workNeeds.includes(k)} onChange={(e) => setP({ ...p, workNeeds: e.target.checked ? [...p.workNeeds, k] : p.workNeeds.filter((x) => x !== k) })} />{t(`needs.${k}`)}</label>
        ))}</div>
      </fieldset>
      <h2>{t('profile.experience')}</h2>
      <ul>{p.experience.map((x, i) => <li key={i}>{t('profile.years', { title: x.title, years: formatNumber(prefs.language, x.years) })}</li>)}</ul>
      <button className="primary">{t('profile.save')}</button>
    </form>
  );
}
