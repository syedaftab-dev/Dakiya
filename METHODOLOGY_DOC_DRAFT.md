# Dakiya — Methodology & Architecture Doc

**Live Demo:** [https://dakiya-tau.vercel.app/](https://dakiya-tau.vercel.app/) (pre-loaded demo user: `demo@dakiya.local` / `dakiya-demo-2026`)
**Repository:** [github.com/syedaftab-dev/Dakiya](https://github.com/syedaftab-dev/Dakiya)

---

## Approach

- **Problem as I understood it:** Students and early-career engineers cold-email startup founders blind, sending generic templates that get ignored. The real bottlenecks are discovering founders who share genuine overlap with the sender, knowing which concrete facts justify the outreach, and ensuring the email never invents credentials or fake shared context.
- **What I built:** **Dakiya** (डाकिया, postman — *"Write to founders like you actually read their work"*), an end-to-end workbench flowing cleanly through: **CV upload / short answers → editable sourced facts → explainable ranked startups & founders → grounded letter → evidence-linked review & lint → self-only test-send → manual outreach pipeline tracking**.
- **How I went from a minimal brief to a product:** I mapped the five core user workflow stages onto focused screens (`/onboard`, `/people`, `/people/:id`, `/review`, `/pipeline`), plus a `/` interactive landing showcase and a public `/method` transparency page, and built two purposeful differentiators:
  1. **Editable, source-tagged facts (`CV` vs `You said`)** on the onboarding workbench before any matching or drafting happens.
  2. **Sentence-level claim grounding** in Review: every personal claim in the Newsreader-serif letter is linked to specific `factIds` or verified startup/founder fields, and ungrounded sentences block approval.
- **Decisions I made without being told:**
  - **Auth style:** Self-contained `HMAC-SHA256` signed `httpOnly` cookie (`dakiya_session`, `SameSite=Lax`, `Secure` on production/Vercel, 7-day TTL) paired with Node `crypto.scrypt` password hashing (random 16-byte salt + `crypto.timingSafeEqual` verification) in [apps/api/src/lib/auth.ts](apps/api/src/lib/auth.ts) — zero external auth dependencies or paid SaaS accounts.
  - **No real-world cold sends (server-enforced):** `POST /api/drafts/:id/test-send` rejects any `to` address that does not match the logged-in user's own account email with HTTP `403`, and pipeline `sent` status is manual tracking only.
  - **Deterministic-first composer + validator:** Hosted production runs cleanly at **₹0** with zero LLM API keys (`OLLAMA_URL=""`). Optional local Ollama (`qwen2.5:7b-instruct` / `llama3.2:3b`) only polishes phrasing and is discarded automatically if re-validation catches any invented entity, number, or URL.

---

## Data sourcing

- **Dataset size:** **135** curated startups (`135` unique domains) and **326** founders, cross-checked on `2026-12-05` and documented in [data/sources.md](data/sources.md).
- **Verified public sources used (ToS checked):**
  1. **Official company websites** (About, Team, and Careers pages) for verified domains, product one-liners, India HQ cities, hiring signals, and founder rosters.
  2. **Y Combinator Public Company Directory** (`https://www.ycombinator.com/companies`) for India-based YC companies (e.g., Razorpay, Groww, Meesho, Zepto, Clueso, Bolna AI, Nanonets, SigNoz, Appsmith, Kodo, OkCredit).
  3. **Wikipedia** (CC BY-SA 4.0) for verified headquarters, founding teams, and documented alma maters.
  4. **University / incubator / venture portfolio pages** (e.g., Peak XV, Elevation Capital, Blume Ventures, IIT alumni spotlights) when alma mater facts were missing from company homepages.
- **Explicit exclusions:** Did **not** scrape or copy data from **LinkedIn**, **Wellfound (AngelList)**, **Crunchbase**, or **Tracxn**, per their Terms of Service.
- **Selection rubric (6 criteria, scored `0–2` each, total `0–12`, cutoff `>= 8/12`; dataset scores span `8–12`):**
  1. Shipped, live product
  2. Builder-sized team (`2–200` band; early-to-growth priority)
  3. Visibly technical or product-led founder(s)
  4. India HQ or India-first team
  5. Public engineering blog, GitHub activity, or shipping signal
  6. Hiring / intern-friendly signal or verified funding / revenue traction
- **Grounding & null policy:** Every startup row requires `source_url` and `verified_at`; every founder row requires `source_url`. `scripts/seed.ts` validates every CSV row with Zod and aborts if metadata is missing (`apps/api/tests/seed-data.test.ts` asserts `@`-addresses never appear in `founders.seed.csv`). Unknown attributes remain `null` (never guessed): **142** of 326 founders have `college = null`, and **324** have `prev_companies = null` where public primary sources did not confirm them.
- **What a v2 ingestion pipeline would do:** Periodic DPIIT / Startup India registry sync, funding/launch RSS ingestion, and scheduled careers-page diffing to refresh `hiring_signal` and `verified_at` automatically.

---

## Email-finding method

- **Pipeline (implemented in `apps/api/src/services/emailfind/`):**
  1. Extract canonical domain from verified `startups.website` (`extractDomain`).
  2. Generate prioritized candidate patterns at runtime (`patterns.ts`): `first`, `first.last`, `f.last`, `firstl`, `first_last`, `first.m.last`, `first-last`, and `last`, with Indian multi-word name and leading/trailing initial handling (e.g., `R.K.`, `S.R.`). Candidate emails are never stored in Git CSVs.
  3. Run free DNS verification (`checkDomainDns` in `finder.ts`): MX record lookup (`node:dns/promises`), SPF TXT check, and free/disposable provider filtering.
  4. Optional non-invasive catch-all probe against a synthetic nonexistent address (`dakiya-nonexistent-<timestamp>@domain`) over TCP port 25.
- **What I actually ran (`2026-12-05T17:28:09.993Z`, saved in [data/email_sample_report.md](data/email_sample_report.md)):**
  - **25** real Indian startup domains tested (including Sarvam AI, TrueFoundry, Portkey, SigNoz, Appsmith, Composio, Setu, Juspay, Sprinto, Hasura, ToolJet, BrowserStack, Cutshort, Weekday, Unstop, Qure.ai, DeHaat, Porter, Postman, Freshworks, Chargebee, Darwinbox, Whatfix, LeadSquared, Zerodha).
  - Results: **24/25** MX valid, **24/25** SPF TXT valid, **1/25** no MX/SPF at check time (`dehaat.in` marked `invalid`), and **25/25** catch-all probes blocked/timed out (`unprobed` because TCP port 25 is blocked on consumer ISPs and serverless hosts).
  - **What I did not do:** Probe any individual real founder mailbox or send cold emails to real founders.
- **Cost per 1,000 founders (arithmetic checked Dec 2026):**
  - **Free tier (shipped):** DNS MX/SPF + pattern generation = **₹0** (included in hosting). Cannot distinguish catch-all domains from mailbox-verified addresses.
  - **Paid verification API tier (before external send):** Published pay-as-you-go list prices (checked Dec 2026):
    - **NeverBounce** (`neverbounce.com/pricing`) & **Bouncer** (`usebouncer.com/pricing`): **$8.00 per 1,000 verifications** ($0.008/check).
    - **ZeroBounce** (`zerobounce.net/email-validation-pricing`): entry PAYG starts at **2,000 credits for $39.00** ($0.0195/check, i.e., **$19.50 per 1,000** at minimum volume; lower per-1,000 rates apply at 10k+ packs).
  - **Math per 1,000 founders:**
    - Verifying **top 2 patterns** (`first@`, `first.last@` = `2,000` checks): **$16.00** on NeverBounce/Bouncer (up to **$39.00** at ZeroBounce minimum PAYG pack rate).
    - Verifying **all 6 standard patterns** (`6,000` checks): **$48.00** on NeverBounce/Bouncer (up to **$117.00** at ZeroBounce minimum PAYG rate). Skipping invalid-MX domains and non-billed catch-all unknowns reduces effective spend further.
  - **Hunter-class finder plans ($34+/mo):** Skipped intentionally because curated official sites + verified domains + runtime pattern priors already produce grounded candidates at ₹0 without third-party database lock-in.
- **Compliance:** Aligned with India's **DPDP Act 2023** (public business contact context, data minimization, opt-out respect), website `robots.txt`/ToS rules, API rate limiting (`180` req/min global limiter on `/api`), and hard server-enforced self-only test sending.

---

## Matching and personalisation

- **Explainable ranking formula (`apps/api/src/services/rank/scorer.ts`):**
  ```text
  score = 0.30 * sector_fit
        + 0.25 * shared_background   // exact college, alumni family alias, ex-company, hometown/city alias
        + 0.20 * skill_overlap       // user skills ∩ startup tech_tags (BM25-weighted)
        + 0.15 * stage_role_fit      // early-stage friendliness, hiring_signal, team size band
        + 0.10 * interest_overlap
  ```
  Tie-breakers prioritize startups with an active `hiring_signal` and more recent `verified_at` dates. Search combines SQL `pg_trgm` trigram similarity with TypeScript matching.
- **Why these weights:** Sector fit (`0.30`) prevents noisy cross-domain outreach; shared background (`0.25` using Indian alumni-family normalization such as `IIT`, `IIIT`, `NIT`, `BITS`, `VIT`, `IIM`, `IISc`, `DTU`, `NSUT` and city normalization like `Bangalore → Bengaluru`, `Bombay → Mumbai`) drives reply probability without overriding domain relevance; skill overlap (`0.20`) ensures proof-of-work projects actually fit the stack; stage/role fit (`0.15`) steers students toward hiring builder teams; interest overlap (`0.10`) breaks near-ties.
- **Explainability & golden tests:** Every component emits `{ value, reasons[] }`, surfacing the top human-readable reasons in `/people` and a `replyLikelihood` tier (`high` / `medium` / `exploratory`). Covered by 5 golden ranking test cases + trigram tests in [apps/api/tests/rank.test.ts](apps/api/tests/rank.test.ts).
- **Keeping emails true ([composer.ts](apps/api/src/services/compose/composer.ts) & [validator.ts](apps/api/src/services/compose/validator.ts)):**
  - Structure (`<= 110` words, subject `<= 8` words): 1-sentence shared-fact opener → intro + 1 stack-relevant proof-of-work project link → 1 verified startup/founder detail → 1 low-friction ask (`call`, `feedback`, or `intro`) → sign-off, plus Day 5 and Day 12 grounded follow-ups. Tone variants: `warm`, `direct`, `formal`.
  - Every sentence tracks `factIds` / `founderFact`. `validateAndGroundEmail()` extracts capitalized entities, numbers, and URLs, rejects banned clichés (`"i hope this email finds you well"`, `"passionate"`, `"synergy"`, `"internship please"`, `"great meeting you"`), and flags anything absent from the sender's confirmed facts or target startup/founder row.
  - **Concrete blocked example (verified in `apps/api/tests/compose.test.ts`):**
    - Drafted sentence: *"I previously interned at Google and scaled queries by 400% at https://fake-portfolio.example.com."* (for a user whose confirmed facts only contain `IIIT-DM Kurnool`, `Tessera-RAG`, `TypeScript`, and `RAG`).
    - Validator output: `lint.ok = false`, `ungroundedTokens = ["Google", "400%", "https://fake-portfolio.example.com"]`. In `/review`, the sentence gets a red underline and **Approve** remains disabled until removed or backed by a confirmed fact.

---

## Tools and AI used

- **Antigravity:** Used spec-first around `PROJECT_SPEC.md` to scaffold the pnpm monorepo, build backend services/routes, refactor the frontend, curate verification tests (`Vitest` + `Playwright`), and diagnose Vercel Services + Neon deployment issues. Every diff, migration, CSV, and documentation edit was reviewed against `PROJECT_SPEC.md`.
- **Models & zero-key policy:** Hosted production runs **100% deterministically with zero paid LLM API keys (`OLLAMA_URL=""`)**. Locally, optional **Ollama** (`qwen2.5:7b-instruct` or `llama3.2:3b`) provides an optional CV parsing fallback and prose polish step — always verified post-generation by `validateAndGroundEmail()`, which falls back to deterministic output if the model hallucinates.

---

## Tech stack and architecture

```mermaid
flowchart TB
  User["Student / Applicant Browser"] --> Web["Vercel Service: apps/web (React 18 + Vite + Tailwind + @fontsource)"]
  Web -->|/api/* same-origin HTTPS| Api["Vercel Service: apps/api (Node + Express + Zod)"]
  Shared["packages/shared (Zod Schemas + Types)"] --> Web
  Shared --> Api
  Api --> DB[("Neon PostgreSQL 16 + pg_trgm (Drizzle ORM)")]
  Api --> Files["Bundled Reports (email_sample_report.md, sources.md)"]
  Api -.->|optional local OLLAMA_URL| Ollama["Local Ollama"]
  Api -->|self-only test-send| SMTP["SMTP (Mailpit locally / Ethereal / user SMTP)"]
```

- **Database:** PostgreSQL 16 + `pg_trgm` GIN indexes on **Neon** free tier (Docker Compose locally), queried cleanly via **Drizzle ORM** (`apps/api/src/db/schema.ts`, pooled connections via `DATABASE_URL_POOLED` in serverless environments).
- **Backend:** Node 20+, Express 4, Zod, `pdf-parse` + `mammoth` (`multer` memory upload capped at `4 MB` on Vercel / `5 MB` locally with magic-byte verification), Nodemailer.
- **Frontend:** React 18, TypeScript, Vite 6, React Router 7, TanStack Query 5, self-hosted Hanken Grotesk + Newsreader fonts, Three.js + Rapier3D + GSAP on Landing (`/`), and a paper-and-ink workspace across `/onboard`, `/people`, `/review`, `/pipeline`, and `/method`.
- **Deployment architecture:** Single Vercel project using **Vercel Services** ([vercel.json](vercel.json)) so `/api/*` and frontend routes share one origin (`httpOnly` cookies work cleanly without cross-site CORS workarounds), with [ensure-shared-build.mjs](scripts/ensure-shared-build.mjs) coordinating concurrent workspace TypeScript builds.

---

## Costs

- **Running cost today:** **₹0 / month**
  - Hosting: Vercel free tier (`apps/web` + `apps/api` under Vercel Services)
  - Database: Neon PostgreSQL free tier
  - LLM / NLP: Deterministic engine (`₹0`), optional local Ollama (`₹0`)
  - Email testing: Local Mailpit (`₹0`) / free Ethereal or user-supplied SMTP
- **Estimated monthly cost at 1,000 active users** (assuming each user generates ~20 drafts/month across a rotating set of ~5,000 unique target founders/month):
  1. **Web + API Hosting & Managed Postgres:** Vercel Pro ($20/mo base) + Neon Launch / entry paid compute & storage (~$19/mo) = **~$39/mo** (`$0.039/user/mo`).
  2. **Hosted LLM Polish (optional):** `20,000` drafts/mo × (`~600` input + `~200` output tokens) = `12M` input + `4M` output tokens/mo. On small open-weight hosted endpoints (~$0.10–$0.20 per 1M tokens) ≈ **$1.60–$3.20/mo** (or **$0** using deterministic-only mode).
  3. **Paid Email Verification (only if enabling external outreach):** `5,000` unique founders/mo × top 2 patterns (`10,000` checks) at **$8.00/1,000** (NeverBounce/Bouncer rate) = **$80/mo** uncached; with a 30-day shared founder-domain verification cache across users, repeat lookups cut API volume roughly by 50–70% (**~$24–$40/mo**).
  4. **Scheduled Data Refresh:** Weekly lightweight cron checking domain availability & careers pages across ~1,000 startups = **< $5/mo**.
  - **Total at 1,000 active users:** **~$65–$127 / month** (**~$0.065–$0.127 per user/month**, roughly **₹5.5–₹11 per user/month**), while keeping the deterministic `₹0` baseline intact.

---

## Limitations and trade-offs

- **Free-tier cold starts & serverless payload cap:** Serverless cold starts add brief initial latency on idle API invocations, and file uploads on Vercel are capped at `4 MB` (versus `5 MB` locally) due to Vercel's `4.5 MB` request body limit.
- **Intentionally small, curated dataset:** `135` startups / `326` founders prioritized verified `source_url` accuracy and zero guessed fields over bulk unverified scraping (`142` missing colleges left explicitly `null`).
- **Catch-all domains & TCP port 25 blocks:** Free DNS checks validate MX & SPF (`24/25` domains) but cannot confirm individual mailboxes on catch-all domains or where outbound port 25 is blocked without paid verification APIs.
- **Deterministic phrasing trade-off:** The deterministic composer guarantees sentence auditability and zero hallucinated facts, at the expense of less stylistic variety than large frontier models.
- **No direct Gmail/Outlook OAuth send & no OCR on scanned PDFs:** Cold blasts are intentionally omitted per assignment scope (`403` enforced on non-self test-sends); scanned image-only PDFs return a helpful error guiding users to upload a text PDF/DOCX or paste CV text.
- **What I cut intentionally:** Bulk directory/social scraping (ToS compliance), automated email cadence blasting (deliverability/DPDP compliance), paid LLM API dependencies, `pgvector` semantic ranker (deferred cleanly to v2 alongside reply-weight feedback), and heavy drag-and-drop kanban boards in favor of a scannable pipeline table.

---

## Beyond the product (brownie points)

- **Built today:** Reply-likelihood badge (`high` / `medium` / `exploratory`) derived from shared-background strength, plus grounded **Day 5 and Day 12 follow-up templates** alongside every initial draft and manual pipeline state tracking (`draft` → `approved` → `test_sent` → `sent` → `replied` → `call_booked` / `closed` / `no_reply`).
- **Next product & engineering roadmap:**
  - **"What to say after they reply" grounded response helper** seeded with founder thread context.
  - **Proof-of-work repo selector:** Inspect GitHub READMEs / languages automatically to attach the repo closest to each startup's `tech_tags`.
  - **Founder timing triggers:** Monitor official engineering blogs, launch posts, and careers pages for intern-role openings to boost timely matches.
  - **Feedback-driven ranking:** Learn rank weights (`0.30 / 0.25 / ...`) from real reply conversions and track A/B subject performance.
  - **Production sending infrastructure:** Queue-based per-domain throttling (Vercel Queues / BullMQ), sender warm-up guardrails, bounce webhook ingestion, and a global DPDP opt-out suppression list.
- **If I were building Proofr:** Student outreach succeeds best as a **B2C proof-of-work wedge** ("show real projects, prove you read the startup's stack, never ship generic GPT cover letters") that compounds into a **B2B curated-talent signal network** — founders gladly pay for high-signal engineers who understand their codebase rather than filtering 1,000 identical applications. Distribution starts organically via campus developer clubs, hackathon cohorts, and open-source project showcases.
