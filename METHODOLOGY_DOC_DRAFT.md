# Methodology Doc skeleton (paste into a Google Doc, share "Anyone with the link")

Headings must stay in this exact order. Replace every [BRACKET] with real facts. Delete anything you did not actually build.

## Approach
- Problem as I understood it: students and early-career engineers cold-email founders blind; generic emails get ignored; the hard parts are finding relevant people, knowing what you share, and writing something true.
- What I built: Dakiya, flow = CV → facts → ranked founders → grounded email → review → test send → tracking.
- How I went from a minimal brief to a product: I used Mapped end to end, mapped its five screens to my five screens, then changed two things on purpose: (1) editable, sourced facts, (2) every claim in an email traces to a fact.
- Decisions I made without being told: [auth style], [no real sends], [deterministic-first composer].

## Data sourcing
- [N] startups, [M] founders. Sources: [list]. Terms checked for each. Not used: LinkedIn, Wellfound, Crunchbase, Tracxn (ToS).
- Selection rubric: 6 criteria scored 0–2, cutoff ≥ 8. [paste rubric]
- Every row has `source_url` and `verified_at`. Unknowns left blank, never guessed.
- What a bigger version would do: [DPIIT list + funding news feed + careers-page change detection].

## Email-finding method
- Pipeline: domain → pattern candidates → DNS checks (MX, SPF, catch-all) → mailbox verification via API.
- What I actually ran: [N] domains, results: [x] MX ok, [y] catch-all, [z] no MX. Table in repo: `data/email_sample_report.md`.
- What I did not do: probe individual real mailboxes or send mail.
- Cost per 1,000 founders: free tier ₹0 but cannot confirm catch-all domains. Paid verification at published list prices of roughly $8–13 per 1,000 checks; verifying the top 2 patterns per founder costs about $16–26 per 1,000 founders; all patterns about $40–78. [Re-check vendor prices before submitting and cite the pages.]
- Compliance: DPDP Act 2023, site ToS, opt-out handling, rate limits.

## Matching and personalisation
- Score = 0.30 sector + 0.25 shared background + 0.20 skills + 0.15 stage fit + 0.10 interests. Why these weights: [your reasoning, a few lines].
- Every score is explainable: the UI shows the reasons behind the rank.
- Keeping emails true: each sentence maps to a fact; a validator blocks any entity or number not in the allowed set; ungrounded sentences cannot be approved. Show one blocked example.
- Personal, not templated: opener from the strongest shared fact, one proof-of-work link, one specific line about the startup, one small ask.

## Tools and AI used
- Antigravity for scaffolding and parallel agents, [others]. How I used them: spec-first, agent per module, I reviewed every diff, I wrote the data and this Doc.
- Models: [Ollama model] optional for CV extraction and phrasing polish; no paid keys. Hosted demo runs without any LLM.

## Tech stack and architecture
- PERN + TypeScript. Diagram: [paste Mermaid/PNG]. Why each choice: [short].

## Costs
- Running cost today: ₹0 (Vercel, Render, Neon free tiers, local/open-source models).
- At scale: [hosting], [LLM inference self-hosted vs hosted], [email verification per 1,000], [data refresh]. Give a per-1,000-users estimate and show the arithmetic.

## Limitations and trade-offs
- Free-tier cold starts. Small database by choice (quality over size). Catch-all domains unverifiable without paid tools. Deterministic composer sounds safer but less varied than a big model. No Gmail/Outlook OAuth sending yet. CV parsing fails on image-only PDFs.
- What I cut and why: [list honestly].

## Beyond the product (brownie points)
- Reply-likelihood hints from shared-background strength.
- Follow-up cadence and "what to say after they reply" drafts.
- Proof-of-work attachments: auto-pick the repo most relevant to the founder's stack.
- Founder-side signal: detect hiring posts, new launches, new funding as timing triggers.
- Feedback loop: learn ranking weights from replies; A/B subject lines.
- Scale: queue-based generation, per-domain send throttling, warm-up and deliverability monitoring, consent and opt-out registry.
- If I were the founder: [your point of view on direction for Proofr: B2C career agent vs B2B hiring tools; where distribution comes from].
