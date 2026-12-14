# ADR-002: Use Firebase Authentication as the identity provider

In short: everyone signs in with Firebase, so we never store passwords ourselves, and we get rate limits and MFA without building them.

| Field | Content |
|---|---|
| ADR number & title | ADR-002: Use Firebase Authentication as the identity provider |
| Status | Accepted |
| Date & deciders | 2026-11-20; Zaid Mohamed Abdelrahman, Layal Ahmed Moussa, Mark Hany Elia, Sara Raef Abdelsalam, Youssef Sameh Elbendary |
| Context | Every request must carry a verifiable identity (QAS-3, QAS-4), Company HR, Verifier and Admin accounts need MFA (OCTAVE risk R4), and sign-in must work with large text and a screen reader with no CAPTCHA (QAS-1, QAS-2). We must not build password storage ourselves (C-T2). |
| Alternatives considered | **1. Own JWT with bcrypt password hashes**<br>Pros: Full control, no external dependency.<br>Cons: More security code for students to get right; MFA and email enumeration protection would also be ours to build.<br>**2. Self-hosted Keycloak**<br>Pros: Open source, standards-based, strong features.<br>Cons: Heavy Java service; another always-on container that the free tier cannot keep awake.<br>**3. Firebase Authentication (Spark plan)**<br>Pros: Free; web SDK; MFA and email enumeration protection built in; local emulator for tests.<br>Cons: External dependency; not open source; Spark limits (3,000 daily active users, 100 new accounts per IP per hour). |
| Decision | Users sign in with Firebase Authentication. The Auth Guard verifies the ID token on every request with firebase-admin. Roles and company membership live in our users and company_members collections, not in token claims. |
| Rationale | It is the only option that gives MFA and safe sign-in with no extra container to keep awake, and it keeps credential storage out of our code. |
| Consequences | Positive:<br>+ No password storage in our system.<br>+ MFA for Company HR, Verifier and Admin, and new-device sign-in alerts feed the security log (FR-20).<br>+ Firebase Auth emulator makes tests and load tests independent of Spark limits.<br>Negative:<br>- Vendor lock-in for identity.<br>- Spark limits: 100 accounts per IP per hour can block a class demo from one campus network (risk R8).<br>- Short-lived tokens must be refreshed by the Web App. |
