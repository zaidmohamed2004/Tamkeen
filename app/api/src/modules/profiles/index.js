// Profiles Module. Owns: profiles. Experience, skills and what helps the member work (never a diagnosis).
import { Router } from 'express';
import { check, problems } from '../../shared/problem.js';

export const WORK_NEEDS = ['screen_reader_software', 'step_free_access', 'accessible_toilet', 'written_instructions', 'sign_language_interpreter', 'captioned_meetings', 'flexible_hours', 'remote_work', 'quiet_space', 'job_coach_support'];

export function createProfilesModule({ store }) {
  const profiles = () => store.collection('profiles');
  const service = {
    getProfile: (uid) => profiles().findOne({ _id: uid }),
    async getSharedNeeds(uid, needs = []) {
      const p = await profiles().findOne({ _id: uid });
      return (p?.workNeeds || []).filter((n) => needs.includes(n));
    },
  };
  const router = Router();
  router.get('/profiles/me', async (req, res) => {
    const p = await service.getProfile(req.user._id);
    if (!p) throw problems.notFound('Your profile');
    res.json(p);
  });
  router.put('/profiles/me', async (req, res) => {
    check(req.body, { headline: { type: 'string', max: 120 }, city: { type: 'string' }, skills: { type: 'array' }, workNeeds: { type: 'array', enum: WORK_NEEDS }, experience: { type: 'array', optional: true } });
    const { headline, city, skills, workNeeds, experience = [] } = req.body;
    await profiles().updateOne({ _id: req.user._id }, { $set: { headline, city, skills, workNeeds, experience } }, { upsert: true });
    res.json(await service.getProfile(req.user._id));
  });
  return { name: 'profiles', service, router, indexes: [] };
}
