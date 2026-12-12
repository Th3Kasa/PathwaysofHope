<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Pathways of Hope: fundraising site

Next.js 16 (App Router), React 19, Tailwind 4, Stripe one-off and monthly donations, Neon Postgres with Better Auth for the admin portal, Resend, Vercel Blob. Deploys to Vercel. The site is for the Kapoeta Children's Shelter (South Sudan). What leaves this repo: the public site and donation flow.

## Where things live

| Folder | What it holds |
|---|---|
| `src/` | the code: `app/` (routes, API), `components/`, `lib/` (`@/` alias) |
| `map/` | system map of the code surface: read before changing a page or flow |
| `_shared/` | factory: mission facts, brand brief, auth schema. Read, never edited by a code change |
| `docs/` | specs, runbooks, the fact-check contract |
| `_tools/` | scripts: Blob-to-Neon migration, Vercel env setup, push (see warning below) |
| `public/` | static assets (toolchain-required, stays at root) |
| `outputs/screenshots/` | QA evidence images |
| `_archive/` | finished, dead, or superseded material. Nothing is deleted |

## Route by task

| If you are | Go to | Then |
|---|---|---|
| changing a page or component | `src/app`, `src/components`, `map/objects/` | read the object card for that surface |
| changing mission copy, figures or claims | `_shared/facts/kapoeta-facts.md` (source of truth) | then `docs/DATA-TO-FACT-CHECK.md` |
| touching donations, Stripe webhook, totals | `map/objects/donations/` | check the `goals` cluster too |
| touching the admin portal or auth | `map/objects/admin/`, `_shared/schemas/` | auth schema is applied by hand in Neon |
| touching the newsletter or Arabic translation | `map/objects/newsletter/`, `map/objects/i18n/` | |
| running a script or deploying | `_tools/` | scripts are not run by a code change |
| writing a spec or runbook | `docs/` (`docs/superpowers/` holds dated specs) | |
| checking the map or the layout | `map/AGENTS.md`, `map/CONTEXT.md` | |

## Rules

- Do not run `_tools/push.bat` from a worktree: it stages everything and pushes `origin main`.
- Mission figures come from `_shared/facts/kapoeta-facts.md` only.
- `.env*`, `.mcp.json` and `.claude/settings.local.json` stay as they are; do not open them to copy values.
- Skill trees under `.claude/skills` and `.agents/skills` are discovered at fixed paths: do not move them.
