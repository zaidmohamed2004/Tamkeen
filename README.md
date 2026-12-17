# Daleelna Careers

Daleelna ("our guide" in Arabic) is a professional network and job platform for people with disabilities, with a 5% quota tracker for companies. Under Article 22 of Law 10/2018, any company with 20 or more employees has to give at least 5% of its jobs to persons with disabilities. Most companies have no easy way to track that, and job seekers with disabilities rarely find sites that work with a screen reader. We're trying to fix both sides.

This is our team project for **CSE4203 Principles of Software Architecture** at AASTMT (CCIT), Fall 2026.

## Live demo

| | Link |
|---|---|
| Web app | https://daleelna-xi.vercel.app |
| API health | https://daleelna-api.onrender.com/v1/health |
| Public keys that check signed reports (ADR-016) | https://daleelna-api.onrender.com/v1/.well-known/report-keys |
| How we host it | [docs/deploy.md](docs/deploy.md) |

The API runs on Render's free plan, so after about 15 minutes without visitors it sleeps. The first request then takes about a minute; the web app shows a waiting message and retries by itself (ADR-005).

There are no passwords: pick an account on the sign-in page or type its email. This is the same sign-in stand-in we use locally (ADR-011), because the web app has no Firebase sign-in screen yet. All data is made up, so please don't type real personal data in.

| Role | Email |
|---|---|
| Member | salma@daleelna.example |
| Company HR, Nile Logistics | mariam@nilelogistics.example |
| Company HR, Delta Textiles | tamer@deltatextiles.example |
| Verifier | heba@daleelna.example |
| Second verifier | nadia@daleelna.example |
| Admin | admin@daleelna.example |

A good path to try: sign in as Salma and apply to "Remote Customer Support Agent". Sign in as Mariam and mark her as hired, and see the gap stay at 4. Then go back to Salma, open My applications and confirm you started. Mariam's gap is now 3. Try signing in as Tamer and opening Nile Logistics' data: it gets blocked and shows up in Mariam's security log. Anyone can sign in as admin, so we reset the demo data before each presentation (docs/deploy.md, section 7).

**Team Success Enablers**

| Name | ID |
|---|---|
| Layal Ahmed Moussa | 231006574 |
| Mark Hany Elia | 231006804 |
| Sara Raef Abdelsalam | 231015069 |
| Youssef Sameh Elbendary | 231006239 |
| Zaid Mohamed Abdelrahman | 231006511 |

Instructor: Dr. Nada Mahmoud Hassan. TA: Eng. Mohamed Fareh.

> Heads up: the project started under the name Tamkeen, which is why the repo URL still says Tamkeen.

## Since M4

After the M4 evaluation each of us closed items from its risk and technical debt lists (M3 section 7 and M4 section 8 in the final reports):

- **R1:** the Sensitive Store key can be rotated, with a key id on every record (ADR-017, Youssef)
- **R3:** compliance reports are signed with Ed25519 and the public keys are published, so an auditor can check that Daleelna made a report (ADR-016, Zaid)
- **R4:** an Arabic text normalizer for the scam checks, and an admin list of fee phrases (Layal)
- **QAS-4 react:** an account is locked for 15 minutes after 5 blocked cross-company attempts in 10 minutes, logged and emailed (Zaid)
- **Debt 8:** Arabic and right-to-left on 5 screens, plus accessibility hardening (focus on route change, error summaries) (Sara)
- **QAS-7:** screen 12, Quota rules, where an admin adds a rule version with no code change (Youssef)
- `npm run dev` without Docker, and the outbox lease claim so two API copies never send the same email twice (Mark)
- **R5 and R8:** hosting on Render, Vercel and MongoDB Atlas (R5), and a nightly encrypted backup of both databases (R8) (Zaid, see [docs/deploy.md](docs/deploy.md))
- **Tests:** the automated API tests went from 19 at M3 to 46, plus a web test for the English and Arabic texts.

QAS-1 and QAS-2 are still partly met. The automated walkthrough (axe-core, 200% text, high contrast) passes, but the manual NVDA and low-vision sessions in [app/web/e2e/manual-test-script.md](app/web/e2e/manual-test-script.md) are written and not run yet.

## How it works

There are three roles, and each one gets its own menu:

- **Member**: builds a professional profile (experience, skills, what helps her work, never a diagnosis), has a home feed with posts and matching jobs, connects with people and mentors, searches jobs by the support offered, and applies. Her disability card is never shown to anyone, only a Verified badge, and only if she chooses to share it.
- **Company HR**: posts jobs, sees applicants, and tracks the quota: employees, required, verified hires, gap and the rule version used. HR can download a compliance report and see a security log for their company.
- **Verifier**: checks disability cards. If the name doesn't match or the card expired, one verifier can't approve alone and has to ask a second reviewer. The scan is deleted after the decision.

