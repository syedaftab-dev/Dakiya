# Dakiya Agent Guidelines

See `PROJECT_SPEC.md` in the repository root — it is the single source of truth.

Core non-negotiable rules:
1. Stack: PERN (PostgreSQL, Express, React, Node) + TypeScript in `pnpm` workspaces.
2. Zero paid API keys. Only free-tier / open-source tools (optional local Ollama).
3. Never commit secrets to the repository.
4. Never invent startups, founders, colleges, emails, or facts; unknown = `null`. Every seeded startup/founder row requires `source_url` and `verified_at`.
5. Keep dependencies minimal. Write unit tests for core logic.
6. Test-send must only ever send to the logged-in user's own email (server-enforced).
