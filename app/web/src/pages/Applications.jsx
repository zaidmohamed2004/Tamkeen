// Screen 8. My applications. After a company records a hire, the member confirms she started; only then it counts.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';
import { formatDate } from '../i18n.js';
import ErrorSummary from '../components/ErrorSummary.jsx';

export default function Applications() {
  const { api, prefs, announce, t } = useApp();
  const [list, setList] = useState([]);
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [errors, setErrors] = useState([]);
  const load = () => api.get('/applications').then((r) => setList(r.data || []));
  useEffect(() => { load(); }, []);
  async function confirm(a) {
    if (!day) return setErrors([{ id: `d${a.id}`, message: t('applications.dayRequired') }]);
    setErrors([]);
    const r = await api.post(`/applications/${a.id}/confirm-start`, { startedOn: day, countConsent: true }, { idempotencyKey: newKey() });
    if (r.ok) { announce(t('applications.thankYou')); load(); }
    else setErrors([{ id: `d${a.id}`, message: r.data?.title || t('jobDetail.errorGeneric') }]);
  }
  return (
    <>
      <h1>{t('applications.title')}</h1>
      <ErrorSummary errors={errors} />
      {list.map((a) => (
        <div className="card" key={a.id}>
          <strong>{a.jobTitle}</strong>, {a.companyName} <span className="badge">{a.status}</span>
          {a.hireState === 'RECORDED_NOT_COUNTED' && (
            <div className="alert">
              <p>{t('applications.recordedPrompt', { company: a.companyName })}</p>
              <label htmlFor={`d${a.id}`}>{t('applications.dayStarted')}</label>
              <input id={`d${a.id}`} type="date" value={day} onChange={(e) => { setDay(e.target.value); if (errors.length) setErrors([]); }} />
              <p>{t('applications.confirmConsent')}</p>
              <button className="primary" onClick={() => confirm(a)}>{t('applications.confirmButton')}</button>
            </div>
          )}
          {a.hireState === 'CONFIRMED' && <p className="ok">{t('applications.confirmedOk', { date: formatDate(prefs.language, a.startDate) })}</p>}
        </div>
      ))}
      {!list.length && <p>{t('applications.empty')}</p>}
    </>
  );
}
