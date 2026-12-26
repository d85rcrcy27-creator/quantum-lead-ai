const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import React, { useEffect, useState } from "react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { describeFunctionError } from "@/lib/functionError";

export default function StripeHealthPanel() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const runCheck = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await db.functions.invoke("stripeDiagnostics", {});
      if (response?.data?.error) throw new Error(response.data.error);
      setResult(response.data);
    } catch (e) {
      setError(describeFunctionError(e, "Stripe diagnostic check failed."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runCheck();
  }, []);

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-muted-foreground" />
          <div>
            <h3 className="font-heading font-semibold">Stripe Account & Webhook Verification</h3>
            <p className="text-xs text-muted-foreground">Read-only check against the live Stripe account configured in this app.</p>
          </div>
        </div>
        <Button onClick={runCheck} disabled={loading} variant="outline" className="min-h-10 shrink-0">
          {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          {loading ? "Checking…" : "Run check"}
        </Button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {result && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Stripe business</p>
              <p className="font-semibold text-sm mt-1">{result.account?.business_name || "Name not supplied by Stripe"}</p>
              <p className="font-mono text-[10px] text-muted-foreground mt-1 break-all">{result.account?.id}</p>
              <Badge variant="secondary" className="mt-2">{!result.account?.expected_account_id ? "Target account not pinned" : result.account?.account_matches_configured ? "Matches configured receiving account" : "Receiving account mismatch"}</Badge>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Available / pending</p>
              <p className="font-semibold text-sm mt-1">{"$" + Number(result.balance?.available || 0).toLocaleString() + " / $" + Number(result.balance?.pending || 0).toLocaleString()}</p>
              <p className="text-[10px] text-muted-foreground mt-1">USD balance</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Account capability</p>
              <div className="flex flex-wrap gap-1 mt-2">
                <Badge variant="secondary">{result.account?.charges_enabled ? "Charges enabled" : "Charges disabled"}</Badge>
                <Badge variant="secondary">{result.account?.payouts_enabled ? "Payouts enabled" : "Payouts disabled"}</Badge>
              </div>
            </div>
          </div>

          <div className="rounded-lg border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-sm">Webhook endpoints</p>
              <Badge variant="secondary">{result.webhooks?.length || 0} found</Badge>
            </div>
            {(result.webhooks || []).length === 0 ? (
              <p className="text-xs text-amber-700">No Stripe webhook endpoints are registered on this live account.</p>
            ) : result.webhooks.map((endpoint) => (
              <div key={endpoint.id} className="border-t pt-2 text-xs space-y-1">
                <p className="font-mono break-all">{endpoint.url}</p>
                <div className="flex flex-wrap gap-1">
                  <Badge variant="secondary">{endpoint.livemode ? "Live" : "Test"}</Badge>
                  <Badge variant="secondary">{endpoint.status || "status unknown"}</Badge>
                  <Badge variant="outline">{endpoint.enabled_events?.length || 0} event types</Badge>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-md bg-muted/50 p-2"><p className="text-muted-foreground">Paid live sessions</p><p className="font-semibold text-base">{result.recent_checkout_sessions?.paid_live || 0}</p></div>
            <div className="rounded-md bg-muted/50 p-2"><p className="text-muted-foreground">This app's paid sessions</p><p className="font-semibold text-base">{result.recent_checkout_sessions?.paid_for_this_app || 0}</p></div>
            <div className="rounded-md bg-muted/50 p-2"><p className="text-muted-foreground">Incoming USD txns</p><p className="font-semibold text-base">{result.recent_balance_transactions?.incoming_usd_count || 0}</p></div>
            <div className="rounded-md bg-muted/50 p-2"><p className="text-muted-foreground">Paid payouts</p><p className="font-semibold text-base">{result.payouts?.paid || 0}</p></div>
          </div>
          <p className="text-[10px] text-muted-foreground">Inspected at {new Date(result.checked_at).toLocaleString()}. Only aggregate payment counts are displayed; customer details and secrets are not exposed.</p>
        </div>
      )}
    </Card>
  );
}