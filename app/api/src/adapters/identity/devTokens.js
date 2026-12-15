// Local identity stand-in (ADR-011). Signs short-lived HS256 tokens for the demo accounts,
// so tests, load tests and `docker compose up` run with no internet account.
// Production uses firebaseVerifier.js behind the same verify() interface.
import { SignJWT, jwtVerify } from 'jose';

export function createDevIdentity(secret) {
  const key = new TextEncoder().encode(secret);
  return {
    mode: 'dev',
    async issue(uid, ttl = '8h') {
      return new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(uid)
        .setIssuer('daleelna-dev').setIssuedAt().setExpirationTime(ttl).sign(key);
    },
    async verify(token) {
      const { payload } = await jwtVerify(token, key, { issuer: 'daleelna-dev' });
      return { uid: payload.sub };
    },
  };
}