Three things we care a lot about:

1. **A hire counts only after the employee confirms it.** When HR marks someone as hired, it's "recorded, not counted". It only counts once the member confirms she actually started work. Fake hires were the second biggest risk in our OCTAVE assessment.
2. **No scam jobs.** HR has to confirm the job is real and free to apply, we catch fee wording like "500 EGP training fee" before it goes live, and every job page has a "we never ask for money" warning and a report button.
3. **Accessible first.** Text size, high contrast and Arabic are on the sign-in page itself, there's no CAPTCHA, and everything works with a keyboard and a screen reader.

> Language note: the app shell and five screens (1 Sign in, 3 Accessibility preferences, 4 Profile, 7 Job details and apply, and 8 My applications) are translated into Arabic with right-to-left layout (`en.json` and `ar.json`). The remaining screens stay in English for now.

Sample data in the demo: Salma Hassan (member), Mariam Adel (HR at Nile Logistics: 120 employees, 6 required, 2 verified, gap 4), Tamer Fathy (HR at Delta Textiles) and Heba Samir (verifier). When Salma confirms her new job, the Nile Logistics gap goes from 4 to 3.

## Run it

You need Docker. From the repo root:

```bash
docker compose up --build
```

Then open:

- Web app: http://localhost:5173
- API health: http://localhost:8080/v1/health
- Emails the app sends (Mailpit): http://localhost:8025

The first start takes a couple of minutes while the images build. Data is synthetic, so please don't type real personal data in.

### Demo accounts

