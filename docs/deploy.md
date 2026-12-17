# Deploying Daleelna Careers

This is how we host the live demo, so anyone on the team can do it again. Only Zaid holds the accounts and the secrets.

| Part | Where | Plan |
|---|---|---|
| Web app (`app/web`) | Vercel | Hobby (free) |
| Daleelna API (`app/api`) | Render, Frankfurt | Free web service, set up by hand with the settings in `render.yaml` |
| Main Database `daleelna` and Sensitive Store `daleelna_vault` | MongoDB Atlas, AWS Frankfurt (eu-central-1) | Free M0, one cluster |
| Email | Brevo HTTP API (ADR-004) | Free, 300 emails a day |

**Secrets never go into the repo, a chat or a screenshot.** They are typed only into the Render and Vercel dashboards. We keep a copy in a locked note and in a private folder outside the repo (`~/daleelna-secrets`).

## Two honest limits of the live demo

1. **Sign-in uses the demo stand-in (`AUTH_MODE=dev`, ADR-011).** The API can check Firebase ID tokens (`firebaseVerifier.js`), but the web app only has the demo sign-in screen, which calls `POST /v1/dev/token` with an email. So the live site has no passwords: anyone with the link can sign in as any demo account, admin included. All data is synthetic, so this is fine for a class demo, but it is not how a real launch would work. Because tokens are signed with `DEV_AUTH_SECRET`, that value must be long and random on Render (the default in `config.js` is public).
2. **Atlas accepts connections from anywhere (`0.0.0.0/0`).** Render's free plan has no fixed outgoing address. The databases are still protected by two long generated passwords, one per database user. To tighten this later, copy the outbound IP ranges from Render (service, **Connect**, **Outbound**) into Atlas **Network Access** and remove `0.0.0.0/0`.

## 1. MongoDB Atlas

1. Make a project `Daleelna` and a **Free M0** cluster `daleelna` on AWS **Frankfurt (eu-central-1)**.
2. **Security, Database Access**: make two users with generated passwords. Delete any extra user Atlas made by itself (for example one with `atlasAdmin`).
   | User | Privileges |
   |---|---|
   | `daleelna_main` | Specific privileges: `readWrite` on `daleelna` |
   | `daleelna_vault` | Specific privileges: `readWrite` on `daleelna_vault` |
3. **Security, Network Access**: `0.0.0.0/0` (see the limit above).
4. **Connect, Drivers** gives `mongodb+srv://<user>:<password>@daleelna.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=daleelna`. Make one string per user: `MONGO_URL` (main user) and `VAULT_URL` (vault user). Do not add a database name; the API uses `MAIN_DB` and `VAULT_DB`. The databases appear by themselves the first time the API writes.

## 2. Keys

Made once on a Mac, into a private folder. Nothing is printed on screen.

```bash
mkdir -p ~/daleelna-secrets && chmod 700 ~/daleelna-secrets
cd ~/daleelna-secrets
openssl genpkey -algorithm ed25519 -out report-signing.pem
awk '{printf "%s\\n", $0}' report-signing.pem > report-signing.oneline
openssl rand -hex 32 > vault-key.hex
printf '{"v2026-12":"%s"}' "$(openssl rand -base64 32)" > vault-keys.json
openssl rand -base64 48 | tr -d '\n' > dev-auth-secret.txt
chmod 600 *
```

To paste one into a dashboard without showing it: `pbcopy < ~/daleelna-secrets/dev-auth-secret.txt`.

Losing `vault-key.hex` or `vault-keys.json` makes the encrypted Sensitive Store records unreadable for good, so back them up. Changing keys later: ADR-016 for the report signing key (new kid), ADR-017 for the vault keys (add the new key to `VAULT_KEYS`, make it `VAULT_ACTIVE_KEY_ID`, then run `npm run rotate-vault-key` in `app/api` with the same settings).

## 3. Brevo

1. Free account with the profile filled in (transactional email needs it).
2. **Senders, Domains & Dedicated IPs, Senders**: add and verify a sender address we own. It becomes `MAIL_FROM`. A Gmail sender without our own domain often lands in spam; fine for a demo.
3. **Security, Authorised IPs**: turn IP blocking off for API keys, because Render free has no fixed IP.
4. **SMTP & API, API Keys**: make a key with only the transactional email permission. It becomes `BREVO_API_KEY`.

**Email mode.** The live API runs with `MAIL_MODE=log`: the outbox works as usual and each email is written to the Render log instead of being sent. Every demo account has a made-up `.example` address, so real sending would only bounce, use up the 300 a day and can get a free Brevo account paused. For the email demo, set `MAIL_MODE=brevo` in Render (it redeploys in about 2 minutes), show the email to a test member with a real address (section 8), then set it back to `log`.

## 4. Render (API)

Render's Blueprint flow asks for a payment card first, so we made the web service by hand with exactly the settings written in `render.yaml`. The file stays in the repo as the written record of those settings (and works as a blueprint if we ever add a card).

