import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { revalidateDonationTotals } from "@/lib/admin/revalidate";
import {
  upsertDonation,
  hashEmail,
  ensureDonationLedgerSchema,
} from "@/lib/admin/donation-ledger";
import { randomUUID } from "crypto";

type StripeEventType =
  | "checkout.session.completed"
  | "payment_intent.succeeded"
  | "invoice.paid"
  | "invoice.payment_failed"
  | "payment_intent.payment_failed"
  | "customer.subscription.created"
  | "customer.subscription.updated"
  | "customer.subscription.deleted";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-04-22.dahlia",
});

// Helper: extract goal_id from various Stripe objects
function extractGoalId(
  type: StripeEventType,
  obj: Stripe.Checkout.Session | Stripe.PaymentIntent | Stripe.Invoice | Stripe.Subscription
): string | undefined {
  // Checkout Session
  if (type === "checkout.session.completed") {
    const session = obj as Stripe.Checkout.Session;
    // subscription is a string or object - if object, check its metadata
    const subObj = session.subscription;
    if (typeof subObj === "object" && subObj?.metadata?.goal_id) {
      return subObj.metadata.goal_id as string;
    }
    return session.metadata?.goal_id;
  }

  // Payment Intent
  if (type === "payment_intent.succeeded" || type === "payment_intent.payment_failed") {
    const pi = obj as Stripe.PaymentIntent;
    return pi.metadata?.goal_id;
  }

  // Invoice
  if (type === "invoice.paid" || type === "invoice.payment_failed") {
    const inv = obj as Stripe.Invoice;
    // Check subscription_details from invoice
    return (inv as unknown as { subscription_details?: { metadata?: { goal_id?: string } } })
      .subscription_details?.metadata?.goal_id;
  }

  // Subscription (for recurring invoice billing)
  if (type === "customer.subscription.created" || type === "customer.subscription.updated") {
    const sub = obj as Stripe.Subscription;
    return sub.metadata?.goal_id;
  }

  return undefined;
}

// Helper: map Stripe status to our internal status
function mapStatus(type: StripeEventType, obj: Stripe.PaymentIntent | Stripe.Invoice): "succeeded" | "failed" | "refunded" {
  if (type === "payment_intent.succeeded") {
    return (obj as Stripe.PaymentIntent).status === "succeeded" ? "succeeded" : "failed";
  }
  if (type === "invoice.paid") {
    return (obj as Stripe.Invoice).status === "paid" ? "succeeded" : "failed";
  }
  if (type === "payment_intent.payment_failed" || type === "invoice.payment_failed") {
    return "failed";
  }
  return "succeeded";
}