The same demo accounts as on the live site (see [Live demo](#live-demo) at the top). Locally there are no passwords either.

### Run without Docker

If you have Node 22 or newer, you can run both apps together from the repo root with one command (in-memory database, local demo tokens, emails printed to the terminal):

```bash
npm run setup    # installs root tools, app/api and app/web
npm run dev      # starts the API on :8080 and the web app on :5173
```

Then open http://localhost:5173 (or http://localhost:8080/v1/health for the API). No `.env` file is needed for this mode; check [.env.example](.env.example) if you want to override any setting.

## Architecture in short

Client-server with a **modular monolith** API. A React single-page app (Vercel in production) talks REST to one Node.js 22 + Express 5 API (Render). Inside the API, each business module owns its own collections in MongoDB Atlas. Disability data lives in a separate encrypted **Sensitive Store** (its own database and user), and only the Consent Module can open it. Sign-in is Firebase Authentication, and email goes through the Brevo HTTP API from an outbox.

Every request passes the same pipeline: Rate Limiter, Auth Guard, Access Policy (deny by default, company scoping) and Idempotency Filter. Modules talk through an in-process event bus. For example, `hire.confirmed` is what makes the Quota Module count a hire.

```mermaid
flowchart LR
  member[Member] --> web[Web App<br/>React SPA]
  hr[Company HR] --> web
  ver[Verifier] --> web
  web -->|REST /v1| api[Daleelna API<br/>modular monolith]
  api --> db[(Main Database)]
  api -->|Consent Module only| vault[(Sensitive Store)]
  api --> fb[Firebase Authentication]
  api --> mail[Brevo Email API]
```

### Environment variables

Every setting comes from an environment variable. Nothing is needed for a local run; [.env.example](.env.example) lists them all with fake values, and [docs/deploy.md](docs/deploy.md) says where each one goes on Render and Vercel. Real secrets never go into the repo.

| Variable | What it does | Example (fake) |
|---|---|---|
| `PORT` | Port the API listens on (Render sets it) | `8080` |
| `NODE_ENV` | `production` makes the API refuse to start without a report signing key (ADR-016) | `development` |
| `MONGO_URL` | Main Database connection string; empty means the in-memory store | `mongodb://localhost:27017/?replicaSet=rs0` |
| `MAIN_DB` | Name of the main database | `daleelna` |
| `VAULT_URL` | Sensitive Store connection string, with its own database user (ADR-003) | `mongodb://vault-user:change-me@localhost:27017/?replicaSet=rs0` |
| `VAULT_DB` | Name of the Sensitive Store database | `daleelna_vault` |
| `VAULT_KEY` | 64 hex characters, AES-256-GCM key for records without a key id | `000…000` |
| `VAULT_KEYS` | Keyring of base64 32-byte keys by key id (ADR-017) | `{"k1":"MDEy…ZWY="}` |
| `VAULT_ACTIVE_KEY_ID` | Key id used for new Sensitive Store writes | `k1` |
| `AUTH_MODE` | `dev` = demo tokens (ADR-011), `firebase` = Firebase ID tokens | `dev` |
| `DEV_AUTH_SECRET` | Secret that signs the demo tokens; long and random in production | `local-demo-secret-change-me` |
| `FIREBASE_PROJECT_ID` | Firebase project id, only with `AUTH_MODE=firebase` | `daleelna-example` |
| `MAIL_MODE` | `log` prints emails, `mailpit` local catcher, `brevo` real email (ADR-004) | `log` |
| `BREVO_API_KEY` | Brevo API key, only with `MAIL_MODE=brevo` | `xkeysib-fake-key-for-the-example` |
| `MAIL_FROM` | Sender address, verified in Brevo | `daleelna.demo@example.com` |
| `MAILPIT_URL` | Mailpit address, only with `MAIL_MODE=mailpit` | `http://localhost:8025` |
| `CORS_ORIGIN` | Web app address allowed to call the API | `http://localhost:5173` |
| `RATE_LIMIT_PER_MIN` | Requests per minute for one signed-in user | `120` |
| `ANON_RATE_LIMIT_PER_MIN` | Requests per minute for one IP without sign-in | `300` |
| `FAULT_DELAY_AFTER_COMMIT_MS` | Delay used only by the fault-injection run (M3 evidence) | `0` |
| `SEED` | `false` = do not load the demo data when the database is empty | `true` |
| `SEED_LOAD_USERS` | Extra synthetic members for the k6 load test | `0` |
| `REPORT_SIGNING_KEY` | Ed25519 private key (PKCS8 PEM on one line with `\n`) that signs reports | `-----BEGIN PRIVATE KEY-----\n…` |
| `REPORT_SIGNING_KID` | Key id in each signature and in the published key set | `daleelna-2026-12` |
| `VITE_API_URL` | API address built into the web app (set in Vercel) | `http://localhost:8080/v1` |

The full picture (C4 containers and components, sequence diagrams, deployment, data view) is in the M2 document and in `docs/diagrams/`.

## Tests and evidence

```bash
cd app/api
npm test               # unit + integration tests (in-memory store)
npm run conformance    # architecture rules with dependency-cruiser
node tools/auditor-tool.js report.json   # check a downloaded compliance report the way an auditor's tool would (QAS-8)
node tools/auditor-tool.js --jwks report-keys.json --sig report.sig report.json   # also check the signature (ADR-016)
```

GitHub Actions (`.github/workflows/prototype.yml`) runs the same tests again on real MongoDB 8. It also runs the k6 load test (100 users for 5 minutes), the fault-injection run (the API is killed 20 times in the middle of a submit), and `docker compose up` followed by a browser walkthrough with axe-core. The results and how we read them are in the M3 document.

## What's where

| Path | What it is |
|---|---|
| `docs/M1/successEnablers_daleelna.pdf` | Milestone 1: Proposal and Architectural Requirements (14 pages) |
| `docs/M2/successEnablers_daleelna.pdf` | Milestone 2: Software Architecture Document (44 pages) |
| `docs/M3/successEnablers_daleelna.pdf` | Milestone 3: prototype report, final version (32 pages); section 7 describes the work after the evaluation |
| `docs/M3/Daleelna_5pct_Quota_Prototype.mp4` | Video walkthrough of the 11 screens, recorded for M3 |
| `docs/M4/successEnablers_daleelna.pdf` | Milestone 4: ATAM-style evaluation, final version (16 pages); section 8 is the follow-up |
| `docs/successEnablers_daleelna_M3_M4.pdf` | Milestones 3 and 4 in one file, final version (48 pages) |
| `docs/successEnablers_daleelna_all.pdf` | All four milestones in one file, with a bookmark for each (106 pages) |
| `app/api` | Daleelna API (modules, pipeline, tests, evidence scripts) |
| `app/web` | Web app (12 screens, browser walkthrough) |
| `docs/diagrams` | Diagram sources (Mermaid, and Python for the C4 figures with their SVGs) |
| `docs/api` | OpenAPI 3.1, event schemas, compliance report schema |
| `docs/adr` | Architecture decision records ADR-001 to ADR-013, ADR-016 and ADR-017 (ADR-014 and ADR-015 are reserved in M4) |
| `docs/traceability` | QAS to elements, tactics, ADRs and tests, plus the check script |
| `docs/deploy.md`, `render.yaml`, `app/web/vercel.json` | How we host the live demo, reset it, back it up and roll back |
| `.github/workflows` | `prototype` (tests on both stores, web test, evidence, compose walkthrough), `docs checks`, `nightly backup` |

## Prototype video

The video in `docs/M3/` walks through all 11 screens with the sample users: sign-in with the accessibility settings, the feed, profile, network, jobs, applying, the hire confirmation, the quota dashboard, posting a job with the fee text check, and card verification with the second reviewer.
