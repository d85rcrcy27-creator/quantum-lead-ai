// Backend functions are refused with 402 when the workspace runs out of
// integration credits. Surface that as a plain explanation instead of a
// raw "Request failed with status code 402".
export function describeFunctionError(error, fallback = "The request could not be completed.") {
  const status = error?.response?.status ?? error?.status;
  const body = error?.response?.data || {};
  if (status === 402) {
    return "This workspace is out of integration credits, so server checks and payment actions are paused. Upgrade the plan or wait for the monthly credit reset, then retry.";
  }
  if (status === 403) {
    return "Only an administrator can run this action.";
  }
  if (status === 401) {
    return "Your session expired. Sign in again and retry.";
  }
  return body?.error || body?.message || error?.message || fallback;
}

export function isCreditsBlocked(error) {
  return (error?.response?.status ?? error?.status) === 402;
}