1. **New, Web Service**, connect the GitHub repo, then:
   | Setting | Value |
   |---|---|
   | Name | `daleelna-api` |
   | Language | Node |
   | Branch | `main` |
   | Region | Frankfurt (EU Central) |
   | Root Directory | `app/api` |
   | Build Command | `npm ci --omit=dev` |
   | Start Command | `npm start` |
   | Instance Type | Free |
   | Health Check Path (Advanced) | `/v1/health` |
   | Auto-Deploy (Settings, Build & Deploy) | **After CI Checks Pass** |
2. **Environment**: add every variable from `render.yaml`. The secrets (`sync: false` there) are:

| Variable | Value | Secret |
|---|---|---|
| `MONGO_URL` | Atlas string with `daleelna_main` | yes |
| `VAULT_URL` | Atlas string with `daleelna_vault` | yes |
| `VAULT_KEY` | `vault-key.hex` (64 hex characters, fallback key for records without a key id) | yes |
| `VAULT_KEYS` | `vault-keys.json` (`{"v2026-12":"<base64 32 bytes>"}`, ADR-017) | yes |
| `DEV_AUTH_SECRET` | `dev-auth-secret.txt` (64 random characters) | yes |
| `REPORT_SIGNING_KEY` | `report-signing.oneline` (PEM on one line with `\n`) | yes |
| `BREVO_API_KEY` | Brevo API key | yes |
| `MAIL_FROM` | Verified Brevo sender | no, but kept out of the repo |
| `CORS_ORIGIN` | The Vercel address, for example `https://daleelna.vercel.app` (no slash at the end) | no |
| `FIREBASE_PROJECT_ID` | Leave empty while `AUTH_MODE=dev` | no |

The fixed values, typed in as they are written in `render.yaml`: `NODE_ENV=production`, `NODE_VERSION=22`, `MAIN_DB=daleelna`, `VAULT_DB=daleelna_vault`, `VAULT_ACTIVE_KEY_ID=v2026-12`, `AUTH_MODE=dev`, `MAIL_MODE=log`, `REPORT_SIGNING_KID=daleelna-2026-12`, `SEED=true`, `SEED_LOAD_USERS=0`, the rate limits and `FAULT_DELAY_AFTER_COMMIT_MS=0`. `MAILPIT_URL` is listed only so every variable from `.env.example` is there; it is not used on Render.

**Without `REPORT_SIGNING_KEY` and `REPORT_SIGNING_KID`, the API refuses to start on purpose (ADR-016)**, because `NODE_ENV=production`. The deploy log then says so in one line.

3. When the deploy is live, `https://<render address>/v1/health` returns `{"status":"ok", ..., "store":"mongo"}`. On the first start with empty databases the API loads the demo data (`SEED=true`).
4. New commits on `main` deploy by themselves once their GitHub Actions checks pass (Auto-Deploy **After CI Checks Pass**, the same as `autoDeployTrigger: checksPass` in `render.yaml`).

**Render free sleeps** after about 15 minutes without traffic. The first request after that takes about a minute while it wakes up. The web app already shows a waiting message and retries reads and idempotent writes with backoff (ADR-005), so nothing is lost. Before the discussion, open `/v1/health` a couple of minutes early to wake it.

## 5. Vercel (web app)

1. **Add New, Project**, import the GitHub repo, set **Root Directory** to `app/web`. `app/web/vercel.json` sets Vite, `npm run build`, the `dist` folder and sends every path to `index.html`.
2. **Environment Variables**: `VITE_API_URL` = `https://<render address>/v1`. It is built into the web app, so change it only with a redeploy.
3. Deploy, then put the Vercel address into `CORS_ORIGIN` on Render.

## 6. Checking the live site

1. `GET https://<render address>/v1/health` is `ok` with `store: mongo`.
2. `GET https://<render address>/v1/.well-known/report-keys` returns one Ed25519 key with kid `daleelna-2026-12`.
3. The four use cases: apply as Salma; post a job with fee text as Mariam and see it blocked; mark Salma hired as Mariam, confirm as Salma, and see the gap go from 4 to 3; open Laila's failed card check as Heba and see it needs a second reviewer (Nadia).
4. Download a report as Mariam with its signature and check it like an auditor would:

```bash
cd app/api
curl -s https://<render address>/v1/.well-known/report-keys > /tmp/report-keys.json
node tools/auditor-tool.js --jwks /tmp/report-keys.json --sig report.sig report.json
```

`report.json` is the downloaded report and `report.sig` holds the `Report-Signature` header of the same download. It must say ACCEPTED.

## 7. Resetting the demo data

Anyone with the link can sign in as admin and change quota rules or fee phrases, so we reset before the discussion. The API loads the demo data only when the `users` collection is empty, and the seed also writes into the Sensitive Store, so both databases are emptied:

