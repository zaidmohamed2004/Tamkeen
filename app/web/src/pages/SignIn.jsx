// Screen 1. Sign in. Text size, high contrast and Arabic are here before sign-in. No CAPTCHA (rate limits instead).
import { useEffect, useState } from 'react';
import { useApp } from '../context.js';
import { formatNumber } from '../i18n.js';
import ErrorSummary from '../components/ErrorSummary.jsx';

export default function SignIn({ onToken }) {
  const { api, prefs, setPrefs, t } = useApp();
  const [accounts, setAccounts] = useState([]);
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState([]);
  useEffect(() => {
    api.get('/dev/accounts').then((r) => r.ok && setAccounts(r.data)).catch(() => setErrors([{ id: 'email', message: t('signIn.wakingUp') }]));
  }, []);
  async function submit(e) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return setErrors([{ id: 'email', message: t('signIn.emailRequired') }]);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return setErrors([{ id: 'email', message: t('signIn.emailInvalid') }]);
    setErrors([]);
    const r = await api.post('/dev/token', { email: trimmed }, { retry: false });
    if (r.ok) onToken(r.data.token); else setErrors([{ id: 'email', message: r.data?.title || t('signIn.failed') }]);
  }
  return (
    <section aria-labelledby="h">
      <h1 id="h">{t('signIn.title')}</h1>
      <div className="card row" role="group" aria-label={t('signIn.readingSettings')}>
        <button onClick={() => setPrefs({ ...prefs, textSize: prefs.textSize >= 200 ? 100 : prefs.textSize + 25 })}>
          {t('signIn.textSize', { size: formatNumber(prefs.language, prefs.textSize) })}
        </button>
        <button aria-pressed={prefs.theme === 'high-contrast'} onClick={() => setPrefs({ ...prefs, theme: prefs.theme === 'high-contrast' ? 'default' : 'high-contrast' })}>
          {t('signIn.highContrast')}
        </button>
        <button lang={prefs.language === 'ar' ? 'en' : 'ar'} onClick={() => setPrefs({ ...prefs, language: prefs.language === 'ar' ? 'en' : 'ar' })}>
          {t('signIn.switchLang')}
        </button>
      </div>
      <ErrorSummary errors={errors} />
      <form onSubmit={submit} className="card" noValidate>
        <label htmlFor="email">{t('signIn.email')}</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (errors.length) setErrors([]); }}
          aria-invalid={errors.some((x) => x.id === 'email') || undefined}
          required
        />
        <p className="warn">{t('signIn.protoNote')}</p>
        <button className="primary" type="submit">{t('signIn.submit')}</button>
      </form>
      <h2>{t('signIn.demoAccounts')}</h2>
      <ul>
        {accounts.map((a) => (
          <li key={a.email}><button onClick={() => { setEmail(a.email); setErrors([]); }}>{a.name}</button> {a.role}{a.companyName ? `, ${a.companyName}` : ''} (<span dir="ltr">{a.email}</span>)</li>
        ))}
      </ul>
    </section>
  );
}
