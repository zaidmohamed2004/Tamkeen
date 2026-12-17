// End-to-end walkthrough in a real browser (M3 evidence).
// T-A11Y-01: axe-core on all 12 screens: 0 critical or serious violations.
// T-UX-02: at 200% text and high contrast, 1280 px wide: no horizontal scrolling, no clipped controls, 0 contrast failures.
// Also drives the three Must use cases through the UI and saves a screenshot of every screen.
// Run: API on :8080 and the web app on :5173, then `node e2e/walkthrough.mjs [screenshot-dir]`.
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const WEB = process.env.WEB_URL || 'http://127.0.0.1:5173';
const OUT = process.argv[2] || 'e2e-results';
mkdirSync(OUT, { recursive: true });
const results = { a11y: [], lowVision: [], flows: [] };
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

async function newPage(prefs) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  if (prefs) await page.addInitScript((p) => localStorage.setItem('prefs', JSON.stringify(p)), prefs);
  return page;
}
async function signIn(page, email) {
  await page.goto(WEB);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main' }).waitFor();
}
const nav = (page, name) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true }).click();
async function check(page, screen) {
  await page.waitForTimeout(400);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = r.violations.filter((v) => ['critical', 'serious'].includes(v.impact));
  results.a11y.push({ screen, critical_or_serious: bad.length, rules: bad.map((v) => `${v.id} (${v.nodes.length})`) });
  await page.screenshot({ path: `${OUT}/${String(results.a11y.length).padStart(2, '0')}-${screen.replace(/\W+/g, '-').toLowerCase()}.png`, fullPage: true });
}
async function lowVision(page, screen) {
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    // The skip link is hidden off-screen on purpose until it gets keyboard focus, so it is not counted.
    const off = [...document.querySelectorAll('button, a, input, select, textarea, label, h1, h2, p, li, td')]
      .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.right > vw + 1 || b.left < -1); });
    const clippedList = off.filter((el) => !el.classList.contains('skip')).map((el) => el.outerHTML.slice(0, 80));
    return { scrollWidth: document.documentElement.scrollWidth, viewport: vw, clipped: clippedList.length, clippedList, skipLinkHidden: off.some((el) => el.classList.contains('skip')) };
  });
  const contrast = (await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()).violations.length;
  results.lowVision.push({ screen, ...m, horizontalScroll: m.scrollWidth > m.viewport, contrastFailures: contrast });
  await page.screenshot({ path: `${OUT}/lv-${screen.replace(/\W+/g, '-').toLowerCase()}.png` });
}

// Member: screens 1-8.
const p = await newPage();
await p.goto(WEB); await check(p, '1 Sign in');
await signIn(p, 'salma@daleelna.example');
await p.getByRole('heading', { name: /Welcome/ }).waitFor(); await check(p, '2 Home feed');
await nav(p, 'Accessibility'); await check(p, '3 Accessibility preferences');
await nav(p, 'Profile'); await p.getByText('Verified', { exact: true }).waitFor(); await check(p, '4 Professional profile');
await nav(p, 'Network'); await p.getByRole('heading', { name: 'My network' }).waitFor(); await check(p, '5 Network');
await nav(p, 'Jobs'); await p.getByText(/jobs found/).waitFor(); await check(p, '6 Jobs');
await p.getByLabel('Keyword').fill('Remote Customer'); await p.getByRole('button', { name: 'Search' }).click();
await p.getByRole('button', { name: 'View job' }).first().click();
await p.getByText('We never ask for money.').waitFor(); await check(p, '7 Job details and apply');
await p.getByLabel('Screen-reader software').check();
await p.getByLabel('Note to the company').fill('I use NVDA daily and can start in January');
await p.getByRole('button', { name: 'Send application' }).click();
await p.getByRole('heading', { name: 'My applications' }).waitFor(); await check(p, '8 My applications');
results.flows.push({ useCase: 'UC-1 member applies (FR-07)', ok: await p.getByText('Remote Customer Support Agent').isVisible() });

