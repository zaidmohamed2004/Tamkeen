// MongoDB store (Main Database or Sensitive Store). Same interface as memoryStore.js.
// Transactions need a replica set: Atlas always is one, and docker compose starts mongo with --replSet.
import { MongoClient } from 'mongodb';

function wrap(col, session) {
  const o = session ? { session } : {};
  return {
    insertOne: (doc) => col.insertOne(doc, o),
    insertMany: (docs) => col.insertMany(docs, o),
    findOne: (filter, opts = {}) => col.findOne(filter, { ...opts, ...o }),
    find: (filter = {}, { sort, skip, limit } = {}) => {
      let cur = col.find(filter, o);
      if (sort) cur = cur.sort(sort);
      if (skip) cur = cur.skip(skip);
      if (limit) cur = cur.limit(limit);
      return cur.toArray();
    },
    countDocuments: (filter = {}) => col.countDocuments(filter, o),
    updateOne: async (filter, update, opts = {}) => {
      const r = await col.updateOne(filter, update, { ...opts, ...o });
      return r.upsertedCount
        ? { matchedCount: r.matchedCount, modifiedCount: r.modifiedCount, upsertedCount: r.upsertedCount }
        : { matchedCount: r.matchedCount, modifiedCount: r.modifiedCount };
    },
    deleteOne: (filter) => col.deleteOne(filter, o),
    deleteMany: (filter = {}) => col.deleteMany(filter, o),
  };
}

export async function createMongoStore(url, dbName) {
  const client = new MongoClient(url, { maxPoolSize: 20, serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db(dbName);
  const store = {
    kind: 'mongo',
    name: dbName,
    collection: (c) => wrap(db.collection(c)),
    async createIndex(c, keys, opts = {}) { await db.collection(c).createIndex(keys, opts); },
    async withTransaction(fn) {
      const session = client.startSession();
      try {
        let result;
        await session.withTransaction(async () => {
          result = await fn({ collection: (c) => wrap(db.collection(c), session) });
        });
        return result;
      } finally {
        await session.endSession();
      }
    },
    async ping() { await db.command({ ping: 1 }); return true; },
    async close() { await client.close(); },
    async dropAll() { await db.dropDatabase(); },
  };
  return store;
}
