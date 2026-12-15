// Accounts Module. Owns: users. Users, roles and accessibility preferences.
import { Router } from 'express';
import { check } from '../../shared/problem.js';

export function createAccountsModule({ store, isVerified = async () => false }) {
  const users = () => store.collection('users');
  const service = {
    getUser: (uid) => users().findOne({ _id: uid }),
    listUsers: (uids) => users().find({ _id: { $in: uids } }),
    findByEmail: (email) => users().findOne({ email: String(email).toLowerCase() }),
    listByRole: (role) => users().find({ role }),
  };
  const router = Router();
  router.get('/me', async (req, res) => {
    const { _id, demo, ...u } = req.user;
    // Members see only whether they are verified. The card itself is never shown (FR-03).
    res.json({ uid: _id, ...u, ...(u.role === 'member' ? { verified: await isVerified(_id) } : {}) });
  });
  router.put('/me/preferences', async (req, res) => {
    check(req.body, {
      language: { enum: ['ar', 'en'] },
      textSize: { type: 'number', enum: [100, 125, 150, 175, 200] },
      theme: { enum: ['default', 'high-contrast', 'dark'] },
      reduceMotion: { type: 'boolean' },
    });
    const { language, textSize, theme, reduceMotion } = req.body;
    const preferences = { language, textSize, theme, reduceMotion };
    await users().updateOne({ _id: req.user._id }, { $set: { preferences } });
    res.json(preferences);
  });
  return { name: 'accounts', service, router, indexes: [] };
}
