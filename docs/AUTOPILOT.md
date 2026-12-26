# Quantum/Nexus autopilot: opportunity -> positive payment

Goal (Elohm, 2026-12-25): every discovered opportunity should later become a
positive payment in his Stripe (USD) or Strike (BTC) account, autonomously.

## Loop
1. **Discover** — scout sources (GitHub bounties, make.fun, AgentExchange,
   Taskmarket, Kaggle, Devpost, DoraHacks...) into `nexuscore.opportunity_pipeline`.
2. **Qualify** — score, price (estimated_value/currency), dedupe; unpriced stay `qualifying`.
3. **Proposal** — draft proposal; status `proposal_prepared`.
   **Gate: submitting a bid/proposal or contacting a customer/platform needs
   Elohm approval unless he explicitly enables a source.**
4. **Convert** — `sync_opportunity_engagements()` (idempotent): proposal_prepared/
   accepted + priced discovered -> `public.engagements`, quoted, 50/50 legs,
   external_id = opportunity id. No external contact.
5. **Payment link/invoice (on demand, owner JWT)** — `pipeline-sync` action
   `payment_link`: USD/stablecoin -> Stripe Checkout (stripe-checkout),
   BTC -> Strike Lightning invoice (strike-invoice). References stored on engagement.
6. **Settlement** — stripe-webhook / strike-invoice-webhook verify and mark legs
   paid+verified, write payments/revenue_log; trigger flips opportunity to `paid`
   on paid_in_full. Payments are inbound only to Elohm's accounts.
7. **Report** — `opportunity_pipeline_report()` + `opportunity_payment_dashboard`
   view; scheduled summary to Elohm (pipeline value -> quoted -> paid).

## Where each stage runs
- **Supabase pg_cron / edge functions**: conversion sync, report, settlement
  webhooks, status flow-back. Deterministic, no LLM needed.
  Schedule example (after enabling pg_cron + pg_net, service-role bearer):
  hourly POST pipeline-sync {action:"sync"}, daily {action:"report"}.
- **Muse scheduled jobs (cron)**: discovery scouting, qualification/pricing,
  proposal drafting, daily report to Elohm, exception alerts (expired invoices,
  webhook failures). LLM judgment stages live here.
- Current apparatus state (2026-12-25): bot_configs 0, live_bot 0,
  execution_queue 0, bot_execution_runs 1, agent_registry 10 — the bot layer is
  registered but not running; this pipeline does not depend on it.

## Guardrails
- No spending, no outbound payments, no paying customers/platforms.
- No bid/proposal submission or customer contact without Elohm approval
  (per-source enablement possible later).
- Payment links/invoices generated on demand by owner; autopilot sync/report
  never creates live payment obligations unattended.
- Legacy reconciliation_required records are never auto-settled.
- Platform bounties (GitHub, make.fun, AgentExchange, Taskmarket, Kaggle,
  Devpost, DoraHacks) may pay through the platform (USDC/USDT/OUSD, platform
  balance) rather than Stripe/Strike; engagement records the expected value,
  settlement is only marked paid on verified inbound funds.

## To turn autopilot on, Elohm must approve/provide
1. Merge feat/supabase-wiring to main (after preview login test).
2. Supabase secrets: STRIPE_SECRET_KEY (71Ji account), STRIPE_WEBHOOK_SECRET
   (webhook endpoint already created), confirm STRIKE_API_KEY/STRIKE_WEBHOOK_SECRET
   (appear set) + Strike invoice.updated subscription to strike-invoice-webhook.
3. Approve Muse scheduled jobs: discovery/qualify cadence + daily report time.
4. Approve (or not) per-source proposal submission; default is draft-only.
5. Optional: enable pg_cron in Supabase for hourly sync (or Muse cron calls it).
