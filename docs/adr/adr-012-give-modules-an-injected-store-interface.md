# ADR-012: Give modules an injected store interface with MongoDB and in-memory adapters

In short: modules talk to the database through one small store interface. MongoDB in production and docker compose, an in-memory store for quick tests.

| Field | Content |
|---|---|
| ADR number & title | ADR-012: Give modules an injected store interface with MongoDB and in-memory adapters |
| Status | Accepted |
| Date & deciders | 2026-12-15; Zaid Mohamed Abdelrahman, Layal Ahmed Moussa, Mark Hany Elia, Sara Raef Abdelsalam, Youssef Sameh Elbendary |
| Context | M2 said each module owns its collections behind a Repository. While building M3 we needed tests that run in seconds on any laptop, the same tests on real MongoDB in CI, and a rule that stops modules from opening their own connections (QAS-7, conformance). |
| Alternatives considered | **1. Mongoose models imported by each module**<br>Pros: Well known; schema validation.<br>Cons: Every module can reach any collection; tests need a real database; harder to enforce ownership.<br>**2. Native MongoDB driver used directly in modules**<br>Pros: No extra layer.<br>Cons: Same ownership problem; no quick in-memory tests.<br>**3. A small store interface (collection, createIndex, withTransaction) injected by the composition root, with MongoDB and in-memory adapters**<br>Pros: Modules cannot open connections; only the Consent Module is handed the vault; the same test suite runs on both adapters.<br>Cons: We maintain a small in-memory adapter that only supports the operators we use. |
| Decision | app.js opens the stores (infra/stores.js) and passes them to modules. Modules use only collection(), createIndex() and withTransaction(). The in-memory adapter is used for unit and integration tests and for npm run dev; MongoDB 8 for docker compose, CI and production. dependency-cruiser fails the build if a module imports an adapter, a driver or another module. |
| Rationale | It turns the ownership matrix and the vault rule from M2 into something the build checks, and it made fast tests possible. |
| Consequences | Positive:<br>+ 17 tests run in about a second locally and the same suite runs on MongoDB in CI.<br>+ Vault access is visible in one line of app.js.<br>+ Swapping a database later touches one adapter.<br>Negative:<br>- The in-memory adapter could behave differently from MongoDB; running the suite on both in CI is how we catch that.<br>- Only the query operators we need are supported. |
