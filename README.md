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
| `docs/M1/successEnablers_daleelna.pdf` | Milestone 1, updated copy for Daleelna Careers |
| `docs/M2/successEnablers_daleelna.pdf` | Milestone 2, Software Architecture Document |
| `docs/M3/successEnablers_daleelna.pdf` | Milestone 3, prototype report and evidence |
| `docs/M3/Daleelna_5pct_Quota_Prototype.mp4` | Video walkthrough of the 11 screens |
| `docs/M4/successEnablers_daleelna.pdf` | Milestone 4, ATAM-style evaluation |
| `app/api` | Daleelna API (modules, pipeline, tests, evidence scripts) |
| `app/web` | Web app (12 screens, browser walkthrough) |
| `docs/diagrams` | Mermaid sources for every diagram |
| `docs/api` | OpenAPI 3.1, event schemas, compliance report schema |
| `docs/adr` | Architecture decision records ADR-001 to ADR-013, ADR-016 and ADR-017 (ADR-014 and ADR-015 are reserved in M4) |
| `docs/traceability` | QAS to elements, tactics, ADRs and tests, plus the check script |

## Prototype video

The video in `docs/M3/` walks through all 11 screens with the sample users: sign-in with the accessibility settings, the feed, profile, network, jobs, applying, the hire confirmation, the quota dashboard, posting a job with the fee text check, and card verification with the second reviewer.
