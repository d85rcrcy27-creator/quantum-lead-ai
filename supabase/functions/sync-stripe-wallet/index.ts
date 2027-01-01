// sync-stripe-wallet: port of the Base44 "syncStripeWallet" function.
// Reads the live Stripe balance + balance transactions (charges, fees,
// refunds, payouts) server-side and mirrors them into Supabase
// (stripe_wallet_movements / stripe_wallet_snapshots, RLS owner-or-admin
// read, service-role write). Read-only against Stripe: never moves money.
// Secrets (Supabase Edge Function secrets): STRIPE_SECRET_KEY (or
// STRIPE_API_KEY). Optional: WALLET_OWNER_EMAILS (comma-separated) to
// override the built-in business-owner allowlist.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

// SHA-256 of the business owner's login email (kept hashed so the public
// repo does not publish the address). Admins (profiles.role = 'admin')
// are also allowed. WALLET_OWNER_EMAILS overrides this when set.
const OWNER_EMAIL_SHA256 = [
  "39a7d8aa34cd163984531abe342fa52ca7d930f37e5786e880e7ed41d49b54fc",
  // Owner's second login account (same person); without it /vault showed
  // a misleading "Stripe not connected" when signed in with that account.
  "183b114a5eabaadba57cd12dbb86910690f8c960da3306abedea06939261b912",
];

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function isWalletOwner(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const override = (Deno.env.get("WALLET_OWNER_EMAILS") ?? "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (override.length > 0) return override.includes(normalized);
  return OWNER_EMAIL_SHA256.includes(await sha256Hex(normalized));
}

async function stripe(path: string, key: string) {
  const res = await fetch(`https://api.stripe.com${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

const dollars = (cents: unknown) => Math.round(Number(cents ?? 0)) / 100;
const iso = (unixSeconds: unknown) =>
  Number(unixSeconds) > 0 ? new Date(Number(unixSeconds) * 1000).toISOString() : null;

function mapMovement(txn: any, payoutsById: Map<string, any>) {
  const type = String(txn.type ?? "");
  const amountCents = Number(txn.amount ?? 0);
  const feeCents = Number(txn.fee ?? 0);
  const netCents = Number(txn.net ?? amountCents - feeCents);
  const sourceId = typeof txn.source === "string" ? txn.source : txn.source?.id ?? null;
  const payout = type === "payout" && sourceId ? payoutsById.get(sourceId) : null;
  const available = Number(txn.available_on ?? 0) * 1000 <= Date.now();

  let direction: "in" | "out";
  let fromLabel: string;
  let toLabel: string;
  let status: string;

  if (type === "payout") {
    direction = "out";
    fromLabel = "Stripe balance";
    const last4 = payout?.destination?.last4;
    toLabel = last4 ? `Your bank ••${last4}` : "Your bank";
    status = String(payout?.status ?? (available ? "paid" : "in_transit"));
  } else if (type === "charge" || type === "payment") {
    direction = "in";
    fromLabel = txn.description ? String(txn.description).slice(0, 80) : "Customer payment";
    toLabel = "Stripe balance";
    status = available ? "available" : "pending";
  } else if (type === "refund" || type === "payment_refund" || type === "payment_failure_refund") {
    direction = "out";
    fromLabel = "Stripe balance";
    toLabel = "Customer refund";
    status = available ? "paid" : "pending";
  } else if (type.includes("fee")) {
    direction = "out";
    fromLabel = "Stripe balance";
    toLabel = "Stripe fees";
    status = "paid";
  } else {
    direction = netCents >= 0 ? "in" : "out";
    fromLabel = direction === "in" ? (txn.description ? String(txn.description).slice(0, 80) : "Stripe adjustment") : "Stripe balance";
    toLabel = direction === "in" ? "Stripe balance" : (txn.description ? String(txn.description).slice(0, 80) : "Stripe adjustment");
    status = available ? "available" : "pending";
  }

  return {
    id: String(txn.id),
    direction,
    amount: dollars(Math.abs(amountCents)),
    net: dollars(Math.abs(netCents)),
    fee: dollars(Math.abs(feeCents)),
    currency: String(txn.currency ?? "usd").toUpperCase(),
    status,
    from_label: fromLabel,
    to_label: toLabel,
    reference: sourceId,
    occurred_at: iso(txn.created),
    _type: type,
    _amount_cents: amountCents,
    _fee_cents: feeCents,
    _net_cents: netCents,
    _available_on: iso(txn.available_on),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") return json({ service: "sync-stripe-wallet", ready: true });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const db = admin();
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "unauthorized" }, 401);

  // Owner-or-admin gate: the Stripe wallet is the business owner's money,
  // so a merely-authenticated account must not read it.
  let ownerId: string | null = null;
  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
    const { data: profiles } = await db.from("profiles").select("id,email");
    for (const profile of profiles ?? []) {
      if (await isWalletOwner(profile.email)) { ownerId = profile.id; break; }
    }
  } else {
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return json({ error: "unauthorized" }, 401);
    const { data: profile } = await db.from("profiles").select("role,email").eq("id", data.user.id).maybeSingle();
    const allowed = profile?.role === "admin" || await isWalletOwner(data.user.email ?? profile?.email);
    if (!allowed) return json({ error: "forbidden", message: "This signed-in account is not the wallet owner, so the Stripe balance is hidden. Sign in with the business owner account and retry." }, 403);
    ownerId = data.user.id;
  }

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY") || Deno.env.get("STRIPE_API_KEY");
  if (!stripeKey) {
    return json({ error: "stripe_not_configured", message: "Stripe is not connected on the server yet: STRIPE_SECRET_KEY is missing from Supabase Edge Function secrets.", missing_secrets: ["STRIPE_SECRET_KEY or STRIPE_API_KEY"] }, 503);
  }

  const bal = await stripe("/v1/balance", stripeKey);
  if (!bal.ok) return json({ error: "stripe_balance_lookup_failed", status: bal.status }, 502);
  const sumCurrency = (entries: any[], currency: string) =>
    (entries ?? []).filter((e) => String(e.currency).toLowerCase() === currency)
      .reduce((sum, e) => sum + Number(e.amount ?? 0), 0);
  const currency = "usd";
  const availableCents = sumCurrency(bal.body.available, currency);
  const pendingCents = sumCurrency(bal.body.pending, currency);
  const livemode = bal.body.livemode === true;

  const payoutsRes = await stripe("/v1/payouts?limit=100&expand[]=data.destination", stripeKey);
  const payoutsById = new Map<string, any>(
    (payoutsRes.ok ? payoutsRes.body.data ?? [] : []).map((p: any) => [String(p.id), p]),
  );

  const transactions: any[] = [];
  let startingAfter: string | null = null;
  for (let page = 0; page < 3; page++) {
    const qs = new URLSearchParams({ limit: "100" });
    if (startingAfter) qs.set("starting_after", startingAfter);
    const res = await stripe(`/v1/balance_transactions?${qs}`, stripeKey);
    if (!res.ok) return json({ error: "stripe_transactions_lookup_failed", status: res.status }, 502);
    const data = res.body.data ?? [];
    transactions.push(...data);
    if (!res.body.has_more || data.length === 0) break;
    startingAfter = String(data[data.length - 1].id);
  }

  const mapped = transactions.map((txn) => mapMovement(txn, payoutsById));
  const syncedAt = new Date().toISOString();

  // Mirror into Supabase (service-role write; RLS owner-or-admin read).
  // Settlement tables (payments/revenue_log) are untouched: the webhook
  // remains the only writer that can mark revenue as received.
  if (mapped.length > 0) {
    const rows = mapped.map((m) => ({
      stripe_transaction_id: m.id,
      owner_id: ownerId,
      direction: m.direction,
      type: m._type,
      amount_cents: m._amount_cents,
      fee_cents: m._fee_cents,
      net_cents: m._net_cents,
      currency: m.currency,
      status: m.status,
      from_label: m.from_label,
      to_label: m.to_label,
      reference: m.reference,
      occurred_at: m.occurred_at,
      available_on: m._available_on,
      livemode,
      synced_at: syncedAt,
    }));
    const { error } = await db.from("stripe_wallet_movements")
      .upsert(rows, { onConflict: "stripe_transaction_id" });
    if (error) return json({ error: "wallet_sync_write_failed", detail: error.message }, 500);
  }
  const { error: snapErr } = await db.from("stripe_wallet_snapshots").insert({
    owner_id: ownerId,
    available_cents: availableCents,
    pending_cents: pendingCents,
    currency: currency.toUpperCase(),
    livemode,
    synced_at: syncedAt,
  });
  if (snapErr) return json({ error: "wallet_snapshot_write_failed", detail: snapErr.message }, 500);

  return json({
    ok: true,
    balance: {
      available: dollars(availableCents),
      pending: dollars(pendingCents),
      currency: currency.toUpperCase(),
      livemode,
      synced_at: syncedAt,
    },
    movements: mapped.map(({ _type, _amount_cents, _fee_cents, _net_cents, _available_on, ...m }) => m),
  });
});
