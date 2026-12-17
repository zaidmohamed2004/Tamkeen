// All settings come from environment variables (Render secrets in production, docker compose locally).
const env = process.env;
const vaultKeys = env.VAULT_KEYS ? JSON.parse(env.VAULT_KEYS) : {};
export const config = {
  port: Number(env.PORT || 8080),
  mongoUrl: env.MONGO_URL || '',                 // empty = in-memory store
  mainDb: env.MAIN_DB || 'daleelna',
  vaultUrl: env.VAULT_URL || env.MONGO_URL || '', // separate DB user in production
  vaultDb: env.VAULT_DB || 'daleelna_vault',
  vaultKey: env.VAULT_KEY || '0'.repeat(64),      // 32-byte hex key for AES-256-GCM; demo only
  vaultKeys,
  vaultActiveKeyId: env.VAULT_ACTIVE_KEY_ID || '',
  authMode: env.AUTH_MODE || 'dev',               // dev = local demo tokens, firebase = Firebase ID tokens
  devAuthSecret: env.DEV_AUTH_SECRET || 'daleelna-local-demo-secret-change-me',
  firebaseProjectId: env.FIREBASE_PROJECT_ID || '',
  mailMode: env.MAIL_MODE || 'log',               // log | brevo | mailpit
  brevoApiKey: env.BREVO_API_KEY || '',
  mailFrom: env.MAIL_FROM || 'no-reply@daleelna.example', // Brevo only sends from a sender verified in Brevo
  mailpitUrl: env.MAILPIT_URL || 'http://mailpit:8025',
  corsOrigin: env.CORS_ORIGIN || '*',
  rateLimitPerMin: Number(env.RATE_LIMIT_PER_MIN || 120),
  anonRateLimitPerMin: Number(env.ANON_RATE_LIMIT_PER_MIN || 300),
  faultDelayAfterCommitMs: Number(env.FAULT_DELAY_AFTER_COMMIT_MS || 0), // fault-injection hook (M3 evidence only)
  seed: env.SEED !== 'false',
  nodeEnv: env.NODE_ENV || 'development',
  // Ed25519 key that signs compliance reports (ADR-016). PKCS8 PEM; "\n" is allowed for one-line values.
  reportSigningKey: (env.REPORT_SIGNING_KEY || '').replace(/\\n/g, '\n'),
  reportSigningKid: env.REPORT_SIGNING_KID || '',
};
