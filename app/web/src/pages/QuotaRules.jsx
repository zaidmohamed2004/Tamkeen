// Screen 12. Admins can review quota rule versions and add the next one without a code change.
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context.js';
import { newKey } from '../lib/apiClient.js';

const initial = { version: '', percent: '6', minHeadcount: '20', rounding: 'up', effectiveFrom: '', legalReference: '' };
const fields = [
  ['version', 'Version'], ['percent', 'Percent'], ['minHeadcount', 'Minimum headcount'],
  ['rounding', 'Rounding'], ['effectiveFrom', 'Effective from'], ['legalReference', 'Legal reference'],
];

function previewFor(form) {
  const percent = Number(form.percent); const minimum = Number(form.minHeadcount);
  if (!form.effectiveFrom || !Number.isFinite(percent) || percent <= 0 || percent > 100 || !Number.isInteger(minimum) || minimum < 1) return null;
  const date = new Date(`${form.effectiveFrom}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return null;
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const month = date.toLocaleString('en', { month: 'long', timeZone: 'UTC' });
  const year = date.getUTCFullYear();
  const raw = 120 < minimum ? 0 : (120 * percent) / 100;
  const needed = form.rounding === 'down' ? Math.floor(raw) : form.rounding === 'nearest' ? Math.round(raw) : Math.ceil(raw);
  return `120 employees in ${month} ${year} would need ${needed}.`;
}

function messageFor(errors, field) { return errors[field] || ''; }

export default function QuotaRules() {
  const { api, announce } = useApp();
  const [rules, setRules] = useState([]); const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({}); const [summary, setSummary] = useState(''); const [loading, setLoading] = useState(false);
  const preview = useMemo(() => previewFor(form), [form]);

  async function load() {
    try {
      const response = await api.get('/admin/quota-rules');
      if (response.ok) { setRules(response.data); setSummary(''); }
      else setSummary(response.data?.title || 'Quota rules could not be loaded.');
    } catch {
      setSummary('Quota rules could not be loaded. Check your connection and try again.');
    }
  }
  useEffect(() => { load(); }, []);

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
    setSummary('');
  }

  async function submit(event) {
    event.preventDefault(); setErrors({}); setSummary(''); setLoading(true);
    const payload = { ...form, percent: Number(form.percent), minHeadcount: Number(form.minHeadcount) };
    let response;
    try { response = await api.post('/admin/quota-rules', payload, { idempotencyKey: newKey() }); }
    catch {
      setLoading(false); setSummary('The rule could not be saved. Check your connection and try again.');
      announce('Quota rule was not saved.'); return;
    }
    setLoading(false);
    if (!response.ok) {
      const next = {};
      for (const error of response.data?.errors || []) next[error.pointer?.slice(1)] = error.message;
      if (response.status === 409) next.version = response.data?.title || 'This version already exists.';
      setErrors(next);
      setSummary(response.data?.title || 'The rule could not be saved. Check the fields and try again.');
      announce('Quota rule was not saved.');
      return;
    }
    setForm(initial); setErrors({}); setSummary(''); announce('Quota rule saved.');
    await load();
  }

  function errorProps(field) {
    return { 'aria-invalid': Boolean(messageFor(errors, field)), 'aria-describedby': messageFor(errors, field) ? `${field}-error` : undefined };
  }
  function fieldError(field) {
    return messageFor(errors, field) ? <p className="bad field-error" id={`${field}-error`}>{messageFor(errors, field)}</p> : null;
  }

  return (
    <>
      <h1>Quota rules</h1>
      <p>Review every rule version and add a new version when the quota rule changes.</p>
      <h2>Rule versions</h2>
      <table className="quota-rules-table">
        <thead><tr><th scope="col">Version</th><th scope="col">Effective from</th><th scope="col">Percent</th><th scope="col">Minimum employees</th><th scope="col">Rounding</th><th scope="col">Legal reference</th></tr></thead>
        <tbody>{rules.map((rule) => (
          <tr key={rule.version}><th scope="row">{rule.version}</th><td>{rule.effectiveFrom}</td><td>{rule.percent}%</td><td>{rule.minHeadcount}</td><td>{rule.rounding}</td><td>{rule.legalReference || '—'}</td></tr>
        ))}</tbody>
      </table>
      {!rules.length && <p>No quota rules are available.</p>}

      <h2>Add a rule version</h2>
      {summary && <div className="alert" role="alert" aria-live="assertive">{summary}</div>}
      <form onSubmit={submit} aria-busy={loading}>
        {fields.map(([field, label]) => (
          <div key={field}>
            <label htmlFor={field}>{label}</label>
            {field === 'rounding' ? (
              <select id={field} value={form[field]} onChange={(e) => change(field, e.target.value)} {...errorProps(field)}>
                <option value="up">Round up</option><option value="down">Round down</option><option value="nearest">Round to nearest</option>
              </select>
            ) : (
              <input
                id={field}
                type={field === 'effectiveFrom' ? 'date' : field === 'percent' || field === 'minHeadcount' ? 'number' : 'text'}
                min={field === 'percent' ? '0.01' : field === 'minHeadcount' ? '1' : undefined}
                max={field === 'percent' ? '100' : undefined}
                step={field === 'percent' ? 'any' : field === 'minHeadcount' ? '1' : undefined}
                value={form[field]}
                required={field !== 'legalReference'}
                onChange={(e) => change(field, e.target.value)}
                {...errorProps(field)}
              />
            )}
            {fieldError(field)}
          </div>
        ))}
        <p className="card" aria-live="polite">Preview: {preview || 'Enter valid rule values and an effective date to see the preview.'}</p>
        <button className="primary" type="submit" disabled={loading}>{loading ? 'Saving…' : 'Save rule version'}</button>
      </form>
    </>
  );
}
