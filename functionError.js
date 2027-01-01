// Backend functions are refused with 402 when the workspace runs out of
// integration credits. Surface that as a plain explanation instead of a
// raw "Request failed with status code 402".
// Supabase Edge Function errors (FunctionsHttpError) carry the HTTP status
// on error.context.status and the JSON body is read in supabaseDb.invoke,
// which rethrows with .status/.code/.serverMessage attached.
export function describeFunctionError(error, fallback = "The request could not be completed.") {
  const status = error?.response?.status ?? error?.status ?? error?.context?.status;
  const body = error?.response?.data || {};
  const code = error?.code || body?.error;
  if (status === 402) {
    return "This workspace is out of integration credits, so server checks and payment actions are paused. Upgrade the plan or wait for the monthly credit reset, then retry.";
  }
  if (code === "stripe_not_configured" || status === 503) {
    return "Stripe is not connected on the server yet: the Stripe secret key is missing from Supabase Edge Function secrets (STRIPE_SECRET_KEY). Add it in Supabase, then retry.";
  }
  if (status === 403) {
    return "This signed-in account is not the wallet owner, so the Stripe balance is hidden. Sign in with the business owner account and retry.";
  }
  if (status === 401) {
    return "You are not signed in (or your session expired). Sign in with the business owner account and retry.";
  }
  return error?.serverMessage || body?.message || body?.error || error?.message || fallback;
}

export function isCreditsBlocked(error) {
  return (error?.response?.status ?? error?.status ?? error?.context?.status) === 402;
}
