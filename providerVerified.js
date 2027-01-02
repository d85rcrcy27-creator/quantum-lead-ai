// Provider-verified money classification — JS mirror of
// supabase/migrations/20270102120500_provider_verified_quarantine.sql
//
// Only provenance_class === "provider_verified" may count in money totals.
// Estimates, seed/demo rows, bot syncs, manual/admin entries and
// "pending backend" stubs are quarantined, never deleted and never totalled.

export const PROVENANCE_CLASSES = [
  "seed_demo",
  "estimate_discovered",
  "quoted",
  "manual_admin",
  "pending_backend_stub",
  "provider_verified",
  "reconciliation_required",
];

const VERIFIED_VIA = new Set([
  "stripe_checkout_session",
  "stripe_invoice_paid",
  "strike_invoice_paid",
]);

const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;

/** True only for a payments row with real Stripe/Strike settlement evidence. */
export function isProviderVerifiedPayment(record) {
  if (!record || record.status !== "paid") return false;
  if (record.provider !== "stripe" && record.provider !== "strike") return false;
  if (!nonEmpty(record.provider_payment_id)) return false;
  if (!record.paid_at) return false;
  return VERIFIED_VIA.has(record.settlement_evidence?.verified_via);
}

/** Classify a payments/revenue/payout-shaped record by provenance. */
export function classifyProvenance(record) {
  if (!record) return "reconciliation_required";
  if (isProviderVerifiedPayment(record)) return "provider_verified";
  if (
    record.provenance_class === "provider_verified" &&
    record.source_validated === true &&
    (nonEmpty(record.stripe_reference) ||
      nonEmpty(record.strike_invoice_id) ||
      nonEmpty(record.lightning_payment_hash))
  ) {
    return "provider_verified";
  }
  const source = `${record.source_system ?? ""} ${record.source_app ?? ""} ${
    record.metadata?.provenance ?? ""
  }`;
  if (/(seed|demo|synthetic|sample|placeholder)/i.test(source)) return "seed_demo";
  if (record.estimated_value != null && record.status === "paid") {
    return "estimate_discovered";
  }
  if (record.provider === "legacy_unverified" || record.payment_method === "legacy_import") {
    return "manual_admin";
  }
  if (record.status === "pending" && /awaiting.*backend/i.test(record.notes ?? "")) {
    return "pending_backend_stub";
  }
  if (record.status === "quoted") return "quoted";
  return "reconciliation_required";
}

export const countsInMoneyTotals = (record) =>
  classifyProvenance(record) === "provider_verified";

/** Sum only provider-verified amounts; quarantined rows contribute $0. */
export function providerVerifiedTotal(records) {
  return (records ?? [])
    .filter(countsInMoneyTotals)
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
}

/** Guard used before any code path marks something paid/settled. */
export function assertPaidEvidence(record) {
  if (!isProviderVerifiedPayment(record)) {
    throw new Error(
      "paid requires provider evidence (provider, provider_payment_id, paid_at, settlement_evidence.verified_via)",
    );
  }
  return true;
}
