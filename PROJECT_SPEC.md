# Dakiya — cold outreach to India's startups

> Drop this file in the repo root. Point every Antigravity agent at it. It is the single source of truth.
> Assignment: Proofr Full-Stack Tech Internship. Deadline **Mon 7 Dec 2026, 6 PM IST**. Build target: working end-to-end flow on a real sample, frugal, no paid API keys.

"Dakiya" (डाकिया) = postman. Tagline: **"Write to founders like you actually read their work."**

---

## 0. Win conditions (what the evaluators score)

| They score | What we ship to win it |
|---|---|
| Working tool, end to end | Upload CV → facts → ranked startups/founders → grounded email → review/edit → test-send to self → pipeline tracking. Seeded with a real sample, deployed, 1 demo account pre-loaded. |
| Judgment (Doc) | Honest trade-offs. Say what is verified vs. unverified. Never fake data. |
| Data + founder emails | 100–150 hand-verified startups, every row has `source_url`. Email method proven on a real sample of ~25 domains (MX + catch-all + pattern), with cost per 1,000. |
| Engineering + frugality | ₹0 stack. Deterministic core, LLM optional. Tests. Clean README. Rate limits. No secrets in repo. |
| Product thinking | "Grounded emails" (every claim traces to a fact), explainable ranking, reply-likelihood hints, follow-up cadence. |
| UI/UX | Calm, editorial, letter-on-paper. Not purple, not gradient, not SaaS-card soup. |

**The one memorable thing:** the Review screen. The email is a *letter on paper*; every personal claim in it is underlined, and hovering/clicking it lights up the exact fact + source it came from on the left. Unsupported sentences get flagged and can't be approved. Nobody else will have this.

---

## 1. Stack (PERN, all free tier)

| Layer | Choice | Why |
|---|---|---|
| DB | PostgreSQL (Neon free) + `pg_trgm` | Fuzzy search, free, hosted. `pgvector` optional. |
| API | Node 20 + Express + TypeScript + Zod | Brief says PERN-compatible. Zod = typed validation. |
| ORM/migrations | Drizzle ORM + drizzle-kit | Light, SQL-first, easy to explain in walkthrough. |
| Web | React 18 + Vite + TypeScript + React Router + TanStack Query | Fast, simple. |
| Styling | Tailwind with a **custom token theme** (below) + a few hand-written CSS files for the letter/postmark components | Tailwind defaults = template look; we override everything. |
| CV parsing | `pdf-parse` (+ `mammoth` for docx) → rule-based section parser → optional LLM JSON extraction | Works with zero models. |
| LLM (optional) | **Ollama** (`qwen2.5:7b-instruct` or `llama3.2:3b`) via `OLLAMA_URL` | Open-source, no key. Used for CV extraction fallback + email polish. |
| Email composer | **Deterministic grounded template engine** (default) + optional Ollama polish | Hosted demo must work with no LLM. Honest in Doc. |
| Ranking | Pure TS weighted scorer + BM25/Jaccard on normalized tags | Explainable, free, fast. Optional precomputed MiniLM embeddings later. |
| Test send | Nodemailer → **Mailpit** locally / Ethereal (free fake SMTP) or user's own Gmail app password | No API key needed. |
| Hosting | Vercel (web) + Render free (API) + Neon (DB) | All free. Add cron ping to avoid cold start, or note it in Doc. |
| Monorepo | `pnpm` workspaces: `apps/web`, `apps/api`, `packages/shared`, `data/` | One repo, shared Zod types. |

---

## 2. Repo layout

```
dakiya/
  AGENTS.md              # = this spec (short pointer)
  README.md              # setup in <5 min, screenshots, demo creds
  .env.example           # NO secrets. Only names + safe defaults.
  data/
    startups.seed.csv    # curated, with source_url + verified_at per row
    founders.seed.csv
    sources.md           # where every row came from + licence/terms note
    email_sample_report.md  # real run: 25 domains, results table
  apps/
    api/  (src/routes, services/{cv,rank,compose,emailfind,send}, db, tests)
    web/  (src/pages, components, styles)
  packages/shared/       # zod schemas + types
  scripts/
    seed.ts  verify-domains.ts  guess-emails.ts
```

