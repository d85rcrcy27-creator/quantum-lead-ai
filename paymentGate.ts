const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import Stripe from 'npm:stripe@14.21.0';
import { secrets } from 'base44:runtime';
import { assertStripeAccountMatchesConfigured } from './stripeWallet.ts';

export async function getEngagementCustomer(base44: any, engagement: any) {
  if (engagement?.client_id) {
    const client = await db.asServiceRole.entities.Client.get(engagement.client_id)
      .catch((e: any) => e.status === 404 ? null : Promise.reject(e));
    if (client) return client;
  }
  const clients = await db.asServiceRole.entities.Client.filter({ business_name: engagement?.client_name });
  return clients.length === 1 ? clients[0] : null;
}

export async function isAdminPayer(base44: any, payerEmail: string) {
  const email = String(payerEmail || '').trim().toLowerCase();
  if (!email) return false;
  const users = await db.asServiceRole.entities.User.filter({ email });
  return users.some((user: any) => user.role === 'admin' || user.role === 'owner' || user.collaborator_role === 'owner');
}

async function verifyStripeRevenueLog(base44: any, stripe: any, log: any, engagement: any, client: any) {
  if (!log?.source_validated || log.payment_source !== 'Stripe') return false;
  if (!['down_payment', 'final_payment'].includes(log.payment_type)) return false;

  const appId = Deno.env.get('BASE44_APP_ID') || '';
  if (!appId) return false;

  const reference = String(log.stripe_reference || '').trim();
  let payment: any = null;
  let payerEmail = '';
  let amountPaid = 0;
  let paymentIntentId: string | null = null;
  let customerId: string | null = null;
  let metadata: any = {};

  if (reference.startsWith('cs_')) {
    payment = await stripe.checkout.sessions.retrieve(reference);
    if (payment.livemode !== true || payment.status !== 'complete' || payment.payment_status !== 'paid' || payment.currency !== 'usd') return false;
    metadata = payment.metadata || {};
    payerEmail = String(payment.customer_details?.email || payment.customer_email || '').trim().toLowerCase();
    amountPaid = Number(payment.amount_total || 0) / 100;
    paymentIntentId = typeof payment.payment_intent === 'string' ? payment.payment_intent : payment.payment_intent?.id || null;
    customerId = typeof payment.customer === 'string' ? payment.customer : payment.customer?.id || null;
    if (!payerEmail && customerId) {
      const customer = await stripe.customers.retrieve(customerId).catch(() => null);
      payerEmail = String(customer?.email || '').trim().toLowerCase();
    }
    if (log.stripe_invoice_id && payment.invoice && log.stripe_invoice_id !== (typeof payment.invoice === 'string' ? payment.invoice : payment.invoice.id)) return false;
  } else {
    const invoiceId = reference.startsWith('in_') ? reference : String(log.stripe_invoice_id || '');
    if (!invoiceId.startsWith('in_')) return false;
    payment = await stripe.invoices.retrieve(invoiceId);
    if (payment.livemode !== true || payment.status !== 'paid' || payment.paid !== true || payment.currency !== 'usd') return false;
    metadata = payment.metadata || {};
    payerEmail = String(payment.customer_email || '').trim().toLowerCase();
    amountPaid = Number(payment.amount_paid || 0) / 100;
    paymentIntentId = typeof payment.payment_intent === 'string' ? payment.payment_intent : payment.payment_intent?.id || null;
    customerId = typeof payment.customer === 'string' ? payment.customer : payment.customer?.id || null;
    if (!payerEmail && customerId) {
      const customer = await stripe.customers.retrieve(customerId).catch(() => null);
      payerEmail = String(customer?.email || '').trim().toLowerCase();
    }
  }

  if (metadata.base44_app_id !== appId || metadata.engagement_id !== engagement.id || metadata.payment_type !== log.payment_type) return false;
  if (engagement.stripe_customer_id && customerId && engagement.stripe_customer_id !== customerId) return false;
  if (log.stripe_payment_intent_id && paymentIntentId && log.stripe_payment_intent_id !== paymentIntentId) return false;

  const savedEmail = String(client?.contact_email || '').trim().toLowerCase();
  const recordedPayerEmail = String(log.payer_email || '').trim().toLowerCase();
  if (!savedEmail || !payerEmail || savedEmail !== payerEmail || recordedPayerEmail !== payerEmail) return false;
  if (await isAdminPayer(base44, payerEmail)) return false;

  const required = log.payment_type === 'down_payment'
    ? Number(engagement.down_payment || 0)
    : Number(engagement.final_payment || 0);
  if (!(required > 0) || amountPaid < required || !(amountPaid > 0)) return false;
  if (Math.abs(Number(log.amount || 0) - amountPaid) > 0.01) return false;

  return { valid: true, amountPaid, payment, log };
}

