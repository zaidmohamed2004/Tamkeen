// Screen 3. Accessibility preferences, stored once on the server and applied on every screen.
import { useApp } from '../context.js';

export default function Settings() {
  const { api, prefs, setPrefs, announce } = useApp();
  async function change(patch) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    const r = await api.put('/me/preferences', next);
    announce(r.ok ? 'Saved.' : r.data?.title);
  }
  return (
    <>
      <h1>Accessibility</h1>
      <label htmlFor="ts">Text size</label>
      <select id="ts" value={prefs.textSize} onChange={(e) => change({ textSize: Number(e.target.value) })}>
        {[100, 125, 150, 175, 200].map((v) => <option key={v} value={v}>{v}%</option>)}
      </select>
      <label htmlFor="th">Colours</label>
      <select id="th" value={prefs.theme} onChange={(e) => change({ theme: e.target.value })}>
        <option value="default">Default</option><option value="high-contrast">High contrast</option><option value="dark">Dark</option>
      </select>
      <label htmlFor="lg">Language</label>
      <select id="lg" value={prefs.language} onChange={(e) => change({ language: e.target.value })}>
        <option value="en">English</option><option value="ar">العربية</option>
      </select>
      <label className="check"><input type="checkbox" checked={prefs.reduceMotion} onChange={(e) => change({ reduceMotion: e.target.checked })} />Reduce motion</label>
    </>
  );
}
