// Matching Module. Owns no data. Rule-based, explainable match % (ADR-007).
// Half the score is how many of the member's work needs the job supports, half is skill overlap.
const LABEL = {
  screen_reader_software: 'screen-reader software', step_free_access: 'step-free access', accessible_toilet: 'accessible toilet',
  written_instructions: 'written instructions', sign_language_interpreter: 'sign language interpreter', captioned_meetings: 'captioned meetings',
  flexible_hours: 'flexible hours', remote_work: 'remote work', quiet_space: 'a quiet space', job_coach_support: 'job coach support',
};

export function score(profile, job) {
  const needs = profile?.workNeeds || [];
  const skills = (profile?.skills || []).map((s) => s.toLowerCase());
  const req = (job.requiredSkills || []).map((s) => s.toLowerCase());
  const covered = needs.filter((n) => job.accommodations.includes(n));
  const matched = req.filter((s) => skills.includes(s));
  const needPart = needs.length ? covered.length / needs.length : 1;
  const skillPart = req.length ? matched.length / req.length : 1;
  const reasons = [];
  if (covered.length) reasons.push(`offers ${covered.map((n) => LABEL[n]).join(', ')}`);
  if (needs.length > covered.length) reasons.push(`does not list ${needs.filter((n) => !covered.includes(n)).map((n) => LABEL[n]).join(', ')}`);
  if (req.length) reasons.push(`matches ${matched.length} of ${req.length} skills`);
  return { score: Math.round(100 * (needPart + skillPart) / 2), reasons };
}

export function createMatchingModule({ profiles, jobs }) {
  const service = {
    score,
    async scoreFor(uid, job) { return score(await profiles.getProfile(uid), job); },
    async topMatches(uid, n = 3) {
      const p = await profiles.getProfile(uid);
      const open = await jobs.findOpen(200);
      return open.map((j) => ({ job: j, match: score(p, j) }))
        .sort((a, b) => b.match.score - a.match.score).slice(0, n);
    },
  };
  return { name: 'matching', service, router: null, indexes: [] };
}