---

## 3. Data model (Postgres)

```sql
users(id uuid pk, email text unique, pw_hash text, name text, created_at)

profiles(id, user_id fk, raw_text text, cv_filename text, parsed jsonb,
         confirmed boolean default false, updated_at)
-- parsed shape: {education[], experience[], projects[], skills[], interests[],
--                hometown, college, graduation_year, links{}}

facts(id, user_id fk, kind text, value text, source text, weight real)
-- kind: college|city|hometown|company|skill|project|interest|domain
-- source: 'cv'|'answer'. These are the ONLY things an email may claim about the user.

startups(id, name, slug unique, website, domain, one_liner, sector text[],
         stage text, hq_city text, founded_year int, team_size_band text,
         tech_tags text[], hiring_signal text, source_url text not null,
         verified_at date not null)

founders(id, startup_id fk, name, role, college text, prev_companies text[],
         hometown text, city text, linkedin_url text, twitter_url text,
         bio text, source_url text not null)

email_candidates(id, founder_id fk, address text, pattern text,
                 status text,        -- unverified|domain_ok|catch_all|risky|invalid
                 mx_ok boolean, catch_all boolean, checked_at, notes)

matches(id, user_id fk, founder_id fk, score real, rank int,
        breakdown jsonb,   -- {sector:.., background:.., skills:.., stage:.., interests:..}
        reasons text[],    -- human sentences, shown in UI
        created_at, unique(user_id, founder_id))

drafts(id, match_id fk, subject text, body text, claims jsonb,
       -- claims: [{sentenceIdx, factIds[], founderFact}]
       status text,        -- draft|approved|test_sent|sent|replied|call_booked|closed|no_reply
       lint jsonb, updated_at)

events(id, draft_id fk, type text, note text, at timestamptz default now())
```

Founder emails are **candidates, never real-world sends.** Seed file stores *names and domains*, the pipeline generates candidate addresses at runtime. Do not commit guessed personal emails for real people to the public repo.

---

## 4. Screens (map 1:1 to the brief's table)

1. **Landing** `/` — one-screen pitch, live mini-demo strip (static, no video needed), CTA "Start with your CV".
2. **Add your background** `/onboard` — 3-step left panel (CV drop → 2 short questions → interests). Right panel **"What Dakiya read"** fills live with extracted facts; every fact is an editable chip; user must confirm. (This is the Mapped pattern; we make facts editable and show source: *CV* or *You said*.)
3. **Find the right people** `/people` — ranked table: Rank · Person · Role · Startup · City · **Why** (top 1–2 reasons as plain text, e.g. "Also IIIT alumnus", "Builds in LLM tooling like Tessera-RAG"). Filters: sector, stage, city, hiring signal. Count "128 founders ranked for you".
4. **Profile view** `/people/:id` — slide-over (not a new page): founder bio, prior companies, college, startup one-liner, tech tags, **source link**, match breakdown bars with the reasons, "Draft email" button.
5. **Review and send** `/review` — the signature screen (below).
6. **Track outreach** `/pipeline` — kanban-less simple table with status stepper per row (Drafted → Test-sent → Sent → Replied → Call), notes, next-follow-up date, tiny funnel counts on top. "Mark as sent" is manual (we never send to real founders).
7. **Data & method** `/method` — public page: how many startups, sources, email-finding method, cost per 1,000. Evaluators click this. Shows we're honest.

### Review screen spec (the memorable thing)

