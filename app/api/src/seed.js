// Synthetic demo data only (C-B2): the people and numbers from the Daleelna Careers prototype video.
// Nile Logistics: 120 employees, 6 required, 2 verified, gap 4. After Salma confirms her hire, the gap is 3.
import { createConsentModule } from './modules/consent/index.js';
import { DEFAULT_FEE_PHRASES } from './modules/jobs/index.js';
import { createEventBus } from './shared/eventBus.js';

const pref = (o = {}) => ({ language: 'en', textSize: 100, theme: 'default', reduceMotion: false, ...o });
const C = { nile: 'c0000000000000000000nile', delta: 'c000000000000000000delta', cairo: 'c0000000000000000cairosf' };

export const DEMO = {
  member: 'salma@daleelna.example', hr: 'mariam@nilelogistics.example', otherHr: 'tamer@deltatextiles.example',
  verifier: 'heba@daleelna.example', verifier2: 'nadia@daleelna.example', admin: 'admin@daleelna.example',
  companies: C,
};

const users = [
  { _id: 'u_salma', email: DEMO.member, name: 'Salma Hassan', role: 'member', headline: 'Customer support, NVDA user', demo: true, preferences: pref() },
  { _id: 'u_mariam', email: DEMO.hr, name: 'Mariam Adel', role: 'hr', companyId: C.nile, companyName: 'Nile Logistics', demo: true, preferences: pref() },
  { _id: 'u_tamer', email: DEMO.otherHr, name: 'Tamer Fathy', role: 'hr', companyId: C.delta, companyName: 'Delta Textiles', demo: true, preferences: pref() },
  { _id: 'u_heba', email: DEMO.verifier, name: 'Heba Samir', role: 'verifier', demo: true, preferences: pref() },
  { _id: 'u_nadia', email: DEMO.verifier2, name: 'Nadia Kamal', role: 'verifier', demo: true, preferences: pref() },
  { _id: 'u_admin', email: DEMO.admin, name: 'Platform Admin', role: 'admin', demo: true, preferences: pref() },
  { _id: 'u_karim', email: 'karim@cairosoft.example', name: 'Karim Saad', role: 'member', headline: 'Accessibility lead at CairoSoft, mentor', preferences: pref() },
  { _id: 'u_omar', email: 'omar@daleelna.example', name: 'Omar Fawzy', role: 'member', headline: 'Senior accountant, mentor', preferences: pref() },
  { _id: 'u_nour', email: 'nour@daleelna.example', name: 'Nour El-Din Ali', role: 'member', headline: 'Warehouse coordinator at Nile Logistics', preferences: pref() },
  { _id: 'u_youssef', email: 'youssef@daleelna.example', name: 'Youssef Gamal', role: 'member', headline: 'Dispatcher at Nile Logistics', preferences: pref() },
  { _id: 'u_hana', email: 'hana@daleelna.example', name: 'Hana Mostafa', role: 'member', headline: 'Data entry', preferences: pref() },
  { _id: 'u_laila', email: 'laila@daleelna.example', name: 'Laila Mahmoud', role: 'member', headline: 'Receptionist', preferences: pref() },
];

const profiles = [
  { _id: 'u_salma', headline: 'Customer support, NVDA user', city: 'Cairo', skills: ['customer service', 'arabic', 'english', 'nvda', 'excel', 'data entry'], workNeeds: ['screen_reader_software', 'remote_work', 'written_instructions'], experience: [{ title: 'Call centre agent', years: 2 }] },
  { _id: 'u_laila', headline: 'Receptionist', city: 'Giza', skills: ['arabic', 'customer service'], workNeeds: ['step_free_access'], experience: [] },
  { _id: 'u_karim', headline: 'Accessibility lead at CairoSoft', city: 'Cairo', skills: ['wcag', 'nvda'], workNeeds: [], experience: [] },
  { _id: 'u_omar', headline: 'Senior accountant', city: 'Cairo', skills: ['accounting'], workNeeds: [], experience: [] },
  { _id: 'u_nour', headline: 'Warehouse coordinator', city: 'Cairo', skills: ['logistics'], workNeeds: ['step_free_access'], experience: [] },
  { _id: 'u_youssef', headline: 'Dispatcher', city: 'Cairo', skills: ['logistics'], workNeeds: ['captioned_meetings'], experience: [] },
  { _id: 'u_hana', headline: 'Data entry', city: 'Alexandria', skills: ['data entry'], workNeeds: ['quiet_space'], experience: [] },
];

