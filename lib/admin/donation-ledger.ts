import { sql } from "@/lib/db";

// ─── Donation Ledger — Persistent record of all Stripe donations ──────────────────
// Enables webhook-driven donations with idempotency, DGR receipt tracking,
// and real-time public counters. Replaces the "Stripe API on every request" pattern.

export interface DonationLedgerEntry {
  id: string; // Primary key (auto-generated UUID)
  stripe_event_id: string; // Unique constraint for idempotency
  type: "payment_intent" | "invoice" | "checkout";
  goal_id: string;
  amount_cents: number;
  currency: string;
  amount_aud: number; // Rounded to AUD equivalent for display
  donor_email_hash: string | null; // SHA-256 hash, PII-safe
  fee_cents: number | null;
  fee_covered: boolean;
  status: "succeeded" | "failed" | "refunded";
  metadata: Record<string, string>; // For tier, fee_cover, etc.
  created_at: string;
  updated_at: string;
}

export interface ReceiptDeliveryLog {
  id: string;
  stripe_invoice_id: string;
  entry_id: string; // FK to donation_ledger
  donor_email_hash: string;
  sent_at: string;
  status: "sent" | "failed" | "pending";
  failure_reason?: string;
  created_at: string;
}

export interface AllocationEntry {
  id: string;
  amount_cents: number;
  currency: string;
  date: string; // ISO date (YYYY-MM-DD) for reporting
  purpose: string;
  proof_photo_url?: string;
  goal_id: string;
  admin_email: string;
  created_at: string;
  updated_at: string;
}

// ─── Schema Migration ────────────────────────────────────────────────────────────

let donationLedgerInitialized = false;

