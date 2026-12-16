// Composition root of the Daleelna API (modular monolith, ADR-001).
// The only file that knows every module. Modules get their collaborators passed in and
// never import each other; only the Consent Module is given the Sensitive Store (vault).
import express, { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { createEventBus } from './shared/eventBus.js';
import { createSearchCache } from './shared/searchCache.js';
import { problemHandler, problems } from './shared/problem.js';
import { createRateLimiter } from './pipeline/rateLimiter.js';
import { createAuthGuard } from './pipeline/authGuard.js';
import { createAccessPolicy } from './pipeline/accessPolicy.js';
import { createIdempotencyFilter } from './pipeline/idempotencyFilter.js';
import { POLICY } from './policy.js';
import { loadReportKey } from './infra/reportKeys.js';
import { createAccountsModule } from './modules/accounts/index.js';
import { createProfilesModule } from './modules/profiles/index.js';
import { createCompaniesModule } from './modules/companies/index.js';
import { createJobsModule } from './modules/jobs/index.js';
import { findFeeText } from './modules/jobs/index.js';
import { createMatchingModule } from './modules/matching/index.js';
import { createNetworkModule } from './modules/network/index.js';
import { createConsentModule } from './modules/consent/index.js';
import { createVerificationModule } from './modules/verification/index.js';
import { createApplicationsModule } from './modules/applications/index.js';
import { createQuotaModule } from './modules/quota/index.js';
import { createNotificationsModule } from './modules/notifications/index.js';
import { createAuditModule } from './modules/audit/index.js';

export async function createApp({ store, vault, identity, mailer, config, log = () => {} }) {
  const bus = createEventBus(log);
  const cache = createSearchCache({ ttlMs: 60_000, max: 500 });
  const reportKey = await loadReportKey(config, log); // refuses to start in production without a key (ADR-016)

  const audit = createAuditModule({ store, bus, clock: config.clock }); // config.clock: fake clock in tests only
  const consent = createConsentModule({ vault, key: config.vaultKey, keys: config.vaultKeys, activeKeyId: config.vaultActiveKeyId, bus });
  const accounts = createAccountsModule({ store, isVerified: consent.service.isVerifiedPwd });
  const profiles = createProfilesModule({ store });
  const companies = createCompaniesModule({ store });
  const jobs = createJobsModule({ store, cache, companies: companies.service, bus, audit: audit.service });
  const matching = createMatchingModule({ profiles: profiles.service, jobs: jobs.service });
  const feePhrases = async () => (await store.collection('fee_phrases').find({})).map((p) => p.phrase);
  const network = createNetworkModule({ store, accounts: accounts.service, profiles: profiles.service, matching: matching.service, findFeeText, feePhrases });
  const verification = createVerificationModule({ store, consent: consent.service, accounts: accounts.service, audit: audit.service });
  const applications = createApplicationsModule({ store, jobs: jobs.service, profiles: profiles.service, consent: consent.service, bus, faultDelayMs: config.faultDelayAfterCommitMs });
  const quota = createQuotaModule({ store, companies: companies.service, accounts: accounts.service, consent: consent.service, bus, reportKey });
  const notifications = createNotificationsModule({ store, accounts: accounts.service, mailer, audit: audit.service, log, clock: config.clock });

  // Publish-subscribe wiring (broker topology).
  bus.subscribe('employee.hired', 'quota', quota.handlers.onHired);
  bus.subscribe('hire.confirmed', 'quota', quota.handlers.onConfirmed);
  bus.subscribe('*', 'audit', audit.service.onEvent);
  bus.subscribe('*', 'notifications', () => notifications.service.dispatch());

  const modules = [audit, accounts, profiles, companies, consent, jobs, matching, network, verification, applications, quota, notifications];
  await store.createIndex('idempotency_keys', { createdAt: 1 }, store.kind === 'mongo' ? { expireAfterSeconds: 86400 } : {});
  for (const m of modules) for (const [c, keys, opts] of m.indexes || []) await store.createIndex(c, keys, opts);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    req.traceId = req.get('x-trace-id') || randomUUID().slice(0, 8);
    req.log = log;
    res.set('Access-Control-Allow-Origin', config.corsOrigin);
    res.set('Access-Control-Allow-Headers', 'authorization, content-type, idempotency-key, x-trace-id');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.set('Access-Control-Expose-Headers', 'Idempotent-Replayed, Retry-After, Content-Disposition, Report-Signature');
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });
  app.use(express.json({ limit: '3mb' }));

  // Request pipeline, every request in this order (pipes and filters).
  const v1 = Router();
  v1.use(createRateLimiter({ perUser: config.rateLimitPerMin, perIp: config.anonRateLimitPerMin }));
  v1.use(createAuthGuard({ identity, loadUser: accounts.service.getUser }));
  v1.use(createAccessPolicy(POLICY, {
    onDenied: async (req, d) => {
      await audit.service.record({ kind: d.kind, companyId: d.targetCompanyId || null, actor: req.user?._id || 'anonymous', summary: `${req.method} ${req.originalUrl} by ${req.user?.name || 'anonymous'} (${req.user?.companyName || 'no company'})` });
      if (d.kind === 'CROSS_TENANT_BLOCKED' && req.user) await audit.service.lockIfRepeated(req.user);
    },
    isLocked: audit.service.isLocked,
  }));
  v1.use(createIdempotencyFilter({ store }));
  v1.use((req, _res, next) => { req.match = matching.service.scoreFor; next(); });

  v1.get('/health', async (_req, res) => { await store.ping(); res.json({ status: 'ok', version: '1.0.0', store: store.kind }); });
  if (identity.mode === 'dev') {
    v1.get('/dev/accounts', async (_req, res) => {
      const list = await store.collection('users').find({ demo: true });
      res.json(list.map((u) => ({ email: u.email, name: u.name, role: u.role, companyName: u.companyName || null })));
    });
    v1.post('/dev/token', async (req, res) => {
      const u = await accounts.service.findByEmail(req.body?.email || '');
      if (!u) throw problems.unauthenticated();
      res.json({ token: await identity.issue(u._id), uid: u._id, role: u.role });
    });
  }
  for (const m of modules) if (m.router) v1.use(m.router);
  app.use('/v1', v1);
  app.use((req, _res, next) => next(problems.notFound('This address')));
  app.use(problemHandler);

  const timer = setInterval(() => notifications.service.dispatch().catch(() => {}), 5000);
  timer.unref();
  return { app, bus, cache, services: { quota: quota.service, consent: consent.service, notifications: notifications.service, audit: audit.service }, stop: () => clearInterval(timer) };
}