1. **Atlas, Data Explorer**: next to `daleelna`, trash icon, **Drop Database**. Then the same for `daleelna_vault`. (Our Atlas login can do this; the two app users cannot, `readWrite` does not include dropping a database.)
2. Straight after, **Render, daleelna-api, Manual Deploy, Restart service**, so nobody writes in between.
3. After about a minute, check `/v1/health`, then sign in as Mariam: Nile Logistics has a gap of 4, rule `EG-L10-2018-A22-v1` and the default fee phrases.

## 8. A test member with a real email (for the email demo)

The demo accounts have `.example` addresses. To show a real email, in **Atlas, Data Explorer, `daleelna`**:

1. In `users`, open Salma's document (`_id: "u_salma"`), **Clone**, and change `_id` to `u_mailtest`, `email` to a real inbox (lowercase), `name` to `Mail Test`, and `demo` to `false` (so it does not appear in the public account list).
2. In `profiles`, clone Salma's profile and change its `_id` to `u_mailtest`.
3. Set `MAIL_MODE=brevo` on Render, type that email on the sign-in page, apply to a job and the "Your application was sent" email arrives. Then set `MAIL_MODE` back to `log`. A reset (section 7) removes this member again.

## 9. Giving a user a role (only if we switch to Firebase later)

With `AUTH_MODE=firebase` the API checks Firebase ID tokens, then loads the user's role and company from our own `users` collection (never from the token). A Firebase user therefore needs a document there: in **Firebase console, Authentication, Users**, copy the **User UID**; in Atlas `users`, clone a demo user of the right role and set `_id` to that UID, `email`, `name`, `role` (`member`, `hr`, `verifier` or `admin`) and, for `hr`, `companyId` and `companyName`. This also needs a Firebase sign-in screen in the web app first, which we have not built.

## 10. Rolling back

- **API:** Render, `daleelna-api`, **Events**, pick the last good deploy, **Rollback**. Auto deploy then pauses until the next commit.
- **Web app:** Vercel, **Deployments**, the last good one, **Instant Rollback**.
- **Code:** fix forward with a normal pull request, or `git revert` the bad merge on a branch and open a pull request. We never force-push or rewrite history.
- **Data:** the free Atlas tier has no point-in-time restore; for the demo, the reset in section 7 brings back a known state.

## 11. Nightly backups (M4 risk R8)

The free Atlas tier has no backups, so `.github/workflows/backup.yml` makes one every night at 01:30 UTC (03:30 Cairo time), and on demand from **Actions, nightly backup, Run workflow**:

1. It dumps `daleelna` and `daleelna_vault` with `mongodump` (from the `mongo:8` image), using a **read-only** Atlas user, so a bug or a leaked backup secret can never change the data.
2. It puts both dumps in one tar file and encrypts it with `gpg` (AES-256, passphrase from `BACKUP_PASSPHRASE`), then deletes the plain dump.
3. It checks the encrypted file opens with the passphrase and holds both databases.
4. It keeps only the encrypted file as a workflow artifact for **7 days**. Our repo is public, so anyone signed in to GitHub can download artifacts; without the passphrase the file is useless.

**Setup, once:**

1. Atlas, **Database Access, Add New Database User**: `daleelna_backup`, generated password, **Specific Privileges**: `read` on `daleelna` and `read` on `daleelna_vault` (two lines). Build its connection string like in section 1, with no database name.
2. Make the passphrase on the Mac: `openssl rand -base64 48 | tr -d '\n' > ~/daleelna-secrets/backup-passphrase.txt`. Keep a copy in the locked note: **without it no backup can ever be opened.**
3. GitHub, **Settings, Secrets and variables, Actions, New repository secret** (or `gh secret set` from the Mac):
   | Secret | Value |
   |---|---|
   | `BACKUP_MONGO_URL` | Connection string of `daleelna_backup` |
   | `BACKUP_PASSPHRASE` | Contents of `backup-passphrase.txt` (at least 32 characters, the workflow checks) |

   The workflow also uses the existing `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` to pull `mongo:8`.

GitHub pauses scheduled workflows in a public repo after 60 days without any commit; **Actions, nightly backup, Enable workflow** turns it back on.

**Restoring** (overwrites the live data, so only on purpose):

```bash
brew install gnupg
gh run list --workflow backup.yml --limit 5
gh run download <run id> --dir ~/daleelna-restore
cd ~/daleelna-restore/daleelna-backup-*
gpg --decrypt daleelna-backup-*.tar.gpg > backup.tar
tar -xf backup.tar
mongorestore --uri "$(pbpaste)" --archive=daleelna.archive --gzip --drop --nsInclude 'daleelna.*'
mongorestore --uri "$(pbpaste)" --archive=daleelna_vault.archive --gzip --drop --nsInclude 'daleelna_vault.*'
```

`gpg` asks for the passphrase. Before each `mongorestore`, copy the right connection string from the locked note: `MONGO_URL` (main user) for the first, `VAULT_URL` (vault user) for the second. They have `readWrite`, which includes dropping and refilling collections. Then restart the API on Render, and delete `~/daleelna-restore`. The Sensitive Store records stay encrypted inside the backup, so they can only be read with the same `VAULT_KEY` and `VAULT_KEYS` as before.
