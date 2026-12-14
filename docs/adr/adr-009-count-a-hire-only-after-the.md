# ADR-009: Count a hire only after the employee confirms it (two-party hire confirmation)

In short: when HR marks someone as hired it is only recorded. It counts for the 5% quota after the employee herself confirms she started work.

| Field | Content |
|---|---|
| ADR number & title | ADR-009: Count a hire only after the employee confirms it (two-party hire confirmation) |
| Status | Accepted |
| Date & deciders | 2026-12-15; Zaid Mohamed Abdelrahman, Layal Ahmed Moussa, Mark Hany Elia, Sara Raef Abdelsalam, Youssef Sameh Elbendary |
| Context | The quota number is what companies are judged on, so it is the most tempting thing to fake (OCTAVE risk R2, false quota, score 49: fake hires to close the gap). In M2 the hired status from Company HR alone updated the quota. QAS-4 and QAS-8 need numbers an inspector can trust, and the member must agree to being counted (Law 151/2020 consent). |
| Alternatives considered | **1. HR marks hired and it counts at once (M2 design)**<br>Pros: Simplest; one step.<br>Cons: One HR account can invent hires; the number is only as honest as the company.<br>**2. Verifier checks a contract or insurance paper for every hire**<br>Pros: Strong proof.<br>Cons: Heavy manual work and more sensitive files to store and delete.<br>**3. Two-party confirmation: HR records the hire, the employee confirms she started, only then it counts; a 90-day check later**<br>Pros: Two independent people must agree; the member stays in control; no new files.<br>Cons: Count updates later; a member who never confirms keeps a real hire uncounted until she does. |
| Decision | PATCH status hired sets hireState RECORDED_NOT_COUNTED and publishes employee.hired (version 2). The member confirms from My applications (POST /applications/{id}/confirm-start), which also records her consent to be counted and publishes hire.confirmed. Only on hire.confirmed does the Quota Module ask isVerifiedPwd and count the hire. A reminder goes out after 7 days and a still-employed check after 90 days. |
| Rationale | It removes the single-actor path to a fake hire with no extra files and no manual review, and it turns counting into something the member agrees to. |
| Consequences | Positive:<br>+ A fake hire needs both a company account and a member account.<br>+ Dashboard and report show why each hire counts or not (not confirmed, card not verified).<br>+ Consent to be counted is captured at the moment it matters.<br>Negative:<br>- Quota updates only after the employee acts; HR sees a pending number in the meantime.<br>- One more event and state to test (T-SEC-04 extended).<br>- Collusion between a company and a member is still possible; the 90-day check and audit log are the backstop. |
