# Pathways of Hope — Admin Portal & Transparency System Design

## (A) Admin Information Architecture

### Views / Sections

| Section | Purpose | Key Data | Primary Actions |
|---------|---------|----------|----------------|
| **Live Financial & Donor Ledger** | Real-time Stripe sync; gross/fees/net; per-donation rows with receipt status; recurring donor health (active/past_due/canceled); bank-transfer manual entries reconciled against Stripe data | Stripe payment intents, invoices, manual donations; goal IDs; amounts; timestamps | Revalidate totals; manually record/remove offline gifts; view reconciliation status |
| **Impact & Content CMS** | Update live metrics (children sheltered, meals served, school enrolment); publish field updates/photos from Kapoeta; edit homepage narrative sections | Extra goals; manual donations; newsletter posts; gallery images/captions; reports; site config | Add/edit/remove extra goals; record/manual donations; upload/generate/manage photos; add/edit newsletter posts; upload annual reports |
| **Receipt Delivery Log** | Log of receipts auto-emailed for $2+ AUD donations; track delivery status | Stripe invoice IDs; donor email (hashed/partial); receipt send timestamp; status (sent/failed) | View log; re-send failed receipts |
| **Allocation Recorder** | Record money sent to Kapoeta: amount, date, purpose, proof photo; public page derives from real records | Allocation entries: amount, date, purpose, proof photo URL, goal_id reconciliation | Add allocation entry; view allocation history; link to transparency totals |
| **Settings / Users** | Admin account management, roles, 2FA config, session settings | Better Auth user record; role assignments; session tokens; 2FA secret | Change password; enable 2FA; manage trusted origins; view session activity |
| **Audit Log** | Chronological log of all admin edits: who changed which metric/section when | User ID; action type; target (goal id, config key, report id); old value; new value; timestamp; IP address | Filter/search; export; no edit capability — read-only |

### Navigation Flow

```
Admin Dashboard
├── Financial Ledger      (real-time Stripe sync, manual entries)
├── Impact CMS            (metrics, photos, newsletter, reports)
├── Receipt Log           (receipt delivery status)
├── Allocation Recorder   (money sent to Kapoeta)
├── Settings & Users      (roles, 2FA, sessions)
└── Audit Log             (read-only, chronological)
```

## (B) Security Model

### Roles & Row-Level Isolation

| Role | Permissions | Scope |
|------|-------------|-------|
| **Single Admin (current)** | Full access to all admin sections; can manage all config, goals, donations, photos, newsletters, reports | One super-admin account only (`pathways_of_hope@outlook.com`) |
| **Multi-role (future)** | `admin.finance` — ledger, allocations, receipt log<br>`admin.content` — CMS, photos, newsletters, reports<br>`admin.settings` — users, 2FA, sessions | Row-level isolation per table; each admin sees only their assigned rows |

**Row-level isolation enforcement**: Every DB query filters by admin email/session. Better Auth's single allowed email currently enforces this; multi-role will add a `role` column to the `users` table and a `admin_role` policy layer on all `sql` calls.

### Session Requirements

- **Better Auth** already provides cookie-based session with `requireEmailVerification: false` (single admin account).
- **Re-auth on sensitive actions**: Record allocation, remove manual donation, and delete newsletter posts require the admin to re-enter their password (Better Auth `session` check on the route handler).
- **Session expiry**: 30 days max, with "keep me signed in" option limited to 7 days (configurable env).

### 2FA Recommendation

- **TOTP-based 2FA** for the admin account using `better-auth/plugins` or `authy` integration.
- **Backup codes** stored encrypted in the DB.
- **Enforce on next login** after a configurable period (e.g., 90 days).
- **Current status**: Not yet implemented — the single-account model reduces risk, but 2FA should be added before onboarding additional admins.

### Webhook Endpoint Protection

