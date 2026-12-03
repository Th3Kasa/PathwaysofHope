import { NextResponse } from "next/server";
import { KAPOETA_GOALS } from "@/lib/goals";
import { getConfig, type AdminConfig } from "@/lib/admin/store";
import { getEffectiveGoals } from "@/lib/admin/goals-helper";
import { getDonationTotals } from "@/lib/admin/donation-ledger";

// Cache totals for 60 seconds to avoid hammering Stripe.
export const revalidate = 60;

type Totals = Record<string, { raised: number; supporters: number }>;

function emptyTotalsFor(config: AdminConfig | null): Totals {
  const t: Totals = {};
  const goals = config ? getEffectiveGoals(config) : KAPOETA_GOALS;
  for (const g of goals) t[g.id] = { raised: 0, supporters: 0 };
  return t;
}

/** Add manually-recorded offline gifts: each entry is +amount and +1 supporter. */
function applyManualDonations(totals: Totals, config: AdminConfig | null) {
  if (!config?.manualDonations) return;
  for (const d of config.manualDonations) {
    if (d.goalId in totals && typeof d.amount === "number" && d.amount > 0) {
      totals[d.goalId].raised += d.amount;
      totals[d.goalId].supporters += 1;
    }
  }
}

/** Map ledger totals to our Totals format */
function mapLedgerTotal(ledger: { raised: Record<string, number>; supporters: Record<string, number> }): Totals {
  const t: Totals = {};
  for (const goalId of Object.keys(ledger.raised)) {
    t[goalId] = {
      raised: ledger.raised[goalId] ?? 0,
      supporters: ledger.supporters[goalId] ?? 0,
    };
  }
  return t;
}

export async function GET() {
  let config: AdminConfig | null = null;
  try {
    config = await getConfig();
  } catch {
    config = null;
  }

  const totals = emptyTotalsFor(config);

  // Fetch from donation ledger (which has webhooks persisted)
  try {
    const ledger = await getDonationTotals();
    const ledgerTotals = mapLedgerTotal(ledger);

    // Merge ledger totals into the defaults
    for (const goalId of Object.keys(ledgerTotals)) {
      if (goalId in totals) {
        totals[goalId].raised += ledgerTotals[goalId].raised;
        totals[goalId].supporters += ledgerTotals[goalId].supporters;
      }
    }

    // Add any goals from ledger not in our predefined list (e.g., custom donations)
    for (const ledgerGoalId of Object.keys(ledgerTotals)) {
      if (!(ledgerGoalId in totals)) {
        totals[ledgerGoalId] = {
          raised: ledgerTotals[ledgerGoalId].raised,
          supporters: ledgerTotals[ledgerGoalId].supporters,
        };
      }
    }

    // Add manually-recorded offline gifts (bank transfer / direct debit) from admin.
    applyManualDonations(totals, config);

    // Round raised figures.
    for (const id of Object.keys(totals)) {
      totals[id].raised = Math.round(totals[id].raised);
    }
  } catch (dbErr) {
    console.warn("[totals] Ledger fetch failed:", dbErr);
    // Fallback to manual donations only
    applyManualDonations(totals, config);
    for (const id of Object.keys(totals)) {
      totals[id].raised = Math.round(totals[id].raised);
    }
  }

  return NextResponse.json(totals, {
    headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate" },
  });
}