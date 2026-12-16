// Loads the Ed25519 key that signs compliance reports (ADR-016).
// The key comes from REPORT_SIGNING_KEY (PKCS8 PEM) and its id from REPORT_SIGNING_KID.
// Without a key we make a temporary one in development and warn; in production we refuse to start.
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes } from 'node:crypto';
import { exportJWK } from 'jose';

export async function loadReportKey(config, log = () => {}) {
  let privateKey;
  let kid = config.reportSigningKid || '';
  if (config.reportSigningKey) {
    privateKey = createPrivateKey(config.reportSigningKey);
    if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('REPORT_SIGNING_KEY must be an Ed25519 private key in PKCS8 PEM');
    if (!kid) throw new Error('REPORT_SIGNING_KID must be set together with REPORT_SIGNING_KEY');
  } else if (config.nodeEnv === 'production') {
    throw new Error('REPORT_SIGNING_KEY and REPORT_SIGNING_KID must be set in production (ADR-016)');
  } else {
    privateKey = generateKeyPairSync('ed25519').privateKey;
    kid ||= `dev-${randomBytes(4).toString('hex')}`;
    log('warn', `REPORT_SIGNING_KEY is not set, so reports are signed with a temporary key (kid ${kid}) that changes on every restart`);
  }
  // Only the public half is published, as a JWKS at GET /v1/.well-known/report-keys.
  const publicJwk = { ...(await exportJWK(createPublicKey(privateKey))), kid, alg: 'EdDSA', use: 'sig' };
  return { kid, privateKey, jwks: { keys: [publicJwk] } };
}
