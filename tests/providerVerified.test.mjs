import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assertPaidEvidence,
  classifyProvenance,
  countsInMoneyTotals,
  isProviderVerifiedPayment,
  providerVerifiedTotal,
} from "../providerVerified.js";

const stripePaid = {
  status: "paid",
  provider: "stripe",
  provider_payment_id: "pi_123456",
  paid_at: "2027-01-02T12:00:00Z",
  settlement_evidence: { verified_via: "stripe_checkout_session", session_id: "cs_123" },
  amount: 750,
};
const strikePaid = {
  status: "paid",
  provider: "strike",
  provider_payment_id: "strike-invoice-1",
  paid_at: "2027-01-02T12:00:00Z",
  settlement_evidence: { verified_via: "strike_invoice_paid", invoice_id: "strike-invoice-1" },
  amount: 750,
};

test("provider-verified Stripe and Strike payments count", () => {
  assert.equal(isProviderVerifiedPayment(stripePaid), true);
  assert.equal(isProviderVerifiedPayment(strikePaid), true);
  assert.equal(providerVerifiedTotal([stripePaid, strikePaid]), 1500);
});

test("paid without provider evidence is quarantined, never totalled", () => {
  const fake = { status: "paid", provider: "stripe", amount: 100000 };
  assert.equal(isProviderVerifiedPayment(fake), false);
  assert.equal(countsInMoneyTotals(fake), false);
  assert.equal(providerVerifiedTotal([fake, stripePaid]), 750);
  assert.throws(() => assertPaidEvidence(fake), /paid requires provider evidence/);
});

test("estimate promoted to paid does not count", () => {
  const estimate = { status: "paid", estimated_value: 250, amount: 250 };
  assert.equal(classifyProvenance(estimate), "estimate_discovered");
  assert.equal(providerVerifiedTotal([estimate]), 0);
});

test("seed/demo, manual admin and pending-backend rows are classified", () => {
  assert.equal(classifyProvenance({ source_system: "seed_demo" }), "seed_demo");
  assert.equal(
    classifyProvenance({ provider: "legacy_unverified", status: "reconciliation_required" }),
    "manual_admin",
  );
  assert.equal(
    classifyProvenance({ status: "pending", notes: "Awaiting Builder+ backend function" }),
    "pending_backend_stub",
  );
  assert.equal(classifyProvenance({ status: "quoted" }), "quoted");
  assert.equal(classifyProvenance({ status: "paid" }), "reconciliation_required");
});

test("verified revenue row counts only with validated source + reference", () => {
  const revenue = {
    provenance_class: "provider_verified",
    source_validated: true,
    stripe_reference: "pi_123456",
    amount: 750,
  };
  assert.equal(countsInMoneyTotals(revenue), true);
  assert.equal(countsInMoneyTotals({ ...revenue, source_validated: false }), false);
  assert.equal(countsInMoneyTotals({ ...revenue, stripe_reference: "" }), false);
});

test("extraordinary admin transfer without tx proof contributes $0", () => {
  const admin = { status: "settled", amount: 1000, provider: "legacy_unverified" };
  assert.equal(providerVerifiedTotal([admin]), 0);
});
