// Screen 9. Quota dashboard: employees, required, verified hires, gap, rule version; applicants and hires
// and whether each counts; security log; compliance report download.
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';

const REASON = { counts: 'Counts', not_confirmed_by_employee: 'Not counted: not confirmed by the employee', card_not_verified: 'Not counted: card not verified' };

export default function Dashboard() {
  const { api, me, announce } = useApp();
  const cid = me.companyId;
  const [q, setQ] = useState(null); const [hires, setHires] = useState([]); const [log, setLog] = useState([]);
  const [jobs, setJobs] = useState([]); const [apps, setApps] = useState({});
  async function load() {
    const [a, b, c, d] = await Promise.all([api.get(`/companies/${cid}/quota`), api.get(`/companies/${cid}/quota/hires`), api.get(`/companies/${cid}/security-log`), api.get(`/jobs?companyId=${cid}`)]);
    setQ(a.data); setHires(b.data || []); setLog(c.data || []);
    const top = (d.data?.items || []).slice(0, 3); setJobs(top);
    const map = {};
    for (const j of top) map[j.id] = (await api.get(`/jobs/${j.id}/applications`)).data || [];
    setApps(map);
  }
  useEffect(() => { if (cid) load(); }, [cid]);
  async function hire(a) {
    const r = await api.patch(`/applications/${a.id}/status`, { status: 'hired' });
    announce(r.data?.message || r.data?.title); load();
  }
  async function download() {
    const month = new Date().toISOString().slice(0, 7);
    const r = await api.get(`/companies/${cid}/quota/report?month=${month}`);
    const url = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' }));
    const el = document.createElement('a'); el.href = url; el.download = `daleelna-quota-${month}.json`; el.click(); URL.revokeObjectURL(url);
    announce('Compliance report downloaded.');
  }
  if (!cid) return <p>The admin view of all companies is not part of the prototype.</p>;
  if (!q) return <p>Loading…</p>;
  return (
    <>
      <h1>{me.companyName}: 5% quota</h1>
      <div className="grid">
        <div className="card"><div className="num">{q.headcount}</div>employees</div>
        <div className="card"><div className="num">{q.required}</div>required</div>
        <div className="card"><div className="num">{q.current}</div>verified hires</div>
        <div className="card"><div className="num">{q.gap}</div>gap</div>
      </div>
      <p>Rule version {q.ruleVersion}. {q.pendingHires} hire(s) waiting for the employee to confirm.</p>
      <button className="primary" onClick={download}>Download compliance report</button>
      <h2>Hires and whether each counts</h2>
      <table><thead><tr><th>Name</th><th>Start</th><th>Status</th></tr></thead>
        <tbody>{hires.map((h) => <tr key={h.name}><td>{h.name}</td><td>{h.startDate}</td><td className={h.counts ? 'ok' : 'warn'}>{REASON[h.reason]}</td></tr>)}</tbody></table>
      <h2>Applicants</h2>
      {jobs.map((j) => (
        <div className="card" key={j.id}><strong>{j.title}</strong>
          {(apps[j.id] || []).map((a) => (
            <div className="row" key={a.id}>
              <span>{a.candidateName}, {a.headline} {a.verifiedBadge && <span className="badge ok">Verified</span>} <span className="badge">{a.status}</span> {a.hireState === 'RECORDED_NOT_COUNTED' && <em>recorded, not counted yet</em>}</span>
              {a.status !== 'hired' && a.status !== 'declined' && <button onClick={() => hire(a)}>Mark as hired</button>}
            </div>
          ))}
          {!(apps[j.id] || []).length && <p>No applicants yet.</p>}
        </div>
      ))}
      <h2>Security log</h2>
      <table><thead><tr><th>When</th><th>What</th><th>Details</th></tr></thead>
        <tbody>{log.map((e, i) => <tr key={i}><td>{e.at.slice(0, 16).replace('T', ' ')}</td><td>{e.kind}</td><td>{e.summary}</td></tr>)}</tbody></table>
      {!log.length && <p>Nothing suspicious.</p>}
    </>
  );
}
