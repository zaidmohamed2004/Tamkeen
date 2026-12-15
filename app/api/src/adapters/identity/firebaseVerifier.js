// Verifies Firebase Authentication ID tokens with Google's public keys (ADR-002).
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export function createFirebaseVerifier(projectId) {
  const jwks = createRemoteJWKSet(new URL(JWKS_URL));
  return {
    mode: 'firebase',
    async verify(token) {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: `https://securetoken.google.com/${projectId}`,
        audience: projectId,
      });
      return { uid: payload.sub, email: payload.email };
    },
  };
}