const companies = [
  { _id: C.nile, name: 'Nile Logistics', headcount: 120, verified: true, firstJobPosted: true },
  { _id: C.delta, name: 'Delta Textiles', headcount: 80, verified: true, firstJobPosted: true },
  { _id: C.cairo, name: 'CairoSoft', headcount: 45, verified: true, firstJobPosted: true },
];

const job = (id, companyId, companyName, title, city, remote, accommodations, requiredSkills, daysAgo) => ({
  _id: id, companyId, companyName, title, description: `${title} at ${companyName}. We never ask applicants for money.`, city, remote, accommodations,
  requiredSkills, interviewFormats: ['written', 'video_captioned'], confirmations: { realJob: true, neverAskForMoney: true },
  status: 'open', postedAt: new Date(Date.UTC(2026, 11, 14) - daysAgo * 86400e3).toISOString(), reportCount: 0, reporters: [],
});

export const JOBS = {
  support: 'j00000000000000000support',
  dataEntry: 'j0000000000000000dataentry',
  tester: 'j0000000000000000a11ytest',
  delta: 'j0000000000000000deltaqc1',
};

const jobs = [
  job(JOBS.support, C.nile, 'Nile Logistics', 'Remote Customer Support Agent', 'Cairo', true, ['screen_reader_software', 'remote_work', 'written_instructions', 'flexible_hours'], ['customer service', 'arabic', 'english'], 1),
  job(JOBS.tester, C.cairo, 'CairoSoft', 'Junior Accessibility Tester', 'Cairo', true, ['screen_reader_software', 'remote_work', 'written_instructions'], ['nvda', 'english', 'wcag', 'manual testing', 'jira'], 2),
  job(JOBS.dataEntry, C.nile, 'Nile Logistics', 'Data Entry Specialist', 'Cairo', false, ['screen_reader_software', 'written_instructions', 'step_free_access'], ['data entry', 'excel', 'arabic', 'typing'], 3),
  job(JOBS.delta, C.delta, 'Delta Textiles', 'Quality Control Assistant', 'Mahalla', false, ['step_free_access', 'written_instructions'], ['quality control'], 4),
];

// Extra synthetic jobs so search and the load test work on a realistic amount of data.
const CITIES = ['Cairo', 'Giza', 'Alexandria', 'Mansoura', 'Tanta', 'Assiut'];
const TITLES = ['Accounts Assistant', 'Call Centre Agent', 'Graphic Designer', 'Junior Developer', 'Warehouse Clerk', 'HR Assistant', 'Translator', 'Sales Coordinator'];
const ACC = ['screen_reader_software', 'step_free_access', 'written_instructions', 'captioned_meetings', 'flexible_hours', 'remote_work', 'quiet_space', 'sign_language_interpreter'];
for (let i = 0; i < 300; i++) {
  const c = companies[i % 3];
  const acc = ACC.filter((_, k) => (i + k) % 3 === 0);
  jobs.push(job(`j${String(i).padStart(23, '0')}`, c._id, c.name, `${TITLES[i % TITLES.length]} ${i + 1}`, CITIES[i % CITIES.length], i % 4 === 0, acc, ['arabic', 'english', 'excel'].slice(0, 1 + (i % 3)), 5 + (i % 60)));
}

const employments = [
  { _id: 'e_nour', companyId: C.nile, uid: 'u_nour', name: 'Nour El-Din Ali', startDate: '2026-03-01', counts: true, reason: 'counts' },
  { _id: 'e_youssef', companyId: C.nile, uid: 'u_youssef', name: 'Youssef Gamal', startDate: '2026-06-15', counts: true, reason: 'counts' },
  { _id: 'e_hana', companyId: C.nile, uid: 'u_hana', name: 'Hana Mostafa', startDate: '2026-11-20', counts: false, reason: 'not_confirmed_by_employee' },
  { _id: 'e_laila', companyId: C.nile, uid: 'u_laila', name: 'Laila Mahmoud', startDate: '2026-10-01', counts: false, reason: 'card_not_verified' },
];

const connections = [
  { _id: 'k1', fromUid: 'u_nour', toUid: 'u_salma', kind: 'connection', state: 'connected', createdAt: '2026-11-01T10:00:00Z' },
  { _id: 'k2', fromUid: 'u_youssef', toUid: 'u_salma', kind: 'connection', state: 'invited', createdAt: '2026-12-10T10:00:00Z' },
  { _id: 'k3', fromUid: 'u_salma', toUid: 'u_karim', kind: 'mentorship', state: 'connected', createdAt: '2026-11-20T10:00:00Z' },
  { _id: 'k4', fromUid: 'u_omar', toUid: 'u_salma', kind: 'mentorship', state: 'invited', createdAt: '2026-12-12T10:00:00Z' },
];

