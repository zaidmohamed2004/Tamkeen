// Screen 1. Sign in. Text size, high contrast and Arabic are here before sign-in. No CAPTCHA (rate limits instead).
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';

export default function SignIn({ onToken }) {
  const { api, prefs, setPrefs } = useApp();
  const [accounts, setAccounts] = useState([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { api.get('/dev/accounts').then((r) => r.ok && setAccounts(r.data)).catch(() => setError('The server is waking up. Please wait a minute.')); }, []);
  async function submit(e) {
    e.preventDefault();
    const r = await api.post('/dev/token', { email }, { retry: false });
    if (r.ok) onToken(r.data.token); else setError(r.data?.title || 'Sign-in failed');
  }
  return (
    <section aria-labelledby="h">
      <h1 id="h">Sign in to Daleelna Careers</h1>
      <div className="card row" role="group" aria-label="Reading settings">
        <button onClick={() => setPrefs({ ...prefs, textSize: prefs.textSize >= 200 ? 100 : prefs.textSize + 25 })}>Text size: {prefs.textSize}%</button>
        <button aria-pressed={prefs.theme === 'high-contrast'} onClick={() => setPrefs({ ...prefs, theme: prefs.theme === 'high-contrast' ? 'default' : 'high-contrast' })}>High contrast</button>
        <button lang={prefs.language === 'ar' ? 'en' : 'ar'} onClick={() => setPrefs({ ...prefs, language: prefs.language === 'ar' ? 'en' : 'ar' })}>{prefs.language === 'ar' ? 'English' : 'العربية'}</button>
      </div>
      <form onSubmit={submit} className="card">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <p className="warn">Prototype: sign-in uses local demo accounts (ADR-011). The real app uses Firebase sign-in with MFA for staff.</p>
        {error && <p className="bad" role="alert">{error}</p>}
        <button className="primary" type="submit">Sign in</button>
      </form>
      <h2>Demo accounts</h2>
      <ul>
        {accounts.map((a) => (
          <li key={a.email}><button onClick={() => setEmail(a.email)}>{a.name}</button> {a.role}{a.companyName ? `, ${a.companyName}` : ''} ({a.email})</li>
        ))}
      </ul>
    </section>
  );
}
