// Screen 4. Professional profile. Shows the Verified badge; the card is never shown.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { NEED_KEYS, formatNumber } from '../i18n.js';
import ErrorSummary from '../components/ErrorSummary.jsx';

export default function Profile() {
  const { api, me, prefs, announce, t } = useApp();
  const [p, setP] = useState(null);
  const [errors, setErrors] = useState([]);
  useEffect(() => { api.get('/profiles/me').then((r) => setP(r.ok ? r.data : { headline: '', city: '', skills: [], workNeeds: [], experience: [] })); }, []);
  async function save(e) {
    e.preventDefault();
    const next = [];
    if (!p.headline?.trim()) next.push({ id: 'hl', message: t('profile.headlineRequired') });
    if (!p.city?.trim()) next.push({ id: 'ct', message: t('profile.cityRequired') });
    if (next.length) return setErrors(next);
    setErrors([]);
    const r = await api.put('/profiles/me', { headline: p.headline, city: p.city, skills: p.skills, workNeeds: p.workNeeds, experience: p.experience });
    if (r.ok) announce(t('profile.saved'));
    else setErrors([{ id: 'hl', message: r.data?.title || t('jobDetail.errorGeneric') }]);
  }
  if (!p) return <p>{t('common.loading')}</p>;
  return (
    <form onSubmit={save} noValidate>
      <h1>{me.name} {me.verified && <span className="badge ok">{t('profile.verified')}</span>}</h1>
      <ErrorSummary errors={errors} />
      <p>{me.verified ? t('profile.verifiedNote') : t('profile.notVerifiedNote')}</p>
      <label htmlFor="hl">{t('profile.headline')}</label>
      <input id="hl" value={p.headline} onChange={(e) => setP({ ...p, headline: e.target.value })} aria-invalid={errors.some((x) => x.id === 'hl') || undefined} />
      <label htmlFor="ct">{t('profile.city')}</label>
      <input id="ct" value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })} aria-invalid={errors.some((x) => x.id === 'ct') || undefined} />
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