```
┌ left 38% ─────────────────┬ right 62% ───────────────────────────┐
│ Why this person            │  Subject  [editable line]            │
│ ▸ Evidence (fact chips)    │  ┌ paper (serif, 62ch) ─────────────┐│
│   [IIIT alumnus]  ←→ CV    │  │ Hi Riya,                         ││
│   [Tessera-RAG]   ←→ CV    │  │ I'm a final-year IIIT student... ││
│   [LLM agents]    ←→ them  │  │  (underlined = grounded claim)   ││
│ ▸ About them (source link) │  │ ...                              ││
│ ▸ Checks                   │  └──────────────────────────────────┘│
│   ✓ 96 words ✓ 1 ask       │  [Regenerate] [Tone ▾] [Approve]     │
│   ✓ every claim grounded   │  [Send test to me]                   │
└────────────────────────────┴──────────────────────────────────────┘
```
- Hover a underlined phrase → matching chip on the left glows + shows source (CV line / founder page URL).
- Any sentence with a claim that has no fact → red dotted underline + "Not in your profile or theirs". **Approve disabled** until removed.
- Queue rail at bottom: next/prev person, "Approve & next" (keyboard: `A`, `J/K`).
- Generation is async w/ progress ("Writing 12 of 20") like Mapped, but ours streams drafts in as they finish.

---

## 5. Ranking (explainable, deterministic)

```
score = 0.30·sector_fit
      + 0.25·shared_background     // college/alumni network, hometown, city, same ex-employer
      + 0.20·skill_overlap         // user skills ∩ startup.tech_tags (BM25-weighted)
      + 0.15·stage_role_fit        // intern-friendly stage, hiring_signal, team size band
      + 0.10·interest_overlap
```
- Each component returns `{value, reasons[]}`. UI shows the top 2 reasons by `weight×value`.
- Alumni network map: normalize IIT/NIT/IIIT/BITS/VIT/etc. (alias table) so "IIIT-DM Kurnool" ≈ "IIIT" family gets a smaller score than exact college.
- Tie-break: `hiring_signal` then recency of `verified_at`.
- Unit tests with 5 golden cases (assert top-3 order for fixed profile). Mention in Doc.
- v2 (Doc only): MiniLM embeddings precomputed into pgvector for semantic sector fit; learn weights from reply data.

---

## 6. Email composer (grounded, not generic)

