// strike-invoice: create a Strike invoice + Lightning quote (BOLT11) for an
// engagement leg. Funds land in Elohm's Strike account; settlement happens in
// strike-invoice-webhook when Strike reports the invoice PAID.
// Secrets: STRIKE_API_KEY.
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") return json({ service: "strike-invoice", ready: true });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const strikeKey = Deno.env.get("STRIKE_API_KEY");
  if (!strikeKey) return json({ error: "strike_not_configured", missing_secrets: ["STRIKE_API_KEY"] }, 503);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const engagementId = String(body?.engagement_id ?? "");
  const leg = String(body?.payment_type ?? body?.leg ?? "down_payment") as Leg;
  if (!engagementId || !LEGS.includes(leg)) return json({ error: "engagement_id and valid payment_type required" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: eng } = await db.from("engagements").select("*").eq("id", engagementId).maybeSingle();
  if (!eng) return json({ error: "engagement_not_found" }, 404);
  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
    // Autopilot: ONLY post-acceptance, unverified leg, amount > 0 (re-checked).
    if (!(eng.proposal_accepted === true && eng[`${leg}_verified`] !== true && Number(eng[leg]) > 0)) {
      await db.from("audit_events").insert({ owner_id: eng.created_by, event_type: "payment_link_rejected_pre_acceptance", source_app: "quantum-lead-ai", entity_type: "engagement", entity_id: engagementId, metadata: { actor: "service_role_autopilot", leg, fn: "strike-invoice" } });
      return json({ error: "payment_link_requires_acceptance" }, 403);
    }
    await db.from("audit_events").insert({ owner_id: eng.created_by, event_type: "payment_link_requested", source_app: "quantum-lead-ai", entity_type: "engagement", entity_id: engagementId, metadata: { actor: "service_role_autopilot", leg, fn: "strike-invoice" } });
  } else {
    const { data: userData, error: userErr } = await db.auth.getUser(token);
    if (userErr || !userData.user) return json({ error: "unauthorized" }, 401);
    if (eng.created_by !== userData.user.id) {
      const { data: profile } = await db.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
      if (profile?.role !== "admin") return json({ error: "forbidden" }, 403);
    }
  }
  if (eng[`${leg}_verified`] === true) return json({ error: "leg_already_paid" }, 409);
  const amount = Number(eng[leg]);
  if (!Number.isFinite(amount) || amount <= 0) return json({ error: "leg_amount_not_set" }, 422);

  const strike = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`https://api.strike.me${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${strikeKey}`, Accept: "application/json", "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
  };

  const correlationId = `ql-${engagementId}-${leg}-${Date.now()}`;
  const inv = await strike("/v1/invoices", {
    method: "POST",
    body: JSON.stringify({
      correlationId,
      description: `${eng.service_type ?? "Service"} — ${leg === "down_payment" ? "down payment" : "final payment"} (${eng.client_name})`,
      amount: { amount: amount.toFixed(2), currency: "USD" },
    }),
  });
  if (!inv.ok || !inv.body?.invoiceId) {
    return json({ error: "strike_invoice_failed", detail: inv.body?.data?.message ?? inv.status }, 502);
  }
  const invoiceId = inv.body.invoiceId;

  const quote = await strike(`/v1/invoices/${encodeURIComponent(invoiceId)}/quote`, { method: "POST", body: "{}" });
  if (!quote.ok || !quote.body?.lnInvoice) {
    return json({ error: "strike_quote_failed", invoice_id: invoiceId, detail: quote.body?.data?.message ?? quote.status }, 502);
  }

  await db.from("engagements").update({
    [`${leg}_source`]: "Strike", [`${leg}_reference`]: invoiceId,
    [`${leg}_network`]: "Bitcoin", updated_at: new Date().toISOString(),
  }).eq("id", engagementId);

  return json({
    ok: true, invoice_id: invoiceId, ln_invoice: quote.body.lnInvoice,
    amount, currency: "USD", leg,
    expires: quote.body.expiration ?? quote.body.expirationInSec ?? null,
    target_amount: quote.body.targetAmount ?? null, source_amount: quote.body.sourceAmount ?? null,
  });
});
