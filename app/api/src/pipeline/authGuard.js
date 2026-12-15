// Auth Guard (second filter). Verifies the bearer token through the identity adapter
// and loads the user's role and company from our own users collection.
import { problems } from '../shared/problem.js';

export function createAuthGuard({ identity, loadUser }) {
  return async function authGuard(req, _res, next) {
    const h = req.get('authorization');
    if (!h) return next(); // anonymous; the Access Policy decides if that is allowed
    try {
      const { uid } = await identity.verify(h.replace(/^Bearer\s+/i, ''));
      const user = await loadUser(uid);
      if (!user) return next(problems.unauthenticated());
      req.user = user;
      next();
    } catch {
      next(problems.unauthenticated());
    }
  };
}