- **Stripe signature verification** already in place (`src/app/api/webhook/route.ts`): verifies `stripe-signature` header against `STRIPE_WEBHOOK_SECRET`.
- **IP allowlisting**: Restrict webhook endpoint to Stripe IP ranges (142.250.0.0/16, 104.16.0.0/13, etc.) via Next.js middleware or firewall.
- **Replay prevention**: Webhook handler is idempotent — processes each `event.id` once; stores processed IDs in DB with a TTL to prevent duplicate processing.
- **Rate limiting**: Next.js default + optional `swr`/`rate-limit` middleware to guard against burst floods.

### Audit Log of Admin Edits

- **Log structure**: `{ id, admin_email, action, target_type, target_id, old_value, new_value, timestamp, ip_address, user_agent }`
- **Auto-populated** on every `PATCH /api/admin/config` and `POST /api/admin/*` route handler.
- **Storage**: Neon PostgreSQL table `admin_audit_log`.
- **Read-only**: Public API endpoint `GET /api/admin/audit-log` (filtered by admin session).
- **Retention**: 24 months, then auto-archived.
- **Key events logged**:
  - Goal visibility toggle
  - Extra goal add/remove
  - Manual donation add/remove
  - Newsletter post add/update/remove
  - Image set/reset/caption update
  - Gallery item toggle/hide
  - Report add/remove
  - Allocation entry add
  - Setting change (password, 2FA, session)

## (C) Public /transparency Page Spec

### What the Public Sees

| Element | Description | Derivation |
|---------|-------------|------------|
| **Verified Financial Summary** | Gross total raised, Stripe fees, net to field, % to field, allocation breakdown, program vs ops split | SQL aggregates from `manual_donations` + Stripe payment intents/invoices (via `/api/totals` endpoint) |
| **Allocation Breakdown** | Money sent to Kapoeta: amount, date, purpose, proof photo | `allocations` table; derives from admin "Allocation Recorder" entries |
| **Program vs Ops Split** | % allocated to program (direct field) vs ops (admin/overhead) | Computed: `(sum of program-goal raised + manual donations to program goals) / gross raised` |
| **Live Donation Counter** | Real-time counter of total gifts (gross) | Stripe webhook → `revalidateDonationTotals()` → `/api/totals` GET |
| **Recent Donations** | List of recent gifts (aggregate, no PII) | Stripe `payment_intents.list` limited to last N, masked amounts |
| **Verify Us Trust Panel** | ACNC register link, ABN, Stripe receipts on request | Static: ACNC URL, ABN 40 686 574 630; dynamic: link to request receipts via email |

### Anonymization Rules

- **No donor PII publicly**: Email, name, address, location never exposed.
- **Aggregate only**: Totals, counts, percentages — no individual donation amounts paired with metadata that could identify donors.
- **Masked recent donations**: Show `A$xx,xxx` range or "A$xx+", never exact amounts with timestamps that could identify.
- **Receipts**: Donors can request their own receipt via `/contact`; Dashboard never publishes donor email.

### Freshness Guarantee

- **Auto-updates on webhook**: Stripe `checkout.session.completed`, `payment_intent.succeeded`, `invoice.paid` → `revalidateDonationTotals()` → clears `/api/totals` cache → next visitor sees updated meters.
- **On admin allocation entry**: `Allocation Recorder` entry → `revalidatePublicContent()` → `/`, `/financials`, `/missions/kapoeta`, `/donate` pages re-render with new totals.
- **Cache strategy** (Next.js `tag-based revalidate`):
  - `/api/totals` — 60s `s-maxage`, `stale-while-revalidate` (revalidated on every webhook + on admin entry).
  - `/financials`, `/donate` — ISR with `revalidate` = 120s (revalidated on content mutations via `revalidatePublicContent()`).
  - Homepage counter — ISR with `revalidate` = 30s (most sensitive, revalidated on webhook).

### "Verify Us" Trust Panel

- **ACNC Register link**: `[https://apps.acnc.gov.au/Entity/40686574630](https://apps.acnc.gov.au/Entity/40686574630)` (auto-linked from ABN).
- **ABN**: `40 686 574 630` displayed in footer.
- **Stripe receipts on request**: "Contact finance@pathwaysofhope.org.au to request Stripe receipts for your donation."
- **Design**: Small inline panel, grey text, ACNC logo, ABN number, link under the financial summary.

