export const STRIPE = "Stripe";
export const STRIKE = "Strike";

// Stripe (Checkout + webhook) and Strike (Lightning invoice + invoice.updated
// webhook, re-fetched from Strike before settling) both have live server-side
// verification adapters in Supabase Edge Functions.
export const ACTIVE_PAYMENT_SOURCES = [STRIPE, STRIKE];
export const LEGACY_PAYMENT_SOURCES = ["Crypto (on-chain)", "Bank transfer", "Cash", "Other"];
export const PAYMENT_SOURCE_OPTIONS = [...ACTIVE_PAYMENT_SOURCES, ...LEGACY_PAYMENT_SOURCES];

export const REFERENCE_FIELDS = [
  "stripe_payment_intent_id",
  "stripe_invoice_id",
  "lightning_payment_hash",
];

const STRIPE_INTENT_RE = /^pi_[A-Za-z0-9]{6,}$/;
const STRIPE_INVOICE_RE = /^(in|cs)_[A-Za-z0-9]{6,}$/;
const STRIPE_ANY_RE = /^(pi|in|cs)_[A-Za-z0-9]{6,}$/;
const LIGHTNING_HASH_RE = /^[a-fA-F0-9]{64}$/;

export const isActiveSource = (source) => ACTIVE_PAYMENT_SOURCES.includes(source);
export const isLegacySource = (source) => LEGACY_PAYMENT_SOURCES.includes(source);
export const isValidLightningHash = (value) => LIGHTNING_HASH_RE.test((value || "").trim());

export function validateStripeReference(paymentIntentId, invoiceId) {
  const intent = (paymentIntentId || "").trim();
  const invoice = (invoiceId || "").trim();

  if (intent && !STRIPE_INTENT_RE.test(intent)) {
    return { valid: false, field: "stripe_payment_intent_id", error: "Stripe payment intent IDs start with pi_ and are at least 6 characters." };
  }
  if (invoice && !STRIPE_INVOICE_RE.test(invoice)) {
    return { valid: false, field: "stripe_invoice_id", error: "Stripe invoice IDs start with in_ (checkout session IDs start with cs_)." };
  }
  if (!intent && !invoice) {
    return { valid: false, field: "reference", error: "Add the Stripe payment intent ID or invoice ID for this payment." };
  }
  return { valid: true, field: null, error: null };
}

export function validateStrikeReference(invoiceId, lightningHash, preimage) {
  const invoice = (invoiceId || "").trim();
  const hash = (lightningHash || "").trim();
  const pre = (preimage || "").trim();
  if (invoice && (invoice.length < 6 || invoice.length > 200)) {
    return { valid: false, field: "strike_invoice_id", error: "Strike invoice IDs are between 6 and 200 characters." };
  }
  if (hash && !LIGHTNING_HASH_RE.test(hash)) {
    return { valid: false, field: "lightning_payment_hash", error: "Lightning payment hashes must be exactly 64 hex characters." };
  }
  if (pre && !LIGHTNING_HASH_RE.test(pre)) {
    return { valid: false, field: "lightning_preimage", error: "Lightning preimages must be exactly 64 hex characters." };
  }
  if (!invoice && !hash) {
    return { valid: false, field: "reference", error: "Add the Strike invoice ID or a 64-character Lightning payment hash." };
  }
  return { valid: true, field: null, error: null };
}

export function validateSourceReference({ source, stripePaymentIntentId, stripeInvoiceId, strikeInvoiceId, lightningPaymentHash, lightningPreimage }) {
  if (!isActiveSource(source)) {
    return { valid: false, field: "payment_source", error: "Select Stripe or Strike. Legacy payment sources cannot release work." };
  }
  if (source === STRIKE) return validateStrikeReference(strikeInvoiceId, lightningPaymentHash, lightningPreimage);
  return validateStripeReference(stripePaymentIntentId, stripeInvoiceId);
}

export function validateLegReference(source, reference) {
  const value = (reference || "").trim();
  if (!isActiveSource(source)) {
    return { valid: false, error: "Select Stripe or Strike." };
  }
  if (source === STRIKE) {
    return value.length >= 6 && value.length <= 200
      ? { valid: true, error: null }
      : { valid: false, error: "Add the Strike invoice ID (6-200 characters)." };
  }
  if (!value) return { valid: false, error: "Add the Stripe payment intent, invoice, or checkout session ID." };
  return STRIPE_ANY_RE.test(value)
    ? { valid: true, error: null }
    : { valid: false, error: "Stripe references start with pi_, in_ or cs_." };
}

export function primaryReference(record) {
  if (!record) return "";
  if (record.payment_source === STRIPE) return (record.stripe_reference || record.stripe_payment_intent_id || record.stripe_invoice_id || "").trim();
  if (record.payment_source === STRIKE) return (record.strike_invoice_id || record.lightning_payment_hash || "").trim();
  return (record.stripe_payment_intent_id || record.stripe_invoice_id || record.strike_invoice_id || record.lightning_payment_hash || record.stripe_reference || "").trim();
}

export function revenueValidation(record) {
  const source = record?.payment_source;
  if (!source) return { validated: false, reason: "Incomplete: missing source" };
  if (!isActiveSource(source)) return { validated: false, reason: `Incomplete: ${source} is a legacy source` };
  if (source === STRIKE) {
    return record?.source_validated === true && (record?.strike_invoice_id || record?.lightning_payment_hash)
      ? { validated: true, reason: null }
      : { validated: false, reason: "Payment has not been verified by the Strike server webhook." };
  }
  if (record?.source_validated !== true || !record?.stripe_reference) {
    return { validated: false, reason: "Payment has not been verified by the Stripe server webhook." };
  }
  const check = validateStripeReference(record.stripe_payment_intent_id, record.stripe_invoice_id || record.stripe_reference);
  return check.valid ? { validated: true, reason: null } : { validated: false, reason: `Incomplete: ${check.error}` };
}

export const isValidatedRevenue = (record) => revenueValidation(record).validated;

export function referenceLabel(field) {
  switch (field) {
    case "stripe_payment_intent_id": return "Stripe payment intent ID";
    case "stripe_invoice_id": return "Stripe invoice ID";
    case "lightning_payment_hash": return "Lightning payment hash";
    default: return "reference";
  }
}
