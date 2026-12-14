# ADR-010: Protect members from scam jobs at publish time and after

In short: before a job goes live, HR confirms it is real and free to apply, we scan the text for fees, new companies get their first post checked, and members can report a job.

| Field | Content |
|---|---|
| ADR number & title | ADR-010: Protect members from scam jobs at publish time and after |
| Status | Accepted |
| Date & deciders | 2026-12-15; Zaid Mohamed Abdelrahman, Layal Ahmed Moussa, Mark Hany Elia, Sara Raef Abdelsalam, Youssef Sameh Elbendary |
| Context | Job seekers with disabilities are a known target for fake jobs that ask for a training or registration fee (OCTAVE risk R7, asset A5). The platform shows a Verified company badge, so a scam on it borrows our trust. Screens 7 and 10 of the prototype show the warning, the confirmations and the caught fee text. We need protection that runs without a moderator watching all day. |
| Alternatives considered | **1. Manual review of every job**<br>Pros: Catches the most.<br>Cons: Needs a moderator online; jobs wait hours or days; does not scale even for a student demo.<br>**2. Report button only**<br>Pros: Very cheap.<br>Cons: Members find the scam after they already paid; the first victims are not protected.<br>**3. Layered checks: required confirmations, fee and payment text check, first post of a new company reviewed, report button that hides a job after 3 reports**<br>Pros: Stops the common pattern at publish time; humans only see the risky cases.<br>Cons: Text checks can be dodged with new wording; some false positives that HR must reword. |
| Decision | POST /jobs requires confirmations.realJob and confirmations.neverAskForMoney. The Jobs Module scans title and description for fee and payment wording (a small list kept as data, like quota rules) and returns 422 with the found phrase. The first job of a newly verified company is saved as in_review until a verifier approves it. Every job page shows "We never ask for money" and a Report button; POST /jobs/{id}/reports publishes job.reported and hides the job after 3 reports from different members. |
| Rationale | It blocks the usual scam pattern before any member sees it, keeps human review for the few risky cases, and needs no new service. |
| Consequences | Positive:<br>+ Members see a clear warning and a way to report on every job.<br>+ Fee text is caught before publishing, with a message HR can fix.<br>+ Phrase list is data, so we can add new scam wording without a redeploy.<br>Negative:<br>- A determined scammer can reword; reports and verifier review are the second layer.<br>- First posts from new companies wait for a verifier.<br>- Three bad-faith reports could hide a real job until a verifier restores it. |
