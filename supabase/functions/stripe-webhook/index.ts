// stripe-webhook: verifies Stripe signatures and settles paid checkout
// sessions into engagements/payments/revenue_log. Idempotent.
// Secrets: STRIPE_WEBHOOK_SECRET (required), STRIPE_SECRET_KEY or STRIPE_API_KEY (optional re-fetch).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const LEGS = ["down_payment", "final_payment"] as const;
type Leg = (typeof LEGS)[number];

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

async function verifyStripeSignature(raw: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = parts["t"]; const v1 = parts["v1"];
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`)));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.length !== v1.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ v1.charCodeAt(i);
  return diff === 0;
}

// Settle a paid checkout session into engagements/payments/revenue_log.
// Idempotent: payments has unique (provider, provider_payment_id) and
// revenue_log has unique stripe_event_id / (source_app, external_id).
async function auditFail(db: any, eng: any, reason: string, metadata: any) {
  try { await db.from("audit_events").insert({ owner_id: eng?.created_by ?? null, event_type: "settlement_failed", source_app: "quantum-lead-ai", entity_type: "engagement", entity_id: eng?.id ?? metadata?.engagement_id ?? null, metadata: { reason, ...metadata } }); } catch (_) {}
  console.error("settlement_failed", reason, metadata);
}
async function settleStripeSession(db: any, session: any, eventId: string) {
  const engagementId = session?.metadata?.engagement_id;
  const leg = session?.metadata?.leg as Leg;
  if (!engagementId || !LEGS.includes(leg)) { await auditFail(db,null,"missing_metadata",{session_id:session?.id??null,event_id:eventId}); return { settled: false, reason: "missing_metadata" }; }
  if (session.payment_status !== "paid") return { settled: false, reason: "not_paid" };

  const { data: eng, error } = await db.from("engagements").select("*").eq("id", engagementId).maybeSingle();
  if (error || !eng) { await auditFail(db,null,"engagement_not_found",{engagement_id:engagementId,leg,event_id:eventId}); return { settled: false, reason: "engagement_not_found" }; }

  const expectedCents = Math.round(Number(eng[leg]) * 100);
  if (!expectedCents || Number(session.amount_total) !== expectedCents || String(session.currency).toLowerCase() !== "usd") {
    await auditFail(db,eng,"amount_mismatch",{leg,expected_cents:expectedCents,got_cents:session.amount_total,event_id:eventId});
    return { settled: false, reason: "amount_mismatch", expected_cents: expectedCents, got_cents: session.amount_total };
  }

  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  const providerPaymentId = paymentIntent || session.id;
  const amount = expectedCents / 100;
  const now = new Date().toISOString();

  const { data: existing } = await db.from("payments").select("id,status")
    .eq("provider", "stripe").eq("provider_payment_id", providerPaymentId).maybeSingle();
  if (!existing) {
    const { error: payErr } = await db.from("payments").insert({
      owner_id: eng.created_by, provider: "stripe", provider_payment_id: providerPaymentId,
      checkout_session_id: session.id, customer_email: session.customer_details?.email ?? session.customer_email ?? null,
      amount, currency: "USD", status: "paid", paid_at: now, payment_method: "stripe",
      idempotency_key: eventId, provider_status: session.payment_status, recovery_state: "reconciled",
      source_system: "quantum-lead-ai", source_record_id: `${engagementId}:${leg}`,
      metadata: { engagement_id: engagementId, leg, stripe_event_id: eventId },
      settlement_evidence: { verified_via: "stripe_checkout_session", session_id: session.id, payment_intent: paymentIntent ?? null },
      last_reconciled_at: now,
    });
    if (payErr && !String(payErr.message).includes("duplicate")) throw new Error(`payments insert: ${payErr.message}`);
  }

  const { error: revErr } = await db.from("revenue_log").insert({
    engagement_id: engagementId, client_name: eng.client_name, amount, payment_type: leg,
    stripe_reference: providerPaymentId, stripe_event_id: `stripe:${providerPaymentId}`,
    stripe_payment_intent_id: paymentIntent ?? null, paid_at: now, created_by: eng.created_by,
    data_quality_status: "verified", source_app: "quantum-lead-ai", external_id: `stripe:${providerPaymentId}`,
  });
  if (revErr && !String(revErr.message).includes("duplicate")) throw new Error(`revenue_log insert: ${revErr.message}`);

  const other: Leg = leg === "down_payment" ? "final_payment" : "down_payment";
  const otherPaid = eng[`${other}_verified`] === true || Number(eng[other]) <= 0;
  const status = otherPaid ? "paid_in_full" : leg === "down_payment" ? "down_payment_received" : "completed";
  const { error: updErr } = await db.from("engagements").update({
    [`${leg}_status`]: "paid", [`${leg}_verified`]: true,
    [`${leg}_source`]: "Stripe", [`${leg}_reference`]: providerPaymentId, status, updated_at: now,
  }).eq("id", engagementId);
  if (updErr) throw new Error(`engagement update: ${updErr.message}`);
  return { settled: true, engagement_id: engagementId, leg, amount };
}


Deno.serve(async (req: Request) => {
  if (req.method === "GET") return json({ service: "stripe-webhook", ready: true, stripe_key_configured: !!(Deno.env.get("STRIPE_SECRET_KEY") || Deno.env.get("STRIPE_API_KEY")) });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) return json({ error: "webhook_not_configured", missing_secrets: ["STRIPE_WEBHOOK_SECRET"] }, 503);
  const raw = await req.text();
  const signature = req.headers.get("stripe-signature") ?? "";
  if (!signature || !(await verifyStripeSignature(raw, signature, secret))) {
    return json({ error: "invalid_signature" }, 401);
  }
  let event: any;
  try { event = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  if (event?.type !== "checkout.session.completed" && event?.type !== "checkout.session.async_payment_succeeded") {
    return json({ ok: true, ignored: true, type: event?.type ?? null });
  }
  const session = event?.data?.object;
  if (!session?.id) return json({ error: "missing_session" }, 400);
  try {
    const result = await settleStripeSession(admin(), session, String(event.id));
    return json({ ok: true, ...result });
  } catch (e) {
    console.error("stripe settlement failed", e);
    return json({ error: "settlement_failed" }, 500);
  }
});