async function verifiedStripeLogs(base44: any, engagement: any) {
  const logs = await db.asServiceRole.entities.RevenueLog.filter({
    engagement_id: engagement.id,
    source_validated: true,
  });
  if (!logs.length) return [];
  const key = secrets.get('STRIPE_SECRET_KEY');
  if (!key) return [];
  await assertStripeAccountMatchesConfigured();
  const stripe = new Stripe(key);
  const client = await getEngagementCustomer(base44, engagement);
  const verified: any[] = [];
  for (const log of logs) {
    try {
      const result = await verifyStripeRevenueLog(base44, stripe, log, engagement, client);
      if (result) verified.push(result);
    } catch (error: any) {
      console.error('Stripe payment evidence recheck failed:', error?.message || error);
    }
  }
  return verified;
}

// Deposit gate: accepts a provider-verified deposit or a single payment covering
// the entire project. A partial final payment cannot start work.
export async function getVerifiedDeposit(base44: any, engagement: any) {
  if (!engagement?.id) return { paid: false, reason: 'Engagement is missing' };
  const depositAmount = Number(engagement.down_payment || 0);
  const totalValue = Number(engagement.total_value || 0);
  if (!(depositAmount > 0)) return { paid: false, reason: 'Deposit amount is not configured' };

  const verified = await verifiedStripeLogs(base44, engagement);
  const qualifying = verified.find((entry: any) =>
    (entry.log.payment_type === 'down_payment' && entry.amountPaid >= depositAmount) ||
    (totalValue > 0 && entry.amountPaid >= totalValue)
  );
  if (qualifying) {
    return {
      paid: true,
      payment: qualifying.log,
      amountPaid: qualifying.amountPaid,
      fullPayment: totalValue > 0 && qualifying.amountPaid >= totalValue,
    };
  }
  return { paid: false, reason: 'No matching live Stripe deposit from the saved customer email covers the required deposit' };
}

// Final-payment gate: requires a verified deposit plus a verified final payment,
// unless the original payment itself covered the full project value.
export async function getVerifiedFinalPayment(base44: any, engagement: any) {
  const deposit = await getVerifiedDeposit(base44, engagement);
  if (!deposit.paid) return { paid: false, reason: 'A verified customer deposit is required first' };
  if (deposit.fullPayment) return { paid: true, payment: deposit.payment, amountPaid: deposit.amountPaid, fullPayment: true };

  const finalAmount = Number(engagement?.final_payment || 0);
  if (!(finalAmount > 0)) return { paid: false, reason: 'Final payment amount is not configured' };
  const verified = await verifiedStripeLogs(base44, engagement);
  const final = verified.find((entry: any) =>
    entry.log.payment_type === 'final_payment' && entry.amountPaid >= finalAmount
  );
  if (!final) return { paid: false, reason: 'The remaining balance has not been confirmed as paid by Stripe' };
  return { paid: true, payment: final.log, amountPaid: final.amountPaid, fullPayment: true };
}

export async function resolveOpportunityEngagement(base44: any, opportunity: any) {
  let engagement = null;
  if (opportunity?.engagement_id) {
    engagement = await db.asServiceRole.entities.Engagement.get(opportunity.engagement_id)
      .catch((e: any) => e.status === 404 ? null : Promise.reject(e));
    if (engagement && (
      (engagement.opportunity_id && engagement.opportunity_id !== opportunity.id) ||
      (!engagement.opportunity_id && (
        engagement.client_name !== opportunity.business_name ||
        engagement.service_type !== opportunity.recommended_service ||
        Number(engagement.total_value) !== Number(opportunity.estimated_value || 500)
      ))
    )) engagement = null;
  }
  if (!engagement && opportunity?.id) {
    const matches = await db.asServiceRole.entities.Engagement.filter({ opportunity_id: opportunity.id });
    engagement = matches[0] || null;
  }
  if (!engagement && opportunity?.business_name && opportunity?.recommended_service) {
    const exactMatches = await db.asServiceRole.entities.Engagement.filter({
      client_name: opportunity.business_name,
      service_type: opportunity.recommended_service,
      total_value: Number(opportunity.estimated_value) || 500,
    });
    if (exactMatches.length === 1 && !exactMatches[0].opportunity_id) engagement = exactMatches[0];
  }
  if (!engagement) return null;
  if (engagement.opportunity_id && engagement.opportunity_id !== opportunity.id) return null;
  return engagement;
}
