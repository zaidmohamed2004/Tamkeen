# ADR-011: Use a local identity stand-in for tests and the one-command demo

In short: tests, load tests and docker compose sign people in with local demo tokens. The Auth Guard checks them through the same interface it uses for Firebase tokens in production.

| Field | Content |
|---|---|
| ADR number & title | ADR-011: Use a local identity stand-in for tests and the one-command demo |
| Status | Accepted |
| Date & deciders | 2026-12-15; Zaid Mohamed Abdelrahman, Layal Ahmed Moussa, Mark Hany Elia, Sara Raef Abdelsalam, Youssef Sameh Elbendary |
| Context | M3 must run with one command and no internet accounts, and the load test needs 100 signed-in users (T-PERF-06). Firebase Spark allows 100 new accounts per IP per hour (risk R8), and the Firebase Auth emulator needs Java and its own container. We still want every request to go through the real Auth Guard (QAS-4). |
| Alternatives considered | **1. Firebase Authentication for everything**<br>Pros: Same as production.<br>Cons: Needs internet and a Firebase project for every run; account limits block the load test; secrets in CI.<br>**2. Firebase Auth emulator in docker compose**<br>Pros: Close to production; no limits.<br>Cons: Extra Java container, slower start, more to break during the demo.<br>**3. Identity adapter: dev tokens (HS256, 8 h) locally, Firebase ID tokens in production**<br>Pros: One command, no accounts; Auth Guard and Access Policy run unchanged; 100 load-test users are cheap.<br>Cons: Local tokens are not real security; the switch must never be on in production. |
| Decision | The Auth Guard depends on an identity adapter with one method, verify(token). AUTH_MODE=dev uses signed demo tokens from POST /v1/dev/token (only mounted in dev mode); AUTH_MODE=firebase uses Firebase ID tokens checked against Google's public keys. Everything after the Auth Guard is the same in both modes. |
| Rationale | It keeps the M3 demo and tests independent of internet accounts while the security path we measure (Auth Guard, Access Policy, audit) is the real one. |
| Consequences | Positive:<br>+ docker compose up works offline; tests and k6 need no secrets.<br>+ The adapter boundary is the same one ADR-002 needs for production.<br>+ Dev routes are not mounted at all in Firebase mode.<br>Negative:<br>- MFA and new-device alerts cannot be shown in the local demo.<br>- A wrong AUTH_MODE in production would be serious; the Render settings and a startup log line make the mode visible. |