const posts = [
  { _id: 'p1', authorUid: 'u_nour', authorName: 'Nour El-Din Ali', authorHeadline: 'Warehouse coordinator at Nile Logistics', authorRole: 'member', companyId: null, text: 'One year at Nile Logistics today. Step-free access made all the difference.', createdAt: '2026-12-13T09:00:00Z' },
  { _id: 'p2', authorUid: 'u_mariam', authorName: 'Mariam Adel', authorHeadline: 'HR at Nile Logistics', authorRole: 'hr', companyId: C.nile, text: 'We are hiring remote customer support agents. Screen-reader software provided.', createdAt: '2026-12-14T08:00:00Z' },
  { _id: 'p3', authorUid: 'u_karim', authorName: 'Karim Saad', authorHeadline: 'Accessibility lead at CairoSoft', authorRole: 'member', companyId: null, text: 'Free NVDA tips session on Thursday for anyone preparing for interviews.', createdAt: '2026-12-12T15:00:00Z' },
];

export async function seed({ store, vault, vaultKey, vaultKeys, vaultActiveKeyId, onlyIfEmpty = false, loadUsers = Number(process.env.SEED_LOAD_USERS || 0), log = () => {} }) {
  if (onlyIfEmpty && (await store.collection('users').countDocuments({})) > 0) return false;
  await store.collection('users').insertMany(users);
  await store.collection('profiles').insertMany(profiles);
  await store.collection('companies').insertMany(companies);
  await store.collection('company_members').insertMany([{ _id: 'cm1', companyId: C.nile, uid: 'u_mariam' }, { _id: 'cm2', companyId: C.delta, uid: 'u_tamer' }]);
  await store.collection('jobs').insertMany(jobs);
  await store.collection('fee_phrases').insertMany(DEFAULT_FEE_PHRASES.map((phrase, i) => ({ _id: `f${i}`, phrase })));
  await store.collection('quota_rules').insertOne({ _id: 'r1', version: 'EG-L10-2018-A22-v1', percent: 5, minHeadcount: 20, rounding: 'up', effectiveFrom: '2018-01-01', legalReference: 'Law 10/2018, Article 22', createdBy: 'u_admin' });
  await store.collection('employments').insertMany(employments);
  await store.collection('connections').insertMany(connections);
  await store.collection('posts').insertMany(posts);
  await store.collection('verification_requests').insertOne({ _id: 'vr_laila', uid: 'u_laila', memberName: 'Laila Mahmoud', kind: 'pwd', state: 'pending', checks: [{ name: 'name_matches_profile', passed: false }, { name: 'card_still_valid', passed: false }], reviewers: [], createdAt: '2026-12-11T10:00:00Z' });

  const consent = createConsentModule({ vault, key: vaultKey, keys: vaultKeys, activeKeyId: vaultActiveKeyId, bus: createEventBus() }).service;
  for (const uid of ['u_salma', 'u_nour', 'u_youssef', 'u_hana']) {
    await consent.giveConsent(uid, 'pwd_verification');
    await consent.recordResult(uid, true, `seed_${uid}`);
  }
  await consent.giveConsent('u_laila', 'pwd_verification');
  await consent.storeCard('u_laila', 'vr_laila', { nameOnCard: 'Laila Mostafa', cardNumber: 'ISC-11873-02', validUntil: '2025-08-31', fileBase64: '' });
  // Extra members for the k6 load test (QAS-6): one account per virtual user, so the per-user rate limit is realistic.
  if (loadUsers) {
    const extra = Array.from({ length: loadUsers }, (_, i) => ({ _id: `u_load${i}`, email: `load${i}@daleelna.example`, name: `Load User ${i}`, role: 'member', preferences: pref() }));
    await store.collection('users').insertMany(extra);
    await store.collection('profiles').insertMany(extra.map((u, i) => ({ _id: u._id, headline: 'Load test', city: CITIES[i % CITIES.length], skills: ['arabic', 'english'], workNeeds: [ACC[i % ACC.length]], experience: [] })));
  }
  log('info', `seeded ${users.length + loadUsers} users, ${jobs.length} jobs (synthetic data only)`);
  return true;
}