// Helper: get customer email hash from Stripe object
async function getCustomerEmailHash(customerId: string | undefined, stripe: Stripe): Promise<string | null> {
  if (!customerId) return null;
  try {
    const customer = await stripe.customers.retrieve(customerId);
    const email = typeof customer === "object" && "email" in customer && customer.email ? customer.email : null;
    if (email) {
      return hashEmail(email);
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  if (!sig || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Missing signature or webhook secret" }, { status: 400 });
  }

  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("[webhook] signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  console.log("[webhook] received event:", event.type, event.id);

  // Ensure donation_ledger table exists for the first donation event
  if (
    event.type === "checkout.session.completed" ||
    event.type === "payment_intent.succeeded" ||
    event.type === "invoice.paid"
  ) {
    try {
      await ensureDonationLedgerSchema();
    } catch (err) {
      console.error("[webhook] failed to ensure donation ledger schema:", err);
    }
  }

  // Handle money-moving events — persist to donation_ledger
  const eventsToPersist: StripeEventType[] = [
    "checkout.session.completed",
    "payment_intent.succeeded",
    "invoice.paid",
    "invoice.payment_failed",
    "payment_intent.payment_failed",
  ];

  if (eventsToPersist.includes(event.type as StripeEventType)) {
    const stripe = getStripe();
    const obj = event.data.object as Stripe.Checkout.Session | Stripe.PaymentIntent | Stripe.Invoice;
    const goalId = extractGoalId(event.type as StripeEventType, obj);

    // Determine status based on event type
    let status: "succeeded" | "failed" | "refunded" = "succeeded";
    if (event.type === "checkout.session.completed") {
      const session = obj as Stripe.Checkout.Session;
      // Checkout sessions don't have a direct status; completed = succeeded
      status = "succeeded";
    } else if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") {
      const pi = obj as Stripe.PaymentIntent;
      status = pi.status === "succeeded" ? "succeeded" : "failed";
    } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      const inv = obj as Stripe.Invoice;
      status = inv.status === "paid" ? "succeeded" : "failed";
    }

    const donationType = event.type === "checkout.session.completed" ? "checkout" :
                         (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") ? "payment_intent" : "invoice";

    let amountCents = 0;
    let currency = "aud";
    let feeCents: number | null = null;
    let feeCovered = false;
    let donorEmailHash: string | null = null;
    let invoiceId: string | null = null;
    let customerId: string | null = null;

    if (event.type === "checkout.session.completed") {
      const session = obj as Stripe.Checkout.Session;
      amountCents = session.amount_total ?? 0;
      currency = session.currency ?? "aud";
      feeCents = 0; // Stripe fees for Checkout are absorbed
      feeCovered = session.metadata?.fee_covered === "true";
      invoiceId = typeof session.invoice === "string" ? session.invoice : null;
      customerId = typeof session.customer === "string" ? session.customer : null;
    } else if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") {
      const pi = obj as Stripe.PaymentIntent;
      amountCents = pi.amount_received ?? 0;
      currency = pi.currency ?? "aud";
      feeCents = pi.application_fee_amount ?? 0;
      feeCovered = pi.metadata?.fee_covered === "true";
      customerId = typeof pi.customer === "string" ? pi.customer : null;
    } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      const inv = obj as Stripe.Invoice;
      amountCents = inv.amount_paid ?? 0;
      currency = inv.currency ?? "aud";
      feeCents = inv.amount_paid !== inv.amount_due ? inv.amount_due - inv.amount_paid : null;
      feeCovered = inv.metadata?.fee_covered === "true";
      invoiceId = inv.id;
      customerId = typeof inv.customer === "string" ? inv.customer : null;
    }

    // Get customer email hash
    if (customerId) {
      donorEmailHash = await getCustomerEmailHash(customerId, stripe);
    }

    // Build metadata safely
    const baseMetadata: Record<string, string> = {};
    if (event.data.object && typeof event.data.object === "object" && "metadata" in event.data.object) {
      const objMeta = (event.data.object as { metadata?: Record<string, unknown> }).metadata;
      if (objMeta && typeof objMeta === "object") {
        for (const [k, v] of Object.entries(objMeta)) {
          if (typeof v === "string") baseMetadata[k] = v;
        }
      }
    }

    // Upsert to donation ledger
    if (goalId && status === "succeeded") {
      try {
        await upsertDonation({
          id: randomUUID(),
          stripe_event_id: event.id,
          type: donationType,
          goal_id: goalId,
          amount_cents: amountCents,
          currency,
          amount_aud: amountCents / 100, // Assume AUD for display
          donor_email_hash: donorEmailHash,
          fee_cents: feeCents,
          fee_covered: feeCovered,
          status,
          metadata: {
            ...baseMetadata,
            stripe_object: event.type,
            invoice_id: invoiceId ?? undefined,
          } as Record<string, string>,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        console.log(`[webhook] persisted donation to ledger: ${event.id} → goal:${goalId} ${amountCents}¢`);
      } catch (persistErr) {
        console.error("[webhook] failed to persist donation:", persistErr);
      }
    }

    // Always revalidate for any payment event (succeeded or failed)
    try {
      revalidateDonationTotals();
    } catch (err) {
      console.warn("[webhook] revalidate failed (non-fatal):", err);
    }
  }

  // Default: log unhandled events
  const handledTypes: StripeEventType[] = [
    "checkout.session.completed",
    "payment_intent.succeeded",
    "payment_intent.payment_failed",
    "invoice.paid",
    "invoice.payment_failed",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
  ];

  if (!handledTypes.includes(event.type as StripeEventType)) {
    console.log("[webhook] unhandled event type:", event.type);
  }

  return NextResponse.json({ received: true });
}