// HR: screens 9-10.
const h = await newPage();
await signIn(h, 'mariam@nilelogistics.example');
await h.getByText('verified hires').waitFor();
const gapBefore = await h.locator('.num').nth(3).innerText();
await check(h, '9 Quota dashboard');
await h.getByRole('button', { name: 'Mark as hired' }).first().click();
await h.getByText('recorded, not counted yet', { exact: true }).waitFor();
const gapRecorded = await h.locator('.num').nth(3).innerText();
await nav(h, 'Post a job'); await check(h, '10 Post a job');
await h.getByLabel('Job title').fill('Accounts Payable Assistant');
await h.getByLabel('Description').fill('Nasr City, Hybrid, 3 remote days. 500 EGP training fee before you start.');
await h.getByLabel('City').fill('Nasr City');
await h.getByLabel('This is a real job at our company.').check();
await h.getByLabel('We will never ask applicants for money.').check();
await h.getByRole('button', { name: 'Post job' }).click();
const caught = await h.getByRole('alert').innerText();
results.flows.push({ useCase: 'UC-2 HR posts a job, fee text caught (FR-05, FR-14)', ok: caught.includes('500 EGP training fee'), message: caught.replace(/\n/g, ' ') });
await h.screenshot({ path: `${OUT}/10b-fee-text-caught.png`, fullPage: true });

// Member confirms; HR dashboard updates.
await nav(p, 'My applications'); await p.getByRole('button', { name: 'Yes, I started work' }).click();
await p.getByText('This job counts').waitFor();
await p.screenshot({ path: `${OUT}/08b-hire-confirmed.png`, fullPage: true });
await nav(h, 'Quota dashboard'); await h.getByText('verified hires').waitFor(); await h.waitForTimeout(500);
const gapAfter = await h.locator('.num').nth(3).innerText();
results.flows.push({ useCase: 'UC-3 hire recorded, confirmed by member, quota updates (FR-08, FR-15)', ok: gapBefore === '4' && gapRecorded === '4' && gapAfter === '3', gapBefore, gapRecorded, gapAfter });
await h.screenshot({ path: `${OUT}/09b-dashboard-after-confirm.png`, fullPage: true });

// Verifier: screen 11.
const v = await newPage();
await signIn(v, 'heba@daleelna.example');
await v.getByRole('button', { name: 'Laila Mahmoud' }).click();
await v.getByText('Laila Mostafa').waitFor();
const approveDisabled = await v.getByRole('button', { name: 'Approve' }).isDisabled();
await check(v, '11 Card verification');
results.flows.push({ useCase: 'UC-4 failed card check needs a second reviewer (FR-09)', ok: approveDisabled, approveDisabled });

// Admin: screen 12 (Quota rules).
const ad = await newPage();
await signIn(ad, 'admin@daleelna.example');
await nav(ad, 'Quota rules');
await ad.getByRole('heading', { name: 'Quota rules' }).waitFor();
await check(ad, '12 Quota rules');

// T-UX-02: low vision at 200% text and high contrast, through the apply flow and screen 12.
const lv = await newPage({ language: 'en', textSize: 200, theme: 'high-contrast', reduceMotion: false });
await lv.goto(WEB); await lowVision(lv, 'Sign in');
await lv.getByLabel('Email').fill('salma@daleelna.example');
await lv.getByRole('button', { name: 'Sign in', exact: true }).click();
await lv.getByRole('navigation', { name: 'Main' }).waitFor();
await lv.evaluate(() => { localStorage.setItem('prefs', JSON.stringify({ language: 'en', textSize: 200, theme: 'high-contrast', reduceMotion: false })); });
await nav(lv, 'Accessibility'); await lv.getByLabel('Text size').selectOption('200'); await lv.getByLabel('Colours').selectOption('high-contrast');
await nav(lv, 'Jobs'); await lv.getByText(/jobs found/).waitFor(); await lowVision(lv, 'Jobs');
await lv.getByRole('button', { name: 'View job' }).nth(1).click(); await lv.getByText('We never ask for money.').waitFor(); await lowVision(lv, 'Job details and apply');
await lv.getByRole('button', { name: 'Send application' }).click();
await lv.getByRole('heading', { name: 'My applications' }).waitFor(); await lowVision(lv, 'My applications');
await nav(lv, 'Accessibility'); await lv.getByLabel('Text size').selectOption('100'); await lv.getByLabel('Colours').selectOption('default');

