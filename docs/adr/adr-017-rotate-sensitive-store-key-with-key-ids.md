# ADR-017: Rotate the Sensitive Store key with key ids

In short: each encrypted Sensitive Store record says which key encrypted it, and a small script can re-encrypt records with the active key.

| Field | Content |
|---|---|
| ADR number & title | ADR-017: Rotate the Sensitive Store key with key ids |
| Status | Accepted |
| Date & deciders | 2026-12-16; Youssef Sameh Elbendary |
| Context | The Consent Module encrypts records with one AES-256-GCM key from `VAULT_KEY`. If the key needs to change, records encrypted with the old key cannot be read with the new one. M4 risk R1 and debt item 2 ask us to make key changes possible without breaking existing records. |
| Alternatives considered | **1. Keep one `VAULT_KEY` and replace it**<br>Pros: No code or data migration.<br>Cons: Existing encrypted records become unreadable after replacement.<br>**2. Give each encrypted record a key id and keep a small keyring**<br>Pros: New writes use the active key, reads select the key named by each record, and existing records without an id can still use `VAULT_KEY`.<br>Cons: Old keys must remain configured until their records are re-encrypted.<br>**3. Use a cloud key manager**<br>Pros: Central key policy and managed key rotation.<br>Cons: It needs paid hosting, which this student prototype does not have. |
| Decision | The Consent Module writes the active key id with each encrypted record. `VAULT_KEYS` holds base64-encoded 32-byte keys and `VAULT_ACTIVE_KEY_ID` selects the key for new writes. A record with a key id is decrypted with that key; an older record without one uses `VAULT_KEY`. The `rotate-vault-key` script re-encrypts Sensitive Store records in batches of 100 and skips records already using the active key, so it is safe to stop and rerun. It prints counts only. |
| Rationale | Key ids allow new writes and old encrypted records to coexist while a rotation runs. The fallback keeps the current CI and Docker setup working with only `VAULT_KEY`. |
| Consequences | Positive:<br>+ We can rotate to a new key without interrupting reads of older records.<br>+ A repeated or resumed run skips records already encrypted with the active key.<br>+ No sensitive values are printed by the rotation script.<br>Negative:<br>- Operators must retain each old key until its records have been rotated.<br>- Rotation uses the database connection and needs to be run deliberately with the intended active key configured.<br>- A paid cloud key manager is not part of this prototype. |
