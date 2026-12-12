# How to walk the map

Use the map to answer "what does a change here touch". Read a card's **If you change this** section before editing its source.

## Universes

- **live**: code that runs in production today. Every card in `objects/` that is not marked otherwise.
- **leftover**: code still present but no longer reached from a page or route (none recorded yet).
- **ghost**: named in docs or README but not in the source. Example: README names `components/donate-form.tsx`, which does not exist.

## Name collisions to know

- `src/lib/donation.ts` (fee and recurring helpers, used by checkout and the donation panel) and `src/lib/admin/donation-ledger.ts` (the `donation_ledger` table, used by the webhook and totals) are both live. They do different jobs. The Phase 1 audit said no `donation_ledger` table exists; that is stale, because `ensureDonationLedgerSchema()` creates it.
- `src/lib/goals.ts` (static goal definitions and fallback values) and `src/lib/admin/goals-helper.ts` (effective goals merged with admin config) both feed the goal meters. Check the helper when a figure looks wrong on the live page.

## Source facts

Mission figures are not in the map. They live in `_shared/facts/kapoeta-facts.md`, and the map only links to the fact by id.
