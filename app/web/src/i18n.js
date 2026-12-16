import en from './locales/en.json' with { type: 'json' };
import ar from './locales/ar.json' with { type: 'json' };

export const LOCALES = { en, ar };

export const T = {
  en: {
    home: en['nav.home'], network: en['nav.network'], jobs: en['nav.jobs'],
    applications: en['nav.applications'], profile: en['nav.profile'], settings: en['nav.settings'],
    dashboard: en['nav.dashboard'], quotaRules: en['nav.quotaRules'], post: en['nav.post'],
    verify: en['nav.verify'], signout: en['nav.signout'], skip: en['nav.skip'],
  },
  ar: {
    home: ar['nav.home'], network: ar['nav.network'], jobs: ar['nav.jobs'],
    applications: ar['nav.applications'], profile: ar['nav.profile'], settings: ar['nav.settings'],
    dashboard: ar['nav.dashboard'], quotaRules: ar['nav.quotaRules'], post: ar['nav.post'],
    verify: ar['nav.verify'], signout: ar['nav.signout'], skip: ar['nav.skip'],
  },
};

export const MENUS = {
  member: ['home', 'network', 'jobs', 'applications', 'profile', 'settings'],
  hr: ['dashboard', 'post', 'jobs', 'settings'],
  verifier: ['verify', 'settings'],
  admin: ['dashboard', 'quotaRules', 'settings'],
};

export const NEEDS = {
  screen_reader_software: en['needs.screen_reader_software'],
  step_free_access: en['needs.step_free_access'],
  accessible_toilet: en['needs.accessible_toilet'],
  written_instructions: en['needs.written_instructions'],
  sign_language_interpreter: en['needs.sign_language_interpreter'],
  captioned_meetings: en['needs.captioned_meetings'],
  flexible_hours: en['needs.flexible_hours'],
  remote_work: en['needs.remote_work'],
  quiet_space: en['needs.quiet_space'],
  job_coach_support: en['needs.job_coach_support'],
};

export const NEED_KEYS = Object.keys(NEEDS);

export function translate(language, key, vars = {}) {
  const dict = LOCALES[language] || LOCALES.en;
  let text = dict[key] ?? LOCALES.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

export function createTranslator(language) {
  const fn = (key, vars) => translate(language, key, vars);
  return Object.assign(fn, T[language] || T.en);
}

export function formatNumber(language, value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  return new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-US').format(num);
}

export function formatDate(language, isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.valueOf())) return isoDate;
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(d);
}