**Pipeline:** `facts + founder + startup` → pick **1 opener fact** (highest shared-background reason) + **1 proof-of-work fact** (project/skill closest to startup's tech tags) → fill structure → lint → (optional) Ollama polish **with a constraint prompt** → re-lint.

Structure (≤ 110 words):
1. Opener: the true shared thing (1 sentence).
2. Who I am + proof of work with a link (1–2 sentences).
3. Why this startup: one specific fact from `startups.one_liner`/`founders.bio` (1 sentence).
4. Ask: one low-friction ask (15-min call or "can I send a 1-pager on X?"). Never "internship please".
5. Sign-off.

**Grounding validator (hard rule):**
- Every sentence is tagged with `factIds` (user) and/or `founderFact` (startup/founder column).
- Extract capitalized entities, numbers, URLs from the final text; each must appear in the allowed fact set or the sentence is flagged.
- LLM polish may only rephrase; if validator fails, discard polish and keep deterministic version.
- Lint bans: "I hope this email finds you well", "passionate", "synergy", superlatives about the founder, fake mutual connections, claiming a meeting/event not in facts.
- Subject: `<shared thing> + <who I am>`, ≤ 8 words.

Variants: `tone: warm|direct|formal`, `ask: call|feedback|intro`. Follow-up template generated at day 5 and day 12, still grounded.

---

## 7. Founder email method (document + prove on a sample)

Pipeline (all in `services/emailfind`):
1. **Domain** from `startups.website` (verified manually).
2. **Pattern candidates**: `first`, `first.last`, `f.last`, `firstl`, `first_last`, `last`. Ranked by priors (small Indian startups: `first@` and `first.last@` dominate; verify per-domain from any public address seen on the site, e.g. `hello@`, `careers@`, press pages).
3. **Domain checks (free, DNS only):** MX lookup, SPF presence, catch-all probe (is mailbox-level checking even meaningful?), disposable/free-provider filter.
4. **Mailbox verification:**
   - *Free tier we implement:* MX + catch-all classification + pattern evidence from public pages. Outputs `status` + confidence. Does **not** send mail and does **not** probe individual real mailboxes.
   - *Paid tier we describe:* hand candidates to a verification API (ZeroBounce / NeverBounce / Bouncer class) for mailbox-level checks, keep only `valid`.
5. **Run it on a real sample** (~25 domains from our DB) and save `data/email_sample_report.md`: domains, MX ok, catch-all, pattern chosen, confidence. A real table beats claims.

**Cost per 1,000 founders (put in Doc, with the arithmetic):**
- Free pipeline: DNS + pattern generation ≈ ₹0 (hosting cost only). Accuracy limited: catch-all domains can't be confirmed.
- Paid verification: public list prices (checked Nov 2026) land roughly **$8–13 per 1,000 verifications** at small volume (NeverBounce/Bouncer ≈ $8 per 1,000; ZeroBounce pay-as-you-go ≈ $12.90 per 1,000 at 10k).
- If you verify the top 2 patterns per founder → 2,000 checks per 1,000 founders ≈ **$16–26**. Verify all 5–6 patterns → ≈ $40–78. Catch-all domains return "unknown/catch-all"; many vendors don't charge for unknowns, so real spend is lower.
- Add Hunter-type finder ($34/mo class plans) only if no pattern evidence exists. Say what it buys and why we skipped it.
- **Compliance note (Doc):** India's DPDP Act 2023 + each site's ToS. Use public business contact data, honour opt-outs, rate-limit, no scraping against robots/ToS, no sending in this assignment.

---

## 8. Data sourcing (be honest, be real)

Target: **100–150 startups, ~250 founder rows**, rather than thousands. Quality > size.

Sources (check each one's terms; record in `data/sources.md`):
- Startup/company official sites (About, Team, Careers), the safest primary source.
- Public company directories that allow reuse (e.g. YC's public company directory for India-based companies, Wikipedia lists of Indian startups/unicorns, government DPIIT/Startup India published lists, open datasets on Kaggle/GitHub with clear licences).
- Founder public pages (personal site, GitHub, X) and press interviews for college/previous-company facts.
- Do **not** scrape LinkedIn, Wellfound, Crunchbase, Tracxn or anything whose ToS forbids it. Write that sentence in the Doc.

Selection rubric ("startups I'd want to work at"): product shipped and live, 2–200 people, founder visibly technical or product-led, India HQ or India-first, engineering blog/GitHub activity, funding or revenue signal, hiring or intern-friendly signal. Score each 0–2 on 6 criteria in the CSV (`rubric_score`), keep ≥ 8/12. Publish the rubric on `/method`.

**Rule for every agent: never invent a startup, founder, college or fact.** If a field is unknown, leave it null. Each row needs `source_url` + `verified_at`.

Suggested sector mix: AI/dev-tools, fintech, SaaS (B2B), consumer, climate/agri, health, logistics, hiring/career-tech (closest to Proofr's world).

---

## 9. Design system — "Postmark"

**Brief wins:** no purple, no gradients, no AI-slop; follow the reference's calm light, table-centric product feel.

Concept: a post office counter. Paper, ink, a postmark. Utilitarian and warm; the letter is the hero.

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#F3F5F8` | App background (cool grey, matches reference's light feel) |
| `--sheet` | `#FFFFFF` | Letter, tables, panels |
| `--ink` | `#16222E` | Text |
| `--stamp` | `#1F5C8B` | Primary actions, links, grounded-claim underline |
| `--postmark` | `#B8352A` | Rank mark + errors/ungrounded only. Used sparingly |
| `--rule` | `#D5DCE5` | Hairlines, table rows |
| `--ok` | `#2D7A57` | Verified/confirmed states |

Type: **Hanken Grotesk** (UI) + **Newsreader** (the letter, 62ch, line-height 1.65). Two families, clearly different. Self-host via `@fontsource` (no external requests).

Rules:
- Tables as tables. No grid of identical rounded cards. Radius scale: 2px (inputs/chips), 6px (panels), 999px only for the postmark.
- **Postmark rank**: rank number inside a thin double-ring circle (SVG), slightly rotated −6°, stamp ink. That's the brand mark and repeats in the logo. Don't repeat it elsewhere.
- No eyebrow ALL-CAPS labels, no `A · B · C` meta strings, no numbered 01/02/03 unless it is truly a sequence (onboarding steps are).
- Motion: one moment only. On first "People" load, rows settle in with a tiny stagger like letters dropping in a tray. Everything else responds to user action (chip highlight, panel slide). Honour `prefers-reduced-motion`.
- Copy: plain verbs, sentence case. "Draft email", "Approve", "Send test to me", "Mark as sent". Errors say what happened and what to do. Empty states invite action ("No founders match. Loosen the city filter.").
- Accessibility floor: visible focus rings, 4.5:1 contrast, keyboard flow on Review, mobile layout stacks Review into tabs (Evidence / Letter).

---

## 10. API (REST, Zod-validated)

```
POST /api/auth/signup | login | logout
POST /api/profile/upload        (multipart pdf/docx) → parsed + facts
PATCH /api/profile/facts        (edit/confirm chips)
POST /api/profile/answers       (hometown, school, interests)
POST /api/match/run             → ranks all founders for user
GET  /api/people?sector&stage&city&q&cursor
GET  /api/people/:id
POST /api/drafts/generate       {founderIds[], tone, ask}  (SSE progress)
PATCH /api/drafts/:id           (edit subject/body → re-lint)
POST /api/drafts/:id/approve
POST /api/drafts/:id/test-send  (to the user's own email only; server enforces)
PATCH /api/drafts/:id/status    (sent|replied|call_booked|no_reply + note)
GET  /api/pipeline
GET  /api/method/stats          (counts, sources, email-sample summary)
```
Guards: test-send recipient must equal the logged-in user's email; global rate limit; file size/type limits; Helmet; no secrets logged.

---

## 11. Build order and clock (now → Mon 6 PM IST)

| When (IST) | Goal |
|---|---|
| Sat night | Repo + schema + seed pipeline. Start data curation (target 60 startups tonight). |
| Sun morning | CV parse + facts + onboarding screen. Ranking + People table. |
| Sun afternoon | Composer + validator + Review screen (the signature). |
| Sun evening | Pipeline + test send + `/method`. Finish data to 100+. Run email sample report. |
| Mon morning | Deploy, seed prod, README, screenshots, record 2-min demo. Write Doc. |
| Mon 1 PM | **Feature freeze.** Fresh-clone test on another machine. |
| Mon 3 PM | Submit on Tally. 3-hour buffer. Do not wait for 6 PM. |

---

## 12. Definition of done

- [ ] Fresh clone → `pnpm i && pnpm dev` works with only `.env.example` copied
- [ ] Demo account pre-seeded; full flow < 90 seconds
- [ ] ≥ 100 startups, every row has `source_url` + `verified_at`
- [ ] `email_sample_report.md` real, ≥ 20 domains
- [ ] Grounding validator blocks an invented claim (test exists)
- [ ] Test-send reaches own inbox; real founders impossible to email (server-enforced)
- [ ] No secrets in git history (`gitleaks` clean)
- [ ] Lighthouse a11y ≥ 90 on Review + People
- [ ] README with screenshots, architecture diagram, trade-offs
- [ ] Methodology Google Doc: public link, headings in the brief's exact order
- [ ] Tally form: tool link, GitHub, Doc, DB/email note, hours spent
- [ ] You can explain every file in a walkthrough. Read the code before submitting.
