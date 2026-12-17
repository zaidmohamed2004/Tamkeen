import { createDevIdentity } from '../adapters/identity/devTokens.js';
import { createFirebaseVerifier } from '../adapters/identity/firebaseVerifier.js';
import { createLogMailer, createBrevoMailer, createMailpitMailer } from '../adapters/mail/mailers.js';

export function pickIdentity(config) {
  return config.authMode === 'firebase' ? createFirebaseVerifier(config.firebaseProjectId) : createDevIdentity(config.devAuthSecret);
}
export function pickMailer(config, log) {
  if (config.mailMode === 'brevo') return createBrevoMailer(config.brevoApiKey, { name: 'Daleelna Careers', email: config.mailFrom });
  if (config.mailMode === 'mailpit') return createMailpitMailer(config.mailpitUrl);
  return createLogMailer(log);
}
