# Architecture decisions

These are the main decisions we made while designing Daleelna Careers. ADR-001 to ADR-007 come from Milestone 2; ADR-008 to ADR-010 were added when we moved the project to Daleelna Careers, and ADR-011 to ADR-013 record the design changes we made while building the M3 prototype. Each one follows the ADR template from the course brief (Appendix A), so every file has the context, the options we looked at, what we picked and what it costs us.

If you only read one, read ADR-001. It explains the overall structure, and the rest build on it.

| ADR | Decision | Status |
|---|---|---|
| [ADR-001](adr-001-use-a-modular-monolith-api-behind.md) | Use a modular monolith API behind a single-page web app (client-server) | Accepted |
| [ADR-002](adr-002-use-firebase-authentication-as-the-identity.md) | Use Firebase Authentication as the identity provider | Accepted |
| [ADR-003](adr-003-keep-disability-data-in-a-separate.md) | Keep disability data in a separate encrypted Sensitive Store reached only through the Consent Module | Accepted |
| [ADR-004](adr-004-send-email-through-the-brevo-http.md) | Send email through the Brevo HTTP API using a transactional outbox | Accepted |
| [ADR-005](adr-005-protect-submissions-with-client-drafts-retry.md) | Protect submissions with client drafts, retry with backoff and idempotency keys | Accepted |
| [ADR-006](adr-006-store-quota-rules-as-versioned-data.md) | Store quota rules as versioned data in the Quota Module | Accepted |
| [ADR-007](adr-007-use-rule-based-explainable-matching-and-an.md) | Use rule-based, explainable matching and an in-process cache for job search | Accepted |
| [ADR-008](adr-008-add-the-professional-network-as-a.md) | Add the professional network as a Network Module inside the monolith | Accepted |
| [ADR-009](adr-009-count-a-hire-only-after-the.md) | Count a hire only after the employee confirms it (two-party hire confirmation) | Accepted |
| [ADR-010](adr-010-protect-members-from-scam-jobs-at.md) | Protect members from scam jobs at publish time and after | Accepted |
| [ADR-011](adr-011-use-a-local-identity-stand-in-for.md) | Use a local identity stand-in for tests and the one-command demo | Accepted |
| [ADR-012](adr-012-give-modules-an-injected-store-interface.md) | Give modules an injected store interface with MongoDB and in-memory adapters | Accepted |
| [ADR-013](adr-013-store-card-scans-as-encrypted-documents.md) | Store card scans as encrypted documents in the Sensitive Store | Accepted |
| [ADR-016](adr-016-sign-compliance-reports.md) | Sign compliance reports | Accepted |
| [ADR-017](adr-017-rotate-sensitive-store-key-with-key-ids.md) | Rotate the Sensitive Store key with key ids | Accepted |
