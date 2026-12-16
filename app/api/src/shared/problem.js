// Problem Handler: every error leaves the API as RFC 9457 application/problem+json.
// `title` is short and plain so a screen reader can read it as is.
import { cairoTime } from './ids.js';
const BASE = 'https://daleelna.example/problems/';

export class Problem extends Error {
  constructor(status, type, title, extra = {}) {
    super(title);
    this.status = status;
    this.type = BASE + type;
    this.title = title;
    this.extra = extra;
  }
}

export const problems = {
  validation: (errors, title = 'Some fields need fixing') => new Problem(400, 'validation-failed', title, { errors }),
  unauthenticated: () => new Problem(401, 'unauthenticated', 'Please sign in again'),
  forbiddenRole: () => new Problem(403, 'forbidden-role', 'Your role cannot do this'),
  forbiddenTenant: () => new Problem(403, 'forbidden-tenant', "You cannot access this company's data"),
  notFound: (what = 'This item') => new Problem(404, 'not-found', `${what} was not found`),
  conflict: (title) => new Problem(409, 'invalid-transition', title),
  idempotency: (title = 'This request is already being processed') => new Problem(409, 'idempotency-conflict', title),
  tooLarge: () => new Problem(413, 'payload-too-large', 'The file is larger than 2 MB'),
  feeText: (phrase) => new Problem(422, 'fee-text-found', "Jobs on Daleelna can't ask applicants for money", { detail: `We found "${phrase}" in the job. Please remove it.` }),
  confirmationMissing: () => new Problem(422, 'confirmation-missing', 'Please tick both confirmations before posting'),
  rateLimited: (retryAfter) => new Problem(429, 'rate-limited', 'Too many requests, please wait a moment', { retryAfter }),
  locked: (lockedUntil, retryAfter) => new Problem(423, 'account-locked', 'Your account is locked for a short time', {
    detail: `We locked your account because it tried to open another company's data several times. It unlocks at ${cairoTime(lockedUntil)} Cairo time.`,
    lockedUntil, retryAfter,
  }),
};

export function problemHandler(err, req, res, _next) {
  let p = err;
  if (!(err instanceof Problem)) {
    if (err?.type === 'entity.parse.failed') p = problems.validation([{ pointer: '', message: 'Body is not valid JSON' }]);
    else if (err?.type === 'entity.too.large') p = problems.tooLarge();
    else {
      req.log?.('error', err);
      p = new Problem(500, 'internal', 'Something went wrong on our side');
    }
  }
  if (p.extra?.retryAfter) res.set('Retry-After', String(p.extra.retryAfter));
  const { retryAfter, ...extra } = p.extra || {};
  res.status(p.status).type('application/problem+json').json({
    type: p.type, title: p.title, status: p.status, instance: req.originalUrl, traceId: req.traceId, ...extra,
  });
}

// Tiny validator: returns a list of {pointer, message} for missing or wrong fields.
export function check(body, rules) {
  const errors = [];
  for (const [field, rule] of Object.entries(rules)) {
    const v = body?.[field];
    if (v === undefined || v === null || v === '') {
      if (!rule.optional) errors.push({ pointer: `/${field}`, message: `${field} is required` });
      continue;
    }
    if (rule.type === 'array' && !Array.isArray(v)) errors.push({ pointer: `/${field}`, message: `${field} must be a list` });
    else if (rule.type && rule.type !== 'array' && typeof v !== rule.type) errors.push({ pointer: `/${field}`, message: `${field} must be a ${rule.type}` });
    else if (rule.enum && ![].concat(v).every((x) => rule.enum.includes(x))) errors.push({ pointer: `/${field}`, message: `${field} has a value we do not accept` });
    else if (rule.max && String(v).length > rule.max) errors.push({ pointer: `/${field}`, message: `${field} is too long` });
  }
  if (errors.length) throw problems.validation(errors);
}
