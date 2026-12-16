// In-memory store with the same small interface as mongoStore.js.
// Used by the unit and integration tests and by `npm run dev` when no MONGO_URL is set.
// It supports only the query and update operators our modules use.
import { isDeepStrictEqual } from 'node:util';

const clone = (v) => (v === undefined ? v : structuredClone(v));

function getPath(doc, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), doc);
}

function matchValue(value, cond) {
  if (cond !== null && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
    return Object.entries(cond).every(([op, arg]) => {
      switch (op) {
        case '$in': return Array.isArray(value) ? value.some((v) => arg.includes(v)) : arg.includes(value);
        case '$nin': return Array.isArray(value) ? !value.some((v) => arg.includes(v)) : !arg.includes(value);
        case '$all': return Array.isArray(value) && arg.every((a) => value.includes(a));
        case '$ne': return Array.isArray(value) ? !value.includes(arg) : value !== arg;
        case '$gte': return (arg == null || value != null) && value >= arg;
        case '$gt': return (arg == null || value != null) && value > arg;
        case '$lte': return (arg == null || value != null) && value <= arg;
        case '$lt': return (arg == null || value != null) && value < arg;
        case '$exists': return (value !== undefined) === arg;
        case '$regex': return new RegExp(arg, cond.$options || '').test(value ?? '');
        case '$options': return true;
        default: throw new Error(`memoryStore: operator ${op} not supported`);
      }
    });
  }
  if (Array.isArray(value) && !Array.isArray(cond)) return value.includes(cond);
  return value === cond;
}

export function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, cond]) => {
    if (key === '$or') return cond.some((f) => matches(doc, f));
    if (key === '$and') return cond.every((f) => matches(doc, f));
    return matchValue(getPath(doc, key), cond);
  });
}

function applyUpdate(doc, update) {
  for (const [op, fields] of Object.entries(update)) {
    for (const [k, v] of Object.entries(fields)) {
      if (op === '$set') doc[k] = clone(v);
      else if (op === '$inc') doc[k] = (doc[k] || 0) + v;
      else if (op === '$push') (doc[k] ||= []).push(clone(v));
      else if (op === '$addToSet') { doc[k] ||= []; if (!doc[k].includes(v)) doc[k].push(clone(v)); }
      else if (op === '$unset') delete doc[k];
      else if (op === '$setOnInsert') { /* handled by upsert */ }
      else throw new Error(`memoryStore: update ${op} not supported`);
    }
  }
}

function duplicateKeyError(name, keys) {
  const e = new Error(`E11000 duplicate key error collection: ${name} index: ${keys.join('_')}`);
  e.code = 11000;
  return e;
}

class MemoryCollection {
  constructor(name, state) { this.name = name; this.state = state; }
  get docs() { return (this.state.data[this.name] ||= []); }
  get uniques() { return [['_id'], ...(this.state.unique[this.name] || [])]; }

  checkUnique(doc, ignore) {
    for (const keys of this.uniques) {
      const clash = this.docs.find((d) => d !== ignore && keys.every((k) => getPath(d, k) !== undefined && getPath(d, k) === getPath(doc, k)));
      if (clash) throw duplicateKeyError(this.name, keys);
    }
  }

  async insertOne(doc) {
    const d = clone(doc);
    this.checkUnique(d);
    this.docs.push(d);
    return { insertedId: d._id };
  }
  async insertMany(docs) { for (const d of docs) await this.insertOne(d); return { insertedCount: docs.length }; }
  async findOne(filter, opts = {}) { return clone((await this.find(filter, { ...opts, limit: 1 }))[0] ?? null); }
  async find(filter = {}, { sort, skip = 0, limit = 0 } = {}) {
    let out = this.docs.filter((d) => matches(d, filter));
    if (sort) {
      const [[field, dir]] = Object.entries(sort);
      out = [...out].sort((a, b) => (getPath(a, field) > getPath(b, field) ? dir : getPath(a, field) < getPath(b, field) ? -dir : 0));
    }
    out = out.slice(skip, limit ? skip + limit : undefined);
    return out.map(clone);
  }
  async countDocuments(filter = {}) { return this.docs.filter((d) => matches(d, filter)).length; }
  async updateOne(filter, update, { upsert = false } = {}) {
    const d = this.docs.find((x) => matches(x, filter));
    if (!d) {
      if (!upsert) return { matchedCount: 0, modifiedCount: 0 };
      const fresh = {};
      for (const [k, v] of Object.entries(filter)) if (!k.startsWith('$') && (typeof v !== 'object' || v === null)) fresh[k] = v;
      if (update.$setOnInsert) Object.assign(fresh, clone(update.$setOnInsert));
      applyUpdate(fresh, update);
      await this.insertOne(fresh);
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
    }
    const copy = clone(d);
    applyUpdate(copy, update);
    this.checkUnique(copy, d);
    const modified = isDeepStrictEqual(d, copy) ? 0 : 1;
    if (modified) {
      Object.keys(d).forEach((k) => delete d[k]);
      Object.assign(d, copy);
    }
    return { matchedCount: 1, modifiedCount: modified };
  }
  async deleteOne(filter) {
    const i = this.docs.findIndex((d) => matches(d, filter));
    if (i >= 0) this.docs.splice(i, 1);
    return { deletedCount: i >= 0 ? 1 : 0 };
  }
  async deleteMany(filter = {}) {
    const before = this.docs.length;
    this.state.data[this.name] = this.docs.filter((d) => !matches(d, filter));
    return { deletedCount: before - this.docs.length };
  }
}

export function createMemoryStore(name = 'memory') {
  const state = { data: {}, unique: {} };
  let txChain = Promise.resolve();
  const store = {
    kind: 'memory',
    name,
    collection: (c) => new MemoryCollection(c, state),
    async createIndex(c, keys, { unique = false } = {}) {
      if (unique) (state.unique[c] ||= []).push(Object.keys(keys));
    },
    // Transactions run one at a time and roll back on error, like a session on a replica set.
    async withTransaction(fn) {
      const run = async () => {
        const snapshot = structuredClone(state.data);
        try { return await fn(store); } catch (e) { state.data = snapshot; throw e; }
      };
      const result = txChain.then(run, run);
      txChain = result.catch(() => {});
      return result;
    },
    async ping() { return true; },
    async close() {},
    async dropAll() { state.data = {}; },
  };
  return store;
}