export async function ensureDonationLedgerSchema(): Promise<void> {
  if (donationLedgerInitialized) return;

  // Donation ledger: persistent record of Stripe payments
  await sql`
    CREATE TABLE IF NOT EXISTS donation_ledger (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      stripe_event_id TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK (type IN ('payment_intent', 'invoice', 'checkout')),
      goal_id TEXT NOT NULL,
      amount_cents BIGINT NOT NULL,
      currency TEXT NOT NULL,
      amount_aud NUMERIC NOT NULL,
      donor_email_hash TEXT,
      fee_cents BIGINT,
      fee_covered BOOLEAN NOT NULL DEFAULT false,
      status TEXT NOT NULL CHECK (status IN ('succeeded', 'failed', 'refunded')),
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  // Index for goal-based queries
  await sql`CREATE INDEX IF NOT EXISTS donation_ledger_goal_id_idx ON donation_ledger (goal_id)`;
  await sql`CREATE INDEX IF NOT EXISTS donation_ledger_status_idx ON donation_ledger (status)`;
  await sql`CREATE INDEX IF NOT EXISTS donation_ledger_created_at_idx ON donation_ledger (created_at)`;

  // Receipt delivery log: which invoices were emailed to donors
  await sql`
    CREATE TABLE IF NOT EXISTS receipt_delivery_log (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      stripe_invoice_id TEXT NOT NULL UNIQUE,
      entry_id TEXT REFERENCES donation_ledger(id),
      donor_email_hash TEXT NOT NULL,
      sent_at TIMESTAMPTZ NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'pending')),
      failure_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS receipt_delivery_status_idx ON receipt_delivery_log (status)`;

  // Allocations: money sent to Kapoeta with documentation
  await sql`
    CREATE TABLE IF NOT EXISTS allocations (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      amount_cents BIGINT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'aud',
      date TEXT NOT NULL,
      purpose TEXT NOT NULL,
      proof_photo_url TEXT,
      goal_id TEXT,
      admin_email TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS allocations_date_idx ON allocations (date)`;
  await sql`CREATE INDEX IF NOT EXISTS allocations_goal_id_idx ON allocations (goal_id)`;

  // Admin audit log: all admin mutations
  await sql`
    CREATE TABLE IF NOT EXISTS admin_audit_log (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      admin_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      old_value JSONB,
      new_value JSONB,
      timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ip_address TEXT,
      user_agent TEXT
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS admin_audit_timestamp_idx ON admin_audit_log (timestamp)`;
  await sql`CREATE INDEX IF NOT EXISTS admin_audit_action_idx ON admin_audit_log (action)`;

  donationLedgerInitialized = true;
}

// ─── Helper: Hash email for PII safety ──────────────────────────────────────────

import { createHash } from "crypto";

export function hashEmail(email: string): string {
  return createHash("sha256").update(email.toLowerCase()).digest("hex");
}

// ─── Donor Upsert ────────────────────────────────────────────────────────────────

export async function upsertDonation(entry: DonationLedgerEntry): Promise<void> {
  await ensureDonationLedgerSchema();
  const { id, stripe_event_id, type, goal_id, amount_cents, currency, fee_covered, ...rest } = entry;
  await sql`
    INSERT INTO donation_ledger (
      id, stripe_event_id, type, goal_id, amount_cents, currency,
      fee_cents, fee_covered, status, metadata, created_at, updated_at
    )
    VALUES (
      ${id}, ${stripe_event_id}, ${type}, ${goal_id}, ${amount_cents}, ${currency},
      ${entry.fee_cents ?? null}, ${fee_covered}, ${entry.status},
      ${JSON.stringify(entry.metadata)}::jsonb, ${entry.created_at ?? new Date().toISOString()}, NOW()
    )
    ON CONFLICT(stripe_event_id) DO UPDATE SET
      status = EXCLUDED.status,
      amount_cents = EXCLUDED.amount_cents,
      fee_cents = EXCLUDED.fee_cents,
      updated_at = NOW()
  `;
}

// ─── Totals Query ───────────────────────────────────────────────────────────────

export async function getDonationTotals(): Promise<{
  raised: Record<string, number>;
  supporters: Record<string, number>;
  fees: Record<string, number>;
}> {
  await ensureDonationLedgerSchema();

  const rows = await sql`
    SELECT goal_id, SUM(amount_cents) as total, SUM(fee_cents) as total_fee, COUNT(*) as count
    FROM donation_ledger
    WHERE status = 'succeeded'
    GROUP BY goal_id
  ` as { goal_id: string; total: number; total_fee: number; count: number }[];

  const raised: Record<string, number> = {};
  const supporters: Record<string, number> = {};
  const fees: Record<string, number> = {};

  for (const row of rows) {
    raised[row.goal_id] = Math.round((row.total ?? 0) / 100);
    supporters[row.goal_id] = row.count ?? 0;
    fees[row.goal_id] = Math.round((row.total_fee ?? 0) / 100);
  }

  return { raised, supporters, fees };
}

// �── Allocation Record ──────────────────────────────────────────────────────────

export async function addAllocation(entry: AllocationEntry): Promise<void> {
  await ensureDonationLedgerSchema();
  await sql`
    INSERT INTO allocations (id, amount_cents, currency, date, purpose, proof_photo_url, goal_id, admin_email, created_at, updated_at)
    VALUES (${entry.id}, ${entry.amount_cents}, ${entry.currency}, ${entry.date}, ${entry.purpose}, ${entry.proof_photo_url}, ${entry.goal_id}, ${entry.admin_email}, ${entry.created_at ?? new Date().toISOString()}, NOW())
  `;
}

export async function getAllocations(): Promise<AllocationEntry[]> {
  await ensureDonationLedgerSchema();
  const rows = await sql`
    SELECT id, amount_cents, currency, date, purpose, proof_photo_url, goal_id, admin_email, created_at, updated_at
    FROM allocations
    ORDER BY date DESC, created_at DESC
  `;
  return rows.map((r) => ({
    id: r.id as string,
    amount_cents: Number(r.amount_cents),
    currency: r.currency as string,
    date: r.date as string,
    purpose: r.purpose as string,
    proof_photo_url: r.proof_photo_url as string | undefined,
    goal_id: (r.goal_id as string) || "",
    admin_email: r.admin_email as string,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  })) as AllocationEntry[];
}

// ─── Receipt Delivery Log ───────────────────────────────────────────────────────

export async function logReceiptDelivery(
  invoiceId: string,
  entryId: string,
  emailHash: string,
  status: "sent" | "failed" | "pending",
  failureReason?: string
): Promise<void> {
  await ensureDonationLedgerSchema();
  await sql`
    INSERT INTO receipt_delivery_log (stripe_invoice_id, entry_id, donor_email_hash, sent_at, status, failure_reason, created_at)
    VALUES (${invoiceId}, ${entryId}, ${emailHash}, NOW(), ${status}, ${failureReason}, NOW())
  `;
}