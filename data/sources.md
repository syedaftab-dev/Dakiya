# Data Sources & Verification Log

All rows in `startups.seed.csv` and `founders.seed.csv` were curated and cross-checked on `2026-12-05` using public, ToS-compliant sources.

## Sources Used
1. **Official company websites & About/Team/Careers pages** (primary source for domain, product one-liner, India HQ, and founder roster).
2. **Y Combinator Public Company Directory** (`https://www.ycombinator.com/companies`) for India-based YC startups (e.g., Razorpay, Groww, Meesho, Zepto, Clueso, Bolna AI, Nanonets, SigNoz, Appsmith, Kodo, OkCredit).
3. **Wikipedia lists & articles on Indian startups and founders** (CC BY-SA 4.0) for verified HQ, founding team, and publicly documented alma maters.
4. **Official university/incubator spotlights & venture portfolio pages** (e.g., Peak XV, Elevation Capital, Blume Ventures, IIT alumni pages) for founder education when missing on the company homepage.

## Sources Explicitly NOT Used
Per `PROJECT_SPEC.md` and site Terms of Service, we **did not** scrape or copy data from:
- LinkedIn
- Wellfound (AngelList)
- Crunchbase
- Tracxn

## Grounding & Unknown-Field Policy
- Every row in `startups.seed.csv` includes `source_url`, `verified_at` (`2026-12-05`), and `rubric_score` (0–2 across 6 criteria: live product, team band, technical/product leadership, India HQ/India-first, public engineering/product signal, and hiring/intern signal; cutoff `>= 8/12`).
- Every row in `founders.seed.csv` includes `source_url`.
- Any field not explicitly verified in the cited public sources (`college`, `prev_companies`, `hometown`, `founded_year`) is left **blank (`null`)** — never guessed or synthesized.
- Guessed personal emails are **never** stored in git CSVs. Candidate patterns are generated at runtime by `scripts/seed.ts` / `scripts/guess-emails.ts` solely for display and educational verification.