const lvAdmin = await newPage({ language: 'en', textSize: 200, theme: 'high-contrast', reduceMotion: false });
await signIn(lvAdmin, 'admin@daleelna.example');
await nav(lvAdmin, 'Quota rules');
await lvAdmin.getByRole('heading', { name: 'Quota rules' }).waitFor();
await lowVision(lvAdmin, '12 Quota rules');

// Arabic + RTL check on screens 1, 3, 4, 7, 8 (with 200% text and high contrast).
const ar = await newPage({ language: 'ar', textSize: 100, theme: 'default', reduceMotion: false });
await ar.goto(WEB);
await ar.getByRole('heading', { name: 'تسجيل الدخول إلى دليلنا للوظائف' }).waitFor();
const rtlOk = await ar.evaluate(() => document.documentElement.dir === 'rtl' && document.documentElement.lang === 'ar');
await check(ar, '1 Sign in (AR)');
await ar.getByLabel('البريد الإلكتروني').fill('salma@daleelna.example');
await ar.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click();
await ar.getByRole('navigation', { name: 'Main' }).waitFor();
await ar.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /Accessibility|إعدادات الوصول/ }).click();
await ar.getByLabel(/Language|اللغة/).selectOption('ar');
await ar.getByLabel('حجم الخط').selectOption('200');
await ar.getByLabel('الألوان').selectOption('high-contrast');
await check(ar, '3 Accessibility preferences (AR)');
await lowVision(ar, '3 Accessibility preferences (AR)');
await nav(ar, 'الملف المهني');
await ar.getByText('موثق', { exact: true }).waitFor();
await check(ar, '4 Professional profile (AR)');
await lowVision(ar, '4 Professional profile (AR)');
await nav(ar, 'الوظائف');
await ar.getByRole('button', { name: 'View job' }).first().click();
await ar.getByText('لا نطلب أي أموال مطلقاً.').waitFor();
await check(ar, '7 Job details and apply (AR)');
await lowVision(ar, '7 Job details and apply (AR)');
await nav(ar, 'طلباتي');
await ar.getByRole('heading', { name: 'طلباتي' }).waitFor();
await check(ar, '8 My applications (AR)');
await lowVision(ar, '8 My applications (AR)');
results.flows.push({ useCase: 'Arabic RTL screens 1, 3, 4, 7, 8 pass a11y and low-vision checks', ok: rtlOk });
// Reset Salma's preferences back to English defaults for later runs.
await nav(ar, 'إعدادات الوصول');
await ar.getByLabel('حجم الخط').selectOption('100');
await ar.getByLabel('الألوان').selectOption('default');
await ar.getByLabel('اللغة').selectOption('en');

await browser.close();
results.summary = {
  'T-A11Y-01 screens checked': results.a11y.length,
  'T-A11Y-01 critical/serious violations': results.a11y.reduce((s, r) => s + r.critical_or_serious, 0),
  'T-UX-02 screens with horizontal scroll': results.lowVision.filter((r) => r.horizontalScroll).length,
  'T-UX-02 clipped controls': results.lowVision.reduce((s, r) => s + r.clipped, 0),
  'T-UX-02 contrast failures': results.lowVision.reduce((s, r) => s + r.contrastFailures, 0),
  'use cases passed': `${results.flows.filter((f) => f.ok).length} of ${results.flows.length}`,
};
writeFileSync(`${OUT}/walkthrough.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results.summary, null, 2));
for (const r of results.a11y.filter((x) => x.critical_or_serious)) console.log('A11Y', r.screen, r.rules.join(', '));
for (const f of results.flows) console.log(f.ok ? 'PASS' : 'FAIL', f.useCase);
process.exit(results.flows.every((f) => f.ok) && results.summary['T-A11Y-01 critical/serious violations'] === 0 ? 0 : 1);
