const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import Stripe from 'npm:stripe@14.21.0';
import { assertStripeAccountMatchesConfigured } from '../../shared/stripeWallet.ts';
import { isAdminPayer } from '../../shared/paymentGate.ts';
import { findOrCreateStripeCustomer } from '../../shared/stripeCustomer.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await db.auth.me().catch((e: any) => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const appUrl = req.headers.get('X-Base44-App-Url');
    if (!appUrl) return Response.json({ error: 'Missing app URL header' }, { status: 500 });
    const origin = new URL(appUrl).origin;
    const body = await req.json().catch(() => ({}));
    const { engagement_id, payment_type } = body;
    const suppliedEmail = String(body.customer_email || '').trim().toLowerCase();

    if (!engagement_id || !['down_payment', 'final_payment'].includes(payment_type)) {
      return Response.json({ error: 'engagement_id and a valid payment_type are required' }, { status: 400 });
    }

    const engagement = await db.asServiceRole.entities.Engagement.get(engagement_id)
      .catch((e: any) => e.status === 404 ? null : Promise.reject(e));
    if (!engagement) return Response.json({ error: 'Engagement not found' }, { status: 404 });
    if (engagement.proposal_accepted !== true && engagement.down_payment_verified !== true) {
      return Response.json({ error: 'Customer acceptance of the proposal is required before creating a checkout session.' }, { status: 409 });
    }

    const isDown = payment_type === 'down_payment';
    if (!isDown) return Response.json({ error: 'Final payment checkout is created only after the deliverable passes quality review. Use the final-payment request workflow.' }, { status: 409 });
    if (engagement.proposal_accepted !== true) return Response.json({ error: 'The customer must accept the proposal before a deposit checkout is created.' }, { status: 409 });
    if (engagement.down_payment_verified === true) {
      return Response.json({ error: 'This payment has already been collected' }, { status: 409 });
    }
    if (!isDown && engagement.down_payment_verified !== true) {
      return Response.json({ error: 'The deposit must clear before a final-payment checkout can be issued.' }, { status: 409 });
    }

    const clients = await db.asServiceRole.entities.Client.filter({ business_name: engagement.client_name });
    let client = engagement.client_id
      ? await db.asServiceRole.entities.Client.get(engagement.client_id).catch(() => null)
      : clients.length === 1 ? clients[0] : null;
    const clientEmail = suppliedEmail || client?.contact_email || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
      return Response.json({ error: 'A valid customer email is required. Enter the customer email; do not use the app owner email.', customer_email_required: true }, { status: 400 });
    }
    if (await isAdminPayer(base44, clientEmail)) {
      return Response.json({ error: 'An administrator email cannot be used as the customer payer. Enter the actual customer email address.', customer_email_required: true }, { status: 400 });
    }
    if (suppliedEmail && client) {
      client = await db.asServiceRole.entities.Client.update(client.id, { contact_email: clientEmail });
    } else if (suppliedEmail && !client) {
      client = await db.asServiceRole.entities.Client.create({
        business_name: engagement.client_name,
        contact_email: clientEmail,
        status: 'active',
      });
    }
    if (client) {
      await db.asServiceRole.entities.Engagement.update(engagement_id, { client_id: client.id });
    }

    const amount = Number(isDown ? engagement.down_payment : engagement.final_payment);
    if (!(amount > 0)) return Response.json({ error: 'Invalid payment amount' }, { status: 400 });

    await assertStripeAccountMatchesConfigured();
    const stripe = new Stripe(secrets.get('STRIPE_SECRET_KEY'));
    const customer = await findOrCreateStripeCustomer(stripe, {
      existingCustomerId: engagement.stripe_customer_id,
      email: clientEmail,
      name: engagement.client_name,
      metadata: {
        base44_app_id: Deno.env.get('BASE44_APP_ID') || '',
        engagement_id,
        opportunity_id: engagement.opportunity_id || '',
      },
    });

    const invoiceMetadata = {
      base44_app_id: Deno.env.get('BASE44_APP_ID') || '',
      engagement_id,
      opportunity_id: engagement.opportunity_id || '',
      payment_type,
      client_name: engagement.client_name || '',
      amount: String(amount),
    };
    const legReferenceField = isDown ? 'down_payment_reference' : 'final_payment_reference';
    let session: any = null;
    const previousReference = engagement[legReferenceField];
    if (typeof previousReference === 'string' && previousReference.startsWith('cs_')) {
      const previous = await stripe.checkout.sessions.retrieve(previousReference).catch(() => null);
      if (
        previous?.livemode === true &&
        previous.status === 'open' &&
        previous.payment_status === 'unpaid' &&
        previous.customer === customer.id &&
        previous.metadata?.engagement_id === engagement_id &&
        previous.metadata?.payment_type === payment_type
      ) session = previous;
    }

    if (!session) session = await stripe.checkout.sessions.create({
      customer: customer.id,
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: `${isDown ? 'Down Payment' : 'Final Payment'} — ${engagement.service_type}`,
            description: `Payment from ${engagement.client_name}`,
          },
          unit_amount: Math.round(amount * 100),
        },
        quantity: 1,
      }],
      mode: 'payment',
      saved_payment_method_options: { allow_redisplay_filters: ['always'] },
      invoice_creation: { enabled: true, invoice_data: { metadata: invoiceMetadata } },
      payment_intent_data: { receipt_email: clientEmail },
      success_url: `${origin}/payment-success?engagement=${engagement_id}&type=${payment_type}&session_id={CHECKOUT_SESSION_ID}`, 
      cancel_url: `${origin}/payment-cancelled?engagement=${engagement_id}`,
      metadata: { ...invoiceMetadata, currency: 'usd' },
    });

    if (session.livemode !== true) return Response.json({ error: 'Stripe returned a test-mode checkout session. Live payment is blocked.' }, { status: 503 });
    await db.asServiceRole.entities.Engagement.update(engagement_id, {
      stripe_invoice_id: session.id,
      stripe_invoice_url: session.url,
      stripe_customer_id: customer.id,
      client_id: client?.id || engagement.client_id,
      down_payment_source: 'Stripe',
      down_payment_reference: session.id,
    });

    let emailed = false;
    try {
      await db.asServiceRole.integrations.Core.SendEmail({
        to: clientEmail,
        subject: `${isDown ? 'Deposit' : 'Final payment'} request — ${engagement.service_type}`,
        body: `Hi ${engagement.client_name} team,

Your ${isDown ? 'deposit' : 'final payment'} request is ready.

Amount due: $${amount.toLocaleString()}

Pay securely using your customer checkout link: ${session.url}

This checkout is addressed to ${clientEmail}. Work is not started or marked paid based on opening this link; Stripe must confirm settlement.`,
      });
      emailed = true;
    } catch (emailError) {
      console.error('Could not email customer checkout:', emailError);
    }

    return Response.json({
      url: session.url,
      session_id: session.id,
      customer_id: customer.id,
      customer_email: clientEmail,
      client_id: client?.id || engagement.client_id,
      emailed,
      payment_intent: session.payment_intent || null,
      payment_source: 'Stripe',
      customer_is_payer: true,
    });
  } catch (error: any) {
    console.error('Checkout session error:', error);
    return Response.json({ error: error.message || 'Could not create customer checkout' }, { status: 500 });
  }
}