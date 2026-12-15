// Rate Limiter (first filter). Fixed one-minute windows per user, or per IP for anonymous calls.
// Used instead of a CAPTCHA, which would lock out screen-reader users (QAS-1).
import { problems } from '../shared/problem.js';

export function createRateLimiter({ perUser = 120, perIp = 300, windowMs = 60_000 } = {}) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return function rateLimiter(req, _res, next) {
    // The user id is not known yet (Auth Guard runs next), so we key by the token itself.
    const auth = req.get('authorization');
    const key = auth ? `t:${auth.slice(-32)}` : `ip:${req.ip}`;
    const limit = auth ? perUser : perIp;
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    if (n > limit) return next(problems.rateLimited(Math.ceil(windowMs / 1000)));
    next();
  };
}
