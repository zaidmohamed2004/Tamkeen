// Screen 3. Accessibility preferences, stored once on the server and applied on every screen.
import { useApp } from '../context.js';
import { formatNumber } from '../i18n.js';

export default function Settings() {
  const { api, prefs, setPrefs, announce, t } = useApp();
  async function change(patch) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    const r = await api.put('/me/preferences', next);
    announce(r.ok ? t('settings.saved') : r.data?.title);
  }
  return (
    <>
      <h1>{t('settings.title')}</h1>
      <label htmlFor="ts">{t('settings.textSize')}</label>
      <select id="ts" value={prefs.textSize} onChange={(e) => change({ textSize: Number(e.target.value) })}>
        {[100, 125, 150, 175, 200].map((v) => (
          <option key={v} value={v}>{t('settings.percent', { value: formatNumber(prefs.language, v) })}</option>
        ))}
      </select>
      <label htmlFor="th">{t('settings.colours')}</label>
      <select id="th" value={prefs.theme} onChange={(e) => change({ theme: e.target.value })}>
        <option value="default">{t('settings.themeDefault')}</option>
        <option value="high-contrast">{t('settings.themeHighContrast')}</option>
        <option value="dark">{t('settings.themeDark')}</option>
      </select>
      <label htmlFor="lg">{t('settings.language')}</label>
      <select id="lg" value={prefs.language} onChange={(e) => change({ language: e.target.value })}>
        <option value="en">{t('settings.langEn')}</option>
        <option value="ar">{t('settings.langAr')}</option>
      </select>
      <label className="check">
        <input type="checkbox" checked={prefs.reduceMotion} onChange={(e) => change({ reduceMotion: e.target.checked })} />
        {t('settings.reduceMotion')}
      </label>
    </>
  );
}
