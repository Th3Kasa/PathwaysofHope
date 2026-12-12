# Map: system map of the code

The map is a small catalog of the code surface. Each card names one route, component, lib module, external service or content fact, and cites the source file. Cards never copy source.

Walk order: `CONTEXT.md`, then `_meta/schema.md`, then one object card in `objects/<cluster>/`.

Clusters:
- `objects/donations/`: checkout, Stripe webhook, totals, donation panel
- `objects/goals/`: goal definitions, goal meter
- `objects/admin/`: admin lib, admin dashboard, Better Auth
- `objects/newsletter/`: newsletter pages, translate route and lib
- `objects/i18n/`: language provider, language toggle

Templates for new cards: `_templates/object.md`, `_templates/process.md`. Regenerate cluster indexes with `python -I _tools/index.py map/objects/<cluster>` from the repo root.