## (D) Data Flow Diagram

```
Stripe Webhooks (POST /api/webhook)
    │
    ├─── checkout.session.completed ───────► console.log + revalidateDonationTotals()
    │                                      (clears /api/totals cache)
    │
    ├─── payment_intent.succeeded ────────► console.log + revalidateDonationTotals()
    │
    ├─── invoice.paid ─────────────────────► console.log + revalidateDonationTotals()
    │
    └─────────────────────────────────────► (observability only; receipts emailed by Stripe)

Stripe Payment Data (GET /api/totals)
    │
    ├─── Lists payment intents (succeeded) ──► aggregates raised/supporters per goal_id
    │                                    + manual donations from DB
    │                                    + rounding
    │                                    ▼
    /api/totals GET ──────────────────────► JSON { [goalId]: {raised, supporters} }
    │                                      │
    │                                      ▼
    │                                Donation meters on:
    │                                /financials, /donate, /missions/kapoeta
    │                                      │
    │                                      ▼
    │                            Next.js ISR cache (60s s-maxage)
    │                                      │
    Webhook revalidation ──► clears cache ──► next visitor sees new totals

Admin Allocation Entry (PATCH /api/admin/config, addManualDonation + allocation record)
    │
    ├─── dbAddManualDonation ──► Neon DB manual_donations table
    │        │
    │        └─► revalidatePublicContent()
    │           │
    │           ├─── revalidatePath("/")  ──► homepage counter updates
    │           ├─── revalidatePath("/financials") ────────► financials page updates
    │           ├─── revalidatePath("/donate") ────────► donate page updates
    │           └─ revalidatePath("/missions/kapoeta") ────┐
    │                                                              ▼
    │                                                          Public content pages refresh

Stripe → Ledger → (a) Admin Ledger View, (b) Public Transparency Aggregates, (c) Homepage Counter, (d) Receipt Log
```

### Revalidation / Caching Strategy Summary

| Page | Cache Strategy | Revalidation Trigger |
|------|---------------|---------------------|
| `/api/totals` | 60s `s-maxage` + `stale-while-revalidate` | Stripe webhook (`revalidateDonationTotals()`); admin manual donation entry |
| `/financials` | ISR, 120s | `revalidatePublicContent()` (any config mutation) |
| `/donate` | ISR, 120s | `revalidatePublicContent()` |
| `/` (homepage counter) | ISR, 30s | Stripe webhook + admin allocation entry |
| `/reports` | Force-dynamic (no ISR) | On every visit (`dynamic = "force-dynamic"`) |
| `/newsletter/[id]` | Dynamic | On every visit |

**Where numbers are computed**:
- **SQL aggregates**: `SELECT SUM(amount) FROM manual_donations WHERE goalId = X` — used for offline/gift entries.
- **Materialized (Stripe-derived)**: Payment intents/invoices live sum from Stripe API — used for online gifts. This is the source of truth for "gross/fees/net".
- **Hybrid**: `/api/totals` merges both: Stripe online + manual offline, then rounds to whole AUD.

## (E) ASCII Wireframes

### 1. Admin Ledger View (Financial Ledger)

