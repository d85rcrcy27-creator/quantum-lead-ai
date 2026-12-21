export async function findOrCreateStripeCustomer(
  stripe: any,
  options: {
    existingCustomerId?: string | null;
    email: string;
    name?: string;
    metadata: Record<string, string>;
  },
) {
  const email = String(options.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A verified customer email is required before creating a Stripe customer.');
  }

  if (options.existingCustomerId) {
    const existing = await stripe.customers.retrieve(options.existingCustomerId).catch(() => null);
    if (existing && !existing.deleted) {
      const savedEmail = String(existing.email || '').trim().toLowerCase();
      if (savedEmail === email) return existing;
      if (!savedEmail &&
        existing.metadata?.base44_app_id === options.metadata.base44_app_id &&
        existing.metadata?.engagement_id === options.metadata.engagement_id) {
        return await stripe.customers.update(existing.id, { email });
      }
    }
  }

  const listed = await stripe.customers.list({ email, limit: 100 });
  const matches = (listed.data || []).filter((customer: any) =>
    !customer.deleted && String(customer.email || '').trim().toLowerCase() === email
  );
  const sameEngagement = matches.filter((customer: any) =>
    customer.metadata?.base44_app_id === options.metadata.base44_app_id &&
    customer.metadata?.engagement_id === options.metadata.engagement_id
  );
  if (sameEngagement.length === 1) return sameEngagement[0];
  if (sameEngagement.length > 1) {
    throw new Error('Multiple Stripe customer records match this engagement. Resolve the duplicate records before issuing checkout.');
  }

  const sameApp = matches.filter((customer: any) =>
    customer.metadata?.base44_app_id === options.metadata.base44_app_id
  );
  if (sameApp.length === 1) return sameApp[0];
  if (sameApp.length > 1) {
    throw new Error('Multiple Stripe customer records match this app and email. Resolve the duplicate records before issuing checkout.');
  }
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new Error('Multiple Stripe customers share this email. Checkout is paused to prevent charging the wrong customer.');
  }

  return await stripe.customers.create({
    email,
    name: options.name || undefined,
    metadata: options.metadata,
  });
}
