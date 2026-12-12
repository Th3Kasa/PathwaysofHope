# Map schema

Closed node types. Each card declares `type:` in frontmatter with one of these values.

- `route`: a page or API route (`src/app/**/page.tsx`, `route.ts`)
- `component`: a UI component (`src/components/**`)
- `lib-module`: a module under `src/lib/**`
- `external-service`: Stripe, Neon, Resend, Vercel Blob, Better Auth
- `content-fact`: a figure or claim shown on a page, sourced from `_shared/facts/`

Card frontmatter: `type`, `cluster`, `universe` (live, leftover or ghost), `status` (stub or done), `entity` (the owning source path).
