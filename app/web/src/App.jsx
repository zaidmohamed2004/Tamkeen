import { useEffect, useMemo, useRef, useState } from 'react';
import { createApiClient } from './lib/apiClient.js';
import { drafts } from './lib/draftStore.js';
import { Ctx } from './context.js';
import { createTranslator, MENUS, T } from './i18n.js';
import SignIn from './pages/SignIn.jsx';
import Home from './pages/Home.jsx';
import Network from './pages/Network.jsx';
import Jobs from './pages/Jobs.jsx';
import JobDetail from './pages/JobDetail.jsx';
import Applications from './pages/Applications.jsx';
import Profile from './pages/Profile.jsx';
import Settings from './pages/Settings.jsx';
import Dashboard from './pages/Dashboard.jsx';
import PostJob from './pages/PostJob.jsx';
import Verify from './pages/Verify.jsx';
import QuotaRules from './pages/QuotaRules.jsx';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8080/v1';
const DEFAULT_PREFS = { language: 'en', textSize: 100, theme: 'default', reduceMotion: false };

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('token'));
  const [me, setMe] = useState(null);
  const [prefs, setPrefs] = useState(() => JSON.parse(localStorage.getItem('prefs') || 'null') || DEFAULT_PREFS);
  const [page, setPage] = useState({ name: null });
  const [status, setStatus] = useState('');
  const mainRef = useRef(null);

  const api = useMemo(() => createApiClient({ baseUrl: API, getToken: () => token, onStatus: (s) => setStatus(s.message) }), [token]);

  // Maintain user model: preferences applied once, at the app shell, on every screen.
  useEffect(() => {
    const html = document.documentElement;
    html.lang = prefs.language; html.dir = prefs.language === 'ar' ? 'rtl' : 'ltr';
    html.style.fontSize = `${prefs.textSize}%`;
    html.dataset.theme = prefs.theme; html.dataset.motion = prefs.reduceMotion ? 'reduce' : 'full';
    localStorage.setItem('prefs', JSON.stringify(prefs));
  }, [prefs]);

  function focusHeading() {
    setTimeout(() => {
      const heading = mainRef.current?.querySelector('h1');
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        heading.focus();
      } else {
        mainRef.current?.focus();
      }
    }, 0);
  }

  useEffect(() => {
    if (!token) return;
    api.get('/me').then((r) => {
      if (!r.ok) return signOut();
      setMe(r.data);
      if (r.data.preferences) setPrefs(r.data.preferences);
      const firstPage = MENUS[r.data.role][0];
      setPage({ name: firstPage, visit: Date.now() });
      setStatus(T[r.data.preferences?.language || prefs.language]?.[firstPage] || '');
      focusHeading();
    }).catch(() => setStatus('We could not reach the server.'));
  }, [token]);

  function go(name, params = {}) {
    setPage({ name, ...params, visit: Date.now() });
    setStatus(t[name] || '');
    focusHeading();
  }
  function signIn(t) { sessionStorage.setItem('token', t); setToken(t); }
  function signOut() { sessionStorage.removeItem('token'); drafts.clear(); setToken(null); setMe(null); }
  const t = useMemo(() => createTranslator(prefs.language), [prefs.language]);

  const ctx = { api, me, prefs, setPrefs, go, announce: setStatus, t };
  const pages = { home: Home, network: Network, jobs: Jobs, job: JobDetail, applications: Applications, profile: Profile, settings: Settings, dashboard: Dashboard, post: PostJob, verify: Verify, quotaRules: QuotaRules };
  const Page = pages[page.name];

  return (
    <Ctx.Provider value={ctx}>
      <a className="skip" href="#main">{t.skip}</a>
      <header className="top">
        <span className="brand">Daleelna Careers</span>
        {me && (
          <nav aria-label="Main">
            <ul>
              {MENUS[me.role].map((n) => (
                <li key={n}><button className={page.name === n ? 'current' : ''} aria-current={page.name === n ? 'page' : undefined} onClick={() => go(n)}>{t[n]}</button></li>
              ))}
              <li><button onClick={signOut}>{t.signout}</button></li>
            </ul>
          </nav>
        )}
      </header>
      <div className="status" role="status" aria-live="polite">{status}</div>
      <main id="main" ref={mainRef} tabIndex={-1}>
        {!token || !me ? <SignIn onToken={signIn} /> : Page ? <Page key={page.visit} {...page} /> : null}
      </main>
      <footer className="foot">Demo with synthetic data only. Please do not enter real personal data.</footer>
    </Ctx.Provider>
  );
}
