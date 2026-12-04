# Plugin / Skill Registry

Vetting decisions per Alfred quality rules. Add one line per decision.

| Date | Tool | Decision | Notes |
|------|------|----------|-------|
| 2026-12-03 | `impeccable` (npx impeccable install, v0.1.35) | ✅ Approved | User-directed install. Installs skills + agents + hooks into `.claude/`. |
| 2026-12-03 | `design-taste-frontend` (Leonxlnx/taste-skill) | ⚠️ Approved with restrictions | User-directed. Automated scanner flagged CRITICAL (external downloads, indirect prompt injection; `library/sites.json` flagged malicious, 2 reference URLs blacklisted). Restriction: use as read-only design guidance only; never let it fetch/extract arbitrary external sites; never load `library/sites.json`. |
| 2026-12-03 | `oil-motion-effect` (oil-oil/oil-ui) | ✅ Approved | User-directed. Scanner: Gen Safe, Snyk Med. |
| 2026-12-03 | `humanizer` (blader/humanizer) | ✅ Approved | User-directed. Scanner: Gen Safe, Snyk Med. |
