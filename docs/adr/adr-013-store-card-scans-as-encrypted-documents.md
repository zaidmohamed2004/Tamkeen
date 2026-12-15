# ADR-013: Store card scans as encrypted documents in the Sensitive Store

In short: card scans are kept as encrypted documents in the Sensitive Store instead of GridFS files, and the verifier only gets a masked, watermarked view.

| Field | Content |
|---|---|
| ADR number & title | ADR-013: Store card scans as encrypted documents in the Sensitive Store |
| Status | Accepted |
| Date & deciders | 2026-12-15; Zaid Mohamed Abdelrahman, Layal Ahmed Moussa, Mark Hany Elia, Sara Raef Abdelsalam, Youssef Sameh Elbendary |
| Context | ADR-003 planned GridFS for card files. Scans are at most 2 MB, live only until the verifier decides, and OCTAVE risk R6 (insider leak of cards) asks for view-only access with a watermark. GridFS stores files unencrypted unless we encrypt each chunk ourselves. |
| Alternatives considered | **1. GridFS bucket as planned**<br>Pros: Made for files; streams large files.<br>Cons: Chunks are plain unless we encrypt them; deleting means two collections; more code for small files.<br>**2. Encrypted document per scan (AES-256-GCM), JSON upload with base64, 2 MB limit**<br>Pros: One encrypted record, deleted in one call after the decision; the view can be masked and watermarked.<br>Cons: Base64 makes uploads about a third bigger; not suitable for large files.<br>**3. No scan at all, only typed card details**<br>Pros: Nothing sensitive to store.<br>Cons: Verifiers cannot compare the card with the profile; weaker check. |
| Decision | The Consent Module stores each scan and its card details as one AES-256-GCM encrypted document in card_files (Sensitive Store). Verifiers get a view with the number masked and a watermark naming them; every view is audited. The document is deleted when the decision is made. This replaces the GridFS detail of ADR-003; the rest of ADR-003 stands. |
| Rationale | It is simpler and safer for small, short-lived files, and it gives the view-only control OCTAVE asked for. |
| Consequences | Positive:<br>+ Scan encrypted at rest with the same key handling as other vault fields.<br>+ Deleted in one call; a test checks no scan is left after a decision.<br>+ Watermark and audit make copying traceable.<br>Negative:<br>- A screenshot of the view is still possible; the watermark only deters it.<br>- Upload is JSON with base64, not multipart; the OpenAPI file was updated to match. |
