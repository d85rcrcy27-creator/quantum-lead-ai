// strike-invoice-webhook: on invoice.updated, verify signature, re-fetch the
// invoice from Strike, and if PAID settle the matching engagement leg into
// engagements/payments/revenue_log. Idempotent.
// Secrets: STRIKE_API_KEY, STRIKE_WEBHOOK_SECRET.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const LEGS = ["down_payment", "final_payment"] as const;
type Leg = (typeof LEGS)[number];

async function verifySignature(raw: string, signature: string, secret: string): Promise<boolean> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  let binary = "";
  for (const b of digest) binary += String.fromCharCode(b);
  const supplied = signature.trim().replace(/^sha256=/i, "");
  const eq = (a: string, b: string) => {
    if (a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  };
  return eq(supplied.toLowerCase(), hex) || eq(supplied, btoa(binary));
}

Deno.serve(async (req: Request) => {
  if (req.method === "GET") return json({ service: "strike-invoice-webhook", ready: true });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const strikeKey = Deno.env.get("STRIKE_API_KEY");
  const webhookSecret = Deno.env.get("STRIKE_WEBHOOK_SECRET");
  if (!strikeKey || !webhookSecret) {
    return json({
      error: "webhook_not_configured",
      missing_secrets: [!strikeKey && "STRIKE_API_KEY", !webhookSecret && "STRIKE_WEBHOOK_SECRET"].filter(Boolean),
    }, 503);
  }

  const raw = await req.text();
  const signature = req.headers.get("X-Webhook-Signature") ?? "";
  if (!signature || !(await verifySignature(raw, signature, webhookSecret))) {
    return json({ error: "invalid_signature" }, 401);
  }
  let event: any;
  try { event = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }

  const eventType = String(event?.eventType ?? event?.type ?? "");
  const eventId = String(event?.id ?? event?.eventId ?? "");
  const invoiceId = String(event?.data?.entityId ?? event?.entityId ?? "");
  if (eventType !== "invoice.updated") return json({ ok: true, ignored: true, eventType });
  if (!invoiceId) return json({ error: "missing_invoice_id" }, 400);

  const invRes = await fetch(`https://api.strike.me/v1/invoices/${encodeURIComponent(invoiceId)}`, {
    headers: { Authorization: `Bearer ${strikeKey}`, Accept: "application/json" },
  });
  if (!invRes.ok) return json({ error: "strike_invoice_lookup_failed", status: invRes.status }, 502);
  const invoice = await invRes.json();
  if (String(invoice?.state ?? "").toUpperCase() !== "PAID") {
    return json({ ok: true, pending: true, state: invoice?.state ?? "unknown" });
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Match engagement leg by stored Strike invoice reference; fall back to
  // correlationId ql-<engagementId>-<leg>-<ts>.
  let eng: any = null;
  let leg: Leg | null = null;
  for (const candidate of LEGS) {
    const { data } = await db.from("engagements").select("*")
      .eq(`${candidate}_reference`, invoiceId).eq(`${candidate}_source`, "Strike").maybeSingle();
    if (data) { eng = data; leg = candidate; break; }
  }
  if (!eng && typeof invoice.correlationId === "string") {
    const m = invoice.correlationId.match(/^ql-([0-9a-f-]{36})-(down_payment|final_payment)-/);
    if (m) {
      const { data } = await db.from("engagements").select("*").eq("id", m[1]).maybeSingle();
      if (data) { eng = data; leg = m[2] as Leg; }
    }
  }
  if (!eng || !leg) return json({ ok: true, unmatched: true, invoice_id: invoiceId });

  const invoiceAmount = Number(invoice?.amount?.amount);
  const invoiceCurrency = String(invoice?.amount?.currency ?? "");
  const expected = Number(eng[leg]);
  if (invoiceCurrency !== "USD" || !Number.isFinite(invoiceAmount) || Math.abs(invoiceAmount - expected) > 0.005) {
    return json({ error: "amount_mismatch", expected, got: invoiceAmount, currency: invoiceCurrency }, 422);
  }

  const now = new Date().toISOString();
  const settleKey = eventId || `strike-invoice:${invoiceId}`;
  try {
    const { data: existing } = await db.from("payments").select("id")
      .eq("provider", "strike").eq("provider_payment_id", invoiceId).maybeSingle();
    if (!existing) {
      const { error } = await db.from("payments").insert({
        owner_id: eng.created_by, provider: "strike", provider_payment_id: invoiceId,
        amount: expected, currency: "USD", status: "paid", paid_at: now,
        payment_method: "lightning", network: "Bitcoin", asset: "BTC",
        idempotency_key: settleKey, provider_status: "PAID", recovery_state: "reconciled",
        source_system: "quantum-lead-ai", source_record_id: `${eng.id}:${leg}`,
        metadata: { engagement_id: eng.id, leg, strike_event_id: eventId || null, correlation_id: invoice.correlationId ?? null },
        settlement_evidence: { verified_via: "strike_invoice_paid", invoice_id: invoiceId },
        last_reconciled_at: now,
      });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    }
    const { error: revErr } = await db.from("revenue_log").insert({
      engagement_id: eng.id, client_name: eng.client_name, amount: expected, payment_type: leg,
      paid_at: now, created_by: eng.created_by, data_quality_status: "verified",
      source_app: "quantum-lead-ai", external_id: `strike:${invoiceId}`,
    });
    if (revErr && !revErr.message.includes("duplicate")) throw new Error(revErr.message);

    const other: Leg = leg === "down_payment" ? "final_payment" : "down_payment";
    const otherPaid = eng[`${other}_verified`] === true || Number(eng[other]) <= 0;
    const status = otherPaid ? "paid_in_full" : leg === "down_payment" ? "down_payment_received" : "completed";
    const { error: updErr } = await db.from("engagements").update({
      [`${leg}_status`]: "paid", [`${leg}_verified`]: true,
      [`${leg}_source`]: "Strike", [`${leg}_reference`]: invoiceId, status, updated_at: now,
    }).eq("id", eng.id);
    if (updErr) throw new Error(updErr.message);
  } catch (e) {
    console.error("strike settlement failed", e);
    return json({ error: "settlement_failed" }, 500);
  }
  return json({ ok: true, settled: true, engagement_id: eng.id, leg, amount: expected });
});
