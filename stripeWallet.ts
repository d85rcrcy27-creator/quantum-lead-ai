const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { secrets } from 'base44:runtime';

const STRIPE_API = 'https://api.stripe.com/v1';
const STRIPE_VERSION = '2025-10-29.clover';

// Convert Stripe's smallest-unit integers (cents) into display units.
export const toUnits = (value) => Math.round(Number(value) || 0) / 100;

const isoFromSeconds = (seconds) => (seconds ? new Date(Number(seconds) * 1000).toISOString() : null);

export async function stripeGet(path: string, params: Record<string, any> = {}) {
  const key = secrets.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('STRIPE_SECRET_KEY is not configured');

  const qs = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach((item) => qs.append(`${name}[]`, String(item)));
    else qs.append(name, String(value));
  }
  const query = qs.toString();

  const res = await fetch(`${STRIPE_API}${path}${query ? `?${query}` : ''}`, {
    headers: {
      Authorization: `Bearer ${key}`,
      'Stripe-Version': STRIPE_VERSION,
    },
    signal: AbortSignal.timeout(20000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `Stripe request failed (${res.status})`);
  return json;
}

export function destinationLabel(payout: any) {
  const destination = payout?.destination;
  if (destination && typeof destination === 'object') {
    const name = destination.bank_name || destination.brand || destination.account_type || 'Bank account';
    return destination.last4 ? `${name} •••• ${destination.last4}` : name;
  }
  return 'Linked bank account';
}

// Money leaving the Stripe balance toward the owner's bank account.
export function payoutToMovement(payout: any) {
  return {
    direction: 'out',
    provider: 'Stripe',
    amount: Math.abs(toUnits(payout.amount)),
    fee: 0,
    net: Math.abs(toUnits(payout.amount)),
    currency: (payout.currency || 'usd').toUpperCase(),
    from_label: 'Stripe balance',
    to_label: destinationLabel(payout),
    status: payout.status || 'pending',
    reference: payout.id,
    external_id: payout.id,
    occurred_at: isoFromSeconds(payout.created),
    available_on: isoFromSeconds(payout.arrival_date),
    note: `Stripe payout ${payout.id}`,
  };
}

// Money arriving in the Stripe balance from a client payment.
export function balanceTransactionToMovement(bt: any, extra: Record<string, any> = {}) {
  return {
    direction: 'in',
    provider: 'Stripe',
    amount: toUnits(bt.amount),
    fee: toUnits(bt.fee),
    net: toUnits(bt.net),
    currency: (bt.currency || 'usd').toUpperCase(),
    from_label: extra.from_label || 'Client payment',
    to_label: 'Stripe balance',
    status: bt.status || 'pending',
    reference: typeof bt.source === 'string' ? bt.source : bt.source?.id || bt.id,
    external_id: bt.id,
    occurred_at: isoFromSeconds(bt.created),
    available_on: isoFromSeconds(bt.available_on),
    client_name: extra.client_name || '',
    engagement_id: extra.engagement_id || '',
    note: `Stripe balance transaction ${bt.id}`,
  };
}

export async function upsertMovements(base44: any, movements: any[]) {
  const clean = movements.filter((m) => m && m.external_id);
  if (clean.length === 0) return { created: 0, updated: 0 };

  const ids = clean.map((m) => m.external_id);
  const existing = await db.asServiceRole.entities.FundMovement.filter({ external_id: { $in: ids } });
  const byExternalId = new Map(existing.map((row) => [row.external_id, row]));

  const toCreate = [];
  const toUpdate = [];
  for (const movement of clean) {
    const current = byExternalId.get(movement.external_id);
    if (!current) {
      toCreate.push(movement);
      continue;
    }
    const patch = { id: current.id };
    let changed = false;
    if (current.status !== movement.status) {
      patch.status = movement.status;
      changed = true;
    }
    if (movement.client_name && !current.client_name) {
      patch.client_name = movement.client_name;
      changed = true;
    }
    if (movement.engagement_id && !current.engagement_id) {
      patch.engagement_id = movement.engagement_id;
      changed = true;
    }
    if (changed) toUpdate.push(patch);
  }

  if (toCreate.length) await db.asServiceRole.entities.FundMovement.bulkCreate(toCreate);
  if (toUpdate.length) await db.asServiceRole.entities.FundMovement.bulkUpdate(toUpdate);
  return { created: toCreate.length, updated: toUpdate.length };
}

export async function assertStripeAccountMatchesConfigured() {
  const expected = secrets.get('STRIPE_LIVE_ACCOUNT_ID') || '';
  if (!expected.startsWith('acct_')) {
    throw new Error('STRIPE_LIVE_ACCOUNT_ID is not configured. Live checkout is blocked until the intended receiving account is pinned.');
  }
  const account = await stripeGet('/account');
  if (account.id !== expected) {
    throw new Error('The Stripe API key does not belong to the configured receiving account. Live checkout is blocked.');
  }
  return account;
}