```
┌─────────────────────────────────────────────────────────────────────────┐
│ ADMIN — LIVE FINANCIAL LEDGER                                    [12:34] │
├─────────────────────────────────────────────────────────────────────────┤
│ GROSS RAISED  A$1,234,567   STRIPE FEES  A$98,765   NET  A$1,135,802   │
├─────────────────────────────────────────────────────────────────────────┤
│ ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐ │
│ │ solar-system        │  │ chicken-coop        │  │ water-pump          │ │
│ │ Raised: A$24,500    │  │ Raised: A$4,800     │  │ Raised: A$1,200     │ │
│ │ Supporters: 87      │  │ Supporters: 12      │  │ Supporters: 5       │ │
│ │ [Toggle: Live/Hide] │  │ [Toggle: Live/Hide] │  │ [Toggle: Live/Hide] │ │
│ └─────────────────────┘  └─────────────────────┘  └─────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────┤
│ recurring donors:  active=23   past_due=4   canceled=1               │
├─────────────────────────────────────────────────────────────────────────┤
│ MANUAL OFFLINE ENTRIES                                            │
│ ┌─────────────────────┐  ┌─────────────────────┐                               │
│ │ goal: ongoing-ops   │  │ amount: A$5,000     │                               │
│ │ date: 2026-05-10    │  │ purpose: Staff wages│                               │
│ │ reconciled: ✅      │  │ Stripe match: ✅     │                               │
│ └─────────────────────┘  └─────────────────────┘                               │
│ + Add manual donation                                             │
├─────────────────────────────────────────────────────────────────────────┤
│ [Revalidate totals]  [Export audit log]  [Settings]                │
└─────────────────────────────────────────────────────────────────────────┘
```

### 2. Admin CMS View (Impact & Content)

```
┌─────────────────────────────────────────────────────────────────────────┐
│ ADMIN — IMPACT & CONTENT CMS                                        │
├─────────────────────────────────────────────────────────────────────────┤
│ LIVE METRICS                                                        │
│ Children sheltered: 70                 Meals served: 15,230           │
│ School enrolment: 46 / 70              New this month: 8              │
├─────────────────────────────────────────────────────────────────────────┤
│ FIELD UPDATES / PHOTOS                                              │
│ ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐ │
│ │ Photo: children-1   │  │ Photo: solar-1      │  │ Photo: well-1       │ │
│ │ [Preview]           │  │ [Preview]           │  │ [Preview]           │ │
│ │ Caption: ...        │  │ Caption: ...        │  │ Caption: ...        │ │
│ │ [Reset] [Save]      │  │ [Reset] [Save]      │  │ [Reset] [Save]      │ │
│ └─────────────────────┘  └─────────────────────┘  └─────────────────────┘ │
│ + Add new gallery photo                                             │
├─────────────────────────────────────────────────────────────────────────┤
│ NEWSLETTER                                                          │
│ ┌─────────────────────┐                                 ┌───────────────┐ │
│ │ Solar system installed! │                              │ Draft post   │ │
│ │ Hanan Morkos · 5 May   │                              │ [title] [body]│ │
│ │ [Preview] [Edit] [Del] │                              │ [image] [Save]│ │
│ └─────────────────────┘                                 └───────────────┘ │
│ + New post                                                          │
├─────────────────────────────────────────────────────────────────────────┤
│ ANNUAL REPORTS                                                      │
│ ┌─────────────────────┐  ┌─────────────────────┐                           │
│ │ Annual Report 2024–25 │  │ Upload new report   │                           │
│ │ [Download] [Remove]   │  │ (PDF)                │                           │
│ └─────────────────────┘  └─────────────────────┘                           │
├─────────────────────────────────────────────────────────────────────────┤
│ [Settings]  [Audit Log]  [Logout]                                 │
└─────────────────────────────────────────────────────────────────────────┘
```

### 3. Public Transparency Page (Mobile-Aware)

```
──────────────────────────────────────────────────────────────────────
│ PATHWAYS OF HOPE — TRANSPARENCY                               [Mobile] │
│                                                                 │
│  GROSS RAISED  ──────── A$1.2M          FEES  ──────── A$98K       │
│  NET TO FIELD  ──────── A$1.1M            % TO FIELD  ──────── 91%   │
│                                                                 │
│  ALLOCATION BREAKDOWN                                             │
│  ┌───────────────┬─────────────┬─────────────┐               │
│  │ solar-system  │ A$24,500    │ 2%          │               │
│  │ chicken-coop  │ A$4,800     │ 0%          │               │
│  │ water-pump    │ A$1,200     │ 0%          │               │
│  │ ongoing-ops   │ A$550,000   │ 45%         │               │
│  │ sponsor-a-child│ A$38,500   │ 3%          │               │
│  │ where-most-needed│ A$12,000 │ 1%          │               │
│  └───────────────┴─────────────┴─────────────┘               │
│                                                                 │
│  PROGRAM vs OPS SPLIT                                             │
│  Program (direct field)  ──────── 68%                            │
│  Ops (admin/overhead)    ──────── 32%                            │
│                                                                 │
│  LIVE DONATION COUNTER                                            │
│  A$3,200 raised today · 12 gifts · Stripe auto-refresh           │
│                                                                 │
│  RECENT DONATIONS (aggregate)                                     │
│  ▸ A$500 · A$1,000 · A$250  (last 3 gifts, no PII)                │
│                                                                 │
│  VERIFY US                                                        │
│  ACNC Register: apps.acnc.gov.au/Entity/40686574630               │
│  ABN: 40 686 574 630                                              │
│  Request your receipt: finance@pathwaysofhope.org.au                │
│                                                                 │
│  [Donate] ─────────────────────────────────────────────────────────│
──────────────────────────────────────────────────────────────────────
```

