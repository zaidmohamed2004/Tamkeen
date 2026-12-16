// Screen 7. Job details and apply. Support offered, "we never ask for money" warning, report button.
// Sharing "verified" is off by default. The draft and its Idempotency-Key are kept until the API confirms.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';
import { drafts } from '../lib/draftStore.js';
import { formatNumber } from '../i18n.js';
import ErrorSummary from '../components/ErrorSummary.jsx';

export default function JobDetail({ id }) {
  const { api, me, prefs, go, announce, t } = useApp();
  const [job, setJob] = useState(null);
  const [form, setForm] = useState({ sharedNeeds: [], shareVerified: false, coverNote: '', key: newKey() });
  const [sending, setSending] = useState(false);
  const [reported, setReported] = useState(false);
  const [errors, setErrors] = useState([]);
  const draftId = `apply:${id}`;
  useEffect(() => {
    api.get(`/jobs/${id}`).then((r) => setJob(r.data));
    drafts.get(draftId).then((d) => { if (d) { setForm(d); announce(t('jobDetail.restored')); } });
  }, [id]);
  function update(patch) { const next = { ...form, ...patch }; setForm(next); drafts.save(draftId, next); }
  async function apply(e) {
    e.preventDefault();
    setErrors([]);
    setSending(true);
    await drafts.save(draftId, form);
    try {
      const r = await api.post('/applications', { jobId: id, sharedNeeds: form.sharedNeeds, shareVerified: form.shareVerified, coverNote: form.coverNote }, { idempotencyKey: form.key });
      if (r.ok) { await drafts.remove(draftId); announce(t('jobDetail.sent')); go('applications'); }
      else {
        const msg = r.data?.title || t('jobDetail.errorGeneric');
        setErrors([{ id: 'note', message: msg }]);
        announce(msg);
      }
    } catch {
      const msg = t('jobDetail.savedOffline');
      setErrors([{ id: 'note', message: msg }]);
      announce(msg);
    }
    setSending(false);
  }
  async function report() {
    const r = await api.post(`/jobs/${id}/reports`, { reason: 'asks_for_money' }, { idempotencyKey: newKey() });
    setReported(true); announce(r.data?.message || r.data?.title);
  }
  if (!job) return <p>{t('common.loading')}</p>;
  return (
    <>
      <h1>{job.title}</h1>
      <p>{job.companyName}, {job.city}{job.remote ? t('jobDetail.locationRemote') : ''} {job.match && <span className="badge">{t('jobDetail.matchBadge', { score: formatNumber(prefs.language, job.match.score) })}</span>}</p>
      <div className="alert" role="note"><strong>{t('jobDetail.scamTitle')}</strong> {t('jobDetail.scamBody')}</div>
      <h2>{t('jobDetail.supportOffered')}</h2>
      <ul>{job.accommodations.map((a) => <li key={a}>{t(`needs.${a}`)}</li>)}</ul>
      <p>{job.description}</p>
      {job.match && <p>{job.match.reasons.join('; ')}</p>}
      {me.role === 'member' && (
        <form onSubmit={apply} className="card" aria-labelledby="ap" noValidate>
          <h2 id="ap">{t('jobDetail.applyHeading')}</h2>
          <ErrorSummary errors={errors} />
          <fieldset><legend>{t('jobDetail.shareNeedsLegend')}</legend>
            {job.accommodations.map((a) => (
              <label className="check" key={a}><input type="checkbox" checked={form.sharedNeeds.includes(a)} onChange={(e) => update({ sharedNeeds: e.target.checked ? [...form.sharedNeeds, a] : form.sharedNeeds.filter((x) => x !== a) })} />{t(`needs.${a}`)}</label>
            ))}
          </fieldset>
          <label className="check"><input type="checkbox" checked={form.shareVerified} onChange={(e) => update({ shareVerified: e.target.checked })} />{t('jobDetail.shareVerified')}</label>
          <label htmlFor="note">{t('jobDetail.noteLabel')}</label>
          <textarea id="note" rows={3} value={form.coverNote} onChange={(e) => update({ coverNote: e.target.value })} />
          <button className="primary" disabled={sending}>{sending ? t('jobDetail.sending') : t('jobDetail.send')}</button>
        </form>
      )}
      {me.role === 'member' && <button onClick={report} disabled={reported}>{reported ? t('jobDetail.reported') : t('jobDetail.report')}</button>}
    </>
  );
}
