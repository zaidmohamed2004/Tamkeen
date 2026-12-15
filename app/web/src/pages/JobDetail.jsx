// Screen 7. Job details and apply. Support offered, "we never ask for money" warning, report button.
// Sharing "verified" is off by default. The draft and its Idempotency-Key are kept until the API confirms.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';
import { drafts } from '../lib/draftStore.js';
import { NEEDS } from '../i18n.js';

export default function JobDetail({ id }) {
  const { api, me, go, announce } = useApp();
  const [job, setJob] = useState(null);
  const [form, setForm] = useState({ sharedNeeds: [], shareVerified: false, coverNote: '', key: newKey() });
  const [sending, setSending] = useState(false);
  const [reported, setReported] = useState(false);
  const draftId = `apply:${id}`;
  useEffect(() => {
    api.get(`/jobs/${id}`).then((r) => setJob(r.data));
    drafts.get(draftId).then((d) => { if (d) { setForm(d); announce('We restored your saved answers.'); } });
  }, [id]);
  function update(patch) { const next = { ...form, ...patch }; setForm(next); drafts.save(draftId, next); }
  async function apply(e) {
    e.preventDefault();
    setSending(true);
    await drafts.save(draftId, form);
    try {
      const r = await api.post('/applications', { jobId: id, sharedNeeds: form.sharedNeeds, shareVerified: form.shareVerified, coverNote: form.coverNote }, { idempotencyKey: form.key });
      if (r.ok) { await drafts.remove(draftId); announce('Application sent. You can follow it in My applications.'); go('applications'); }
      else announce(r.data?.title || 'Something went wrong');
    } catch { announce('Your answers are saved on this device. Please try again later.'); }
    setSending(false);
  }
  async function report() {
    const r = await api.post(`/jobs/${id}/reports`, { reason: 'asks_for_money' }, { idempotencyKey: newKey() });
    setReported(true); announce(r.data?.message || r.data?.title);
  }
  if (!job) return <p>Loading…</p>;
  return (
    <>
      <h1>{job.title}</h1>
      <p>{job.companyName}, {job.city}{job.remote ? ', remote' : ''} {job.match && <span className="badge">{job.match.score}% match</span>}</p>
      <div className="alert" role="note"><strong>We never ask for money.</strong> If anyone asks you to pay to apply, train or start, do not pay and report the job.</div>
      <h2>Support offered</h2>
      <ul>{job.accommodations.map((a) => <li key={a}>{NEEDS[a]}</li>)}</ul>
      <p>{job.description}</p>
      {job.match && <p>{job.match.reasons.join('; ')}</p>}
      {me.role === 'member' && (
        <form onSubmit={apply} className="card" aria-labelledby="ap">
          <h2 id="ap">Apply</h2>
          <fieldset><legend>Which of my work needs to share with this company</legend>
            {job.accommodations.map((a) => (
              <label className="check" key={a}><input type="checkbox" checked={form.sharedNeeds.includes(a)} onChange={(e) => update({ sharedNeeds: e.target.checked ? [...form.sharedNeeds, a] : form.sharedNeeds.filter((x) => x !== a) })} />{NEEDS[a]}</label>
            ))}
          </fieldset>
          <label className="check"><input type="checkbox" checked={form.shareVerified} onChange={(e) => update({ shareVerified: e.target.checked })} />Share that I am verified (my card is never shared)</label>
          <label htmlFor="note">Note to the company</label>
          <textarea id="note" rows={3} value={form.coverNote} onChange={(e) => update({ coverNote: e.target.value })} />
          <button className="primary" disabled={sending}>{sending ? 'Sending…' : 'Send application'}</button>
        </form>
      )}
      {me.role === 'member' && <button onClick={report} disabled={reported}>{reported ? 'Reported' : 'Report this job'}</button>}
    </>
  );
}
