# Provider-verified quarantine

Why the apps falsified data: they were built UI-and-ledger first, payment
verification second. Seed/demo records, estimates, bot/bulk sync, manual/admin
entries and "pending backend" stubs shared the same `paid` / `completed` /
`settled` / `revenue` statuses and totals as real settled money.

## Rules (migration `20270102120500_provider_verified_quarantine.sql`)

- Nothing is deleted. Legacy rows get a `provenance_class`
  (`seed_demo`, `estimate_discovered`, `quoted`, `manual_admin`,
  `pending_backend_stub`, `provider_verified`, `reconciliation_required`);
  claimed statuses without evidence are preserved in `metadata` and the row
  is quarantined as `reconciliation_required`.
- Only `provider_verified` counts in money totals
  (`provider_verified_revenue_totals`, dashboard `revenue_logged`,
  `providerVerifiedTotal()` in `providerVerified.js`).
- `payments.status = 'paid'` requires Stripe/Strike provider evidence:
  `provider_payment_id` + `paid_at` + `settlement_evidence.verified_via`
  (`stripe_checkout_session` / `stripe_invoice_paid` / `strike_invoice_paid`).
- `revenue_log` can only be created from a matching provider-verified
  payment. Webhooks insert `payments` first, so real settlement still works;
  bot/seed/manual revenue creation is disabled at the database.
- An engagement leg becomes paid/verified only with a matching
  provider-verified payment (`source_record_id = '<engagement>:<leg>'`);
  `paid_in_full` requires every nonzero leg verified.
- `payout_log.status = 'paid'` requires provider reference + `settled_at`
  + settlement evidence.
- `anon`/`authenticated` lose direct write access to `payments`,
  `revenue_log`, `payout_log`; service-role webhooks are the only writers.
- Base44/NexusCore records are not imported or added to Stripe/Strike.
  Re-activation requires provider evidence per record, reported first.

## Verify

- JS: `node --test tests/providerVerified.test.mjs`
- SQL (after applying the migration): run
  `supabase/tests/provider_verified_quarantine.sql` — it rolls back.
- Audit anytime: `select * from public.money_quarantine_summary;`
