// Access Policy (third filter). Deny by default: a route that is not in the policy table is refused.
// Company scoping uses the caller's companyId, never one from the request body (QAS-4).
// A locked account (too many cross-company attempts, QAS-4 "react") gets 423 on every request.
import { problems } from '../shared/problem.js';

function compile(path) {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  return { re, keys };
}

export function createAccessPolicy(table, { onDenied, isLocked = async () => null }) {
  const rules = table.map((r) => ({ ...r, ...compile(r.path) }));
  return async function accessPolicy(req, _res, next) {
    if (req.user) {
      const lock = await isLocked(req.user._id);
      if (lock) return next(problems.locked(lock.until, lock.retryAfter));
    }
    const path = req.baseUrl + req.path;
    const rule = rules.find((r) => r.method === req.method && r.re.test(path));
    if (!rule) return next(problems.notFound('This address'));
    const params = Object.fromEntries(rule.keys.map((k, i) => [k, decodeURIComponent(path.match(rule.re)[i + 1])]));
    if (rule.roles === 'public') return next();
    if (!req.user) return next(problems.unauthenticated());
    if (rule.roles !== 'any' && !rule.roles.includes(req.user.role)) {
      await onDenied(req, { kind: 'ROLE_DENIED' });
      return next(problems.forbiddenRole());
    }
    // Modules call this when the company comes from a stored record (a job or an application).
    req.assertCompany = async (companyId) => {
      if (req.user.role === 'admin') return;
      if (!companyId || companyId !== req.user.companyId) {
        await onDenied(req, { kind: 'CROSS_TENANT_BLOCKED', targetCompanyId: companyId });
        throw problems.forbiddenTenant();
      }
    };
    if (rule.tenant && params.companyId) {
      try { await req.assertCompany(params.companyId); } catch (e) { return next(e); }
    }
    next();
  };
}
