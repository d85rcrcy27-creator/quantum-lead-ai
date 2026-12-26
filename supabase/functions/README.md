# Payment collection edge functions

Deployed to Supabase project `nexus-core-ai-quantum-lead-ai` (gbfqnbemoqvvrhxysgoe).
Customers pay engagements; dollars land in Stripe, BTC/Lightning in Strike;
webhooks settle engagement legs in Supabase. Legacy pending records are never
executed or auto-settled by these functions.

| Function | JWT | Purpose |
|---|---|---|
| `stripe-checkout` | yes | `create` Checkout session, `verify` session on return, `diagnostics` |
| `stripe-webhook` | no | Verifies `stripe-signature`, settles `checkout.session.completed` |
| `strike-invoice` | yes | Creates Strike invoice + quote (BOLT11) for a leg |
| `strike-invoice-webhook` | no | Verifies `X-Webhook-Signature`, re-fetches invoice, settles when PAID |

## Secrets to set in Supabase Dashboard → Edge Functions → Secrets
- `STRIPE_SECRET_KEY` — Stripe secret key for the destination KingAlpha account
- `STRIPE_WEBHOOK_SECRET` — signing secret of the Stripe webhook endpoint pointing at `https://gbfqnbemoqvvrhxysgoe.supabase.co/functions/v1/stripe-webhook` (event: `checkout.session.completed`)
- `STRIKE_API_KEY` — Strike API key (invoice create/read scopes)
- `STRIKE_WEBHOOK_SECRET` — secret chosen when creating the Strike webhook subscription pointing at `https://gbfqnbemoqvvrhxysgoe.supabase.co/functions/v1/strike-invoice-webhook` (event: `invoice.updated`)
- `APP_URL` (optional) — defaults to `https://quantum-lead-ai-sigma.vercel.app`
