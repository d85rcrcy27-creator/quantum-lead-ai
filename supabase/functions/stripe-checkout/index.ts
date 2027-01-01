// stripe-checkout: create Stripe Checkout sessions for engagement legs,
// verify a session on return, and report Stripe diagnostics.
// Secrets (Supabase Edge Function secrets): STRIPE_SECRET_KEY (or STRIPE_API_KEY), APP_URL (optional).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const LEGS = ["down_payment", "final_payment"] as const;
type Leg = (typeof LEGS)[number];

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

async function stripe(path: string, key: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.stripe.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

// Settle a paid checkout session into engagements/payments/revenue_log.
// Idempotent: payments has unique (provider, provider_payment_id) and
// revenue_log has unique stripe_event_id / (source_app, external_id).
export async function auditFail(db: any, eng: any, reason: string, metadata: any) {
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

async function requireAdmin(req: Request, db: any) {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\\s+/i, "");
  if (!token) return json({ error: "unauthorized" }, 401);
  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return null;

  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return json({ error: "unauthorized" }, 401);
  const { data: profile, error: profileError } = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (profileError) return json({ error: "authorization_check_failed" }, 500);
  if (profile?.role !== "admin") return json({ error: "forbidden" }, 403);
  return null;
}

async function requireOwner(req: Request, db: any, engagementId: string, leg: Leg) {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\\s+/i, "");
  if (!token) return { error: json({ error: "unauthorized" }, 401) };
  // Autopilot service-role: allowed ONLY post-acceptance (re-checked here).
  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
    const { data: eng } = await db.from("engagements").select("*").eq("id", engagementId).maybeSingle();
    if (!eng) return { error: json({ error: "engagement_not_found" }, 404) };
    if (!(eng.proposal_accepted === true && eng[`${leg}_verified`] !== true && Number(eng[leg]) > 0)) {
      await db.from("audit_events").insert({ owner_id: eng.created_by, event_type: "payment_link_rejected_pre_acceptance", source_app: "quantum-lead-ai", entity_type: "engagement", entity_id: engagementId, metadata: { actor: "service_role_autopilot", leg, fn: "stripe-checkout" } });
      return { error: json({ error: "payment_link_requires_acceptance" }, 403) };
    }
    await db.from("audit_events").insert({ owner_id: eng.created_by, event_type: "payment_link_requested", source_app: "quantum-lead-ai", entity_type: "engagement", entity_id: engagementId, metadata: { actor: "service_role_autopilot", leg, fn: "stripe-checkout" } });
    return { user: null, eng, actor: "service_role_autopilot" };
  }
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return { error: json({ error: "unauthorized" }, 401) };
  const { data: eng } = await db.from("engagements").select("*").eq("id", engagementId).maybeSingle();
  if (!eng) return { error: json({ error: "engagement_not_found" }, 404) };
  if (eng.created_by !== data.user.id) {
    const { data: profile } = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    if (profile?.role !== "admin") return { error: json({ error: "forbidden" }, 403) };
  }
  return { user: data.user, eng, actor: "owner_jwt" };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") return json({ service: "stripe-checkout", ready: true });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY") || Deno.env.get("STRIPE_API_KEY");
  const appUrl = (Deno.env.get("APP_URL") ?? "https://quantum-lead-ai-sigma.vercel.app").replace(/\\/$/, "");

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const action = String(body?.action ?? "create");
  const db = admin();

  if (action === "diagnostics") {
    const authorizationError = await requireAdmin(req, db);
    if (authorizationError) return authorizationError;
    if (!stripeKey) return json({ error: "stripe_not_configured", missing_secrets: ["STRIPE_SECRET_KEY or STRIPE_API_KEY"] }, 503);
    const acct = await stripe("/v1/account", stripeKey);
    if (!acct.ok) return json({ error: "stripe_account_lookup_failed", status: acct.status }, 502);
    const bal = await stripe("/v1/balance", stripeKey);
    return json({
      ok: true, livemode: !stripeKey.startsWith("sk_test_"),
      account_id: acct.body.id, business_name: acct.body.business_profile?.name ?? acct.body.settings?.dashboard?.display_name ?? null,
      charges_enabled: acct.body.charges_enabled, payouts_enabled: acct.body.payouts_enabled,
      balance: bal.ok ? bal.body.available : null,
    });
  }

  if (action === "verify") {
    if (!stripeKey) return json({ error: "stripe_not_configured", missing_secrets: ["STRIPE_SECRET_KEY or STRIPE_API_KEY"] }, 503);
    const sessionId = String(body?.session_id ?? "");
    if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return json({ verified: false, reason: "invalid_session_id" }, 400);
    const res = await stripe(`/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, stripeKey);
    if (!res.ok) return json({ verified: false, reason: "session_not_found" }, 404);
    const session = res.body;
    if (session.payment_status !== "paid") {
      return json({ verified: false, reason: "Payment has not cleared with Stripe yet.", amount_paid: null, release_queued: false });
    }
    const settled = await settleStripeSession(db, session, `verify:${session.id}`);
    return json({
      verified: settled.settled, reason: settled.settled ? "" : settled.reason,
      amount_paid: Number(session.amount_total) / 100, release_queued: settled.settled,
    });
  }

  if (action !== "create") return json({ error: "unknown_action" }, 400);
  const engagementId = String(body?.engagement_id ?? "");
  const leg = String(body?.payment_type ?? body?.leg ?? "down_payment") as Leg;
  if (!engagementId || !LEGS.includes(leg)) return json({ error: "engagement_id and valid payment_type required" }, 400);

  const gate = await requireOwner(req, db, engagementId, leg);
  if (gate.error) return gate.error;
  const eng = gate.eng;
  if (!stripeKey) return json({ error: "stripe_not_configured", missing_secrets: ["STRIPE_SECRET_KEY or STRIPE_API_KEY"], actor: gate.actor }, 503);
  if (eng[`${leg}_verified`] === true) return json({ error: "leg_already_paid" }, 409);
  const amount = Number(eng[leg]);
  if (!Number.isFinite(amount) || amount <= 0) return json({ error: "leg_amount_not_set" }, 422);
  const customerEmail = String(body?.customer_email ?? eng.contact_email ?? "").trim().toLowerCase();

  const form = new URLSearchParams({
    mode: "payment",
    success_url: `${appUrl}/payment-success?session_id={CHECKOUT_SESSION_ID}&type=${leg}`,
    cancel_url: `${appUrl}/payment-cancelled`,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(Math.round(amount * 100)),
    "line_items[0][price_data][product_data][name]": `${eng.service_type ?? "Service"} — ${leg === "down_payment" ? "down payment" : "final payment"} (${eng.client_name})`,
    "metadata[engagement_id]": engagementId,
    "metadata[leg]": leg,
    "payment_intent_data[metadata][engagement_id]": engagementId,
    "payment_intent_data[metadata][leg]": leg,
  });
  if (customerEmail) form.set("customer_email", customerEmail);

  const res = await stripe("/v1/checkout/sessions", stripeKey, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": `ql-${engagementId}-${leg}-${Math.round(amount * 100)}` },
    body: form.toString(),
  });
  if (!res.ok) return json({ error: "stripe_checkout_failed", detail: res.body?.error?.message ?? res.status }, 502);
  const session = res.body;

  const patch: Record<string, unknown> = {
    [`${leg}_source`]: "Stripe", [`${leg}_reference`]: session.id, updated_at: new Date().toISOString(),
  };
  if (leg === "down_payment") { patch.stripe_invoice_id = session.id; patch.stripe_invoice_url = session.url; }
  else {
    patch.final_payment_checkout_session_id = session.id;
    patch.final_payment_checkout_url = session.url;
    patch.final_payment_requested_at = new Date().toISOString();
  }
  await db.from("engagements").update(patch).eq("id", engagementId);

  return json({ ok: true, url: session.url, session_id: session.id, customer_id: session.customer ?? null, emailed: false, amount, leg });
});