Mobile narrow view stacks the vertical elements: metrics → allocation breakdown → program vs ops → counter → recent donations → trust panel → donate button.

## (F) Rollout Order

### Phase 1 — Foundations (Weeks 1–2)
1. **Stripe webhook → `/api/totals` revalidation** — already partially in place; verify `revalidateDonationTotals()` fires on all three event types and clears the 60s cache.
2. **`/api/totals` GET endpoint** — ensure it merges Stripe + manual donations and returns correct totals.
3. **Admin manual donation entry** — extend the existing `addManualDonation` flow to also record an `allocation` entry (separate DB table or flag).
4. **`revalidatePublicContent()`** — wire up the four content paths (`/`, `/financials`, `/donate`, `/missions/kapoeta`) so admin mutations refresh public pages.

### Phase 2 — Transparency Page (Weeks 3–4)
5. **Build `/transparency` page** — design comp from wireframe (C); pull totals from `/api/totals`; add allocation breakdown derived from DB + Stripe.
6. **Program vs ops split computation** — SQL aggregate or server-side computed field; display as percentage.
7. **Trust panel** — add ACNC link, ABN, receipt request link.
8. **Cache tag routing** — ensure ISR revalidation rates are correct for each page.

### Phase 3 — Allocation Recorder & Receipt Log (Weeks 5–6)
9. **Allocation Recorder DB table** — `allocations` table: `id, amount, date, purpose, proof_photo_url, goal_id, admin_email, created_at`.
10. **Admin allocation entry UI** — new section in admin ledger; form for amount, date, purpose, photo upload (proof of transfer).
11. **Receipt delivery log** — new admin section; view Stripe invoices that triggered auto-email for $2+ AUD; track status.
12. **Wire the allocation entry → transparency** — when a new allocation is recorded, `revalidatePublicContent()` updates the allocation breakdown on the transparency page.

### Phase 4 — Multi-Role & 2FA (Weeks 7–8)
13. **Better Auth multi-role** — add `role` column to users table; add policy checks on all admin route handlers; implement TOTP 2FA.
14. **Webhook IP allowlisting** — add middleware to restrict `/api/webhook` to Stripe IP ranges.
15. **Audit log table & endpoint** — create `admin_audit_log` table; add auto-population on all admin PATCH/POST routes; add `GET /api/admin/audit-log` read-only endpoint.

### Phase 5 — Polish & Launch (Weeks 9–10)
16. **Security review** — run `security-guard` or OWASP check on new endpoints; verify no PII leakage.
17. **Performance testing** — verify Core Web Vitals on transparency page with ISR caching.
18. **Beta rollout** — enable `/transparency` for a subset of traffic; monitor auto-updates from webhook.
19. **Full public launch** — flip `/transparency` to public; deprecate any manual donation-entry pages that are now auto-derived.
20. **Documentation** — update CLAUDE.md, AGENTS.md with new admin sections and security model.

### Migration Note
Existing manual-donation and goals features remain operational throughout. New transparency-derived fields are **additive** — no existing data or UI is restructured. The rollout adds new tables/endpoints alongside the existing ones, so the site can be incrementally improved without downtime.