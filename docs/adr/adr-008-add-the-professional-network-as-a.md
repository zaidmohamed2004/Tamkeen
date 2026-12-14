# ADR-008: Add the professional network as a Network Module inside the monolith

In short: the professional network (feed, connections, mentors) is one more module inside the same API, with its own collections.

| Field | Content |
|---|---|
| ADR number & title | ADR-008: Add the professional network as a Network Module inside the monolith |
| Status | Accepted |
| Date & deciders | 2026-12-15; Zaid Mohamed Abdelrahman, Layal Ahmed Moussa, Mark Hany Elia, Sara Raef Abdelsalam, Youssef Sameh Elbendary |
| Context | Daleelna Careers is now a professional network as well as a job platform: a home feed with posts and matching jobs, invitations, connections and mentors (FR-15, FR-16). We still have one free instance that sleeps (ASR-5), Atlas Free with 100 ops/s (QAS-6), and five part-time students (C-O1). Posts are public to connections, so they must never carry disability data (QAS-3). |
| Alternatives considered | **1. Separate network service**<br>Pros: Feed load cannot slow job search.<br>Cons: Second cold start and second set of free hours; breaks the reasons we chose ADR-001.<br>**2. Third-party community tool embedded in the app**<br>Pros: No feed code to write.<br>Cons: Another sign-in, accessibility we do not control, member data on someone else's servers.<br>**3. Network Module in the monolith that owns posts, connections and mentorships; feed built on read, 20 posts a page**<br>Pros: Same deploy, same Access Policy and Rate Limiter; matching jobs come from the Matching Module through its interface.<br>Cons: The API does more work per request; a busy feed shares the same instance as job search. |
| Decision | We add a Network Module to the Daleelna API. It owns posts, connections and mentorships. The feed is built on read from connections and followed companies, paginated at 20, and asks the Matching Module for up to three matching jobs. Invitations are rate limited. |
| Rationale | It keeps one deployable (ADR-001) and adds the feature with the least new infrastructure. The style comparison still holds, because the new module raises the value of keeping modules cheap to add. |
| Consequences | Positive:<br>+ No new container or cold start.<br>+ Ownership stays clear: only the Network Module writes posts, connections and mentorships.<br>+ Rate limits on invitations make it harder for scammers to mass-message members (OCTAVE R7).<br>Negative:<br>- Feed queries add load on Atlas Free; feed pages need indexes on authorUid and createdAt.<br>- No real-time updates; the member refreshes to see new posts.<br>- Moderation of posts is basic (report button and the fee text check only). |
