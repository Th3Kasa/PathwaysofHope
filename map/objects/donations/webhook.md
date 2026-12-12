---
type: route
cluster: donations
universe: live
status: stub
entity: src/app/api/webhook/route.ts
---

# webhook

POST: handles Stripe events, writes the donation ledger and revalidates totals.

## Why this shape

Stub card. Fill when the surface is next changed.

## Shape

- Source: `src/app/api/webhook/route.ts`

## Connected to

- **owns:**
- **owned-by:**
- **joins:**
- **looks-like-but-is-not:**

## If you change this

- **Hits:** the public surface named above
- **Does not hit:** other clusters unless listed in Connected to

## Surfaces

| Surface | Role |
|---|---|
| see source | reads / writes |
