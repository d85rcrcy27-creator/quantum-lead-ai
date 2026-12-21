const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ShieldCheck, AlertTriangle, FileText } from "lucide-react";

export default function ProposalAccept() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!token) {
        setError("This proposal link is incomplete.");
        setLoading(false);
        return;
      }
      try {
        const response = await db.functions.invoke("proposalAccept", { action: "preview", token });
        if (response?.data?.error) throw new Error(response.data.error);
        if (active) setQuote(response.data.quote);
      } catch (e) {
        if (active) setError(e?.message || "Unable to load this proposal.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [token]);

  const acceptProposal = async () => {
    setAccepting(true);
    setError("");
    try {
      const response = await db.functions.invoke("proposalAccept", { action: "accept", token, accepted: true });
      const data = response?.data || {};
      if (data.error) throw new Error(data.error);
      if (data.checkout_url) {
        window.location.assign(data.checkout_url);
        return;
      }
      if (data.already_paid || data.status === "payment_received" || data.status === "deposit_paid") {
        setDone("This proposal has already been accepted and the deposit is recorded. No additional payment is needed.");
      } else {
        throw new Error("The proposal was accepted, but a secure checkout link was not returned.");
      }
    } catch (e) {
      setError(e?.message || "Proposal acceptance failed.");
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-7 w-7 animate-spin" /></div>;
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10 flex items-center justify-center">
      <Card className="w-full max-w-xl p-5 sm:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3"><FileText className="h-6 w-6 text-primary" /></div>
          <div>
            <h1 className="text-2xl font-heading font-bold">Review your project proposal</h1>
            <p className="text-sm text-muted-foreground">QuantumLead AI</p>
          </div>
        </div>

        {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {done && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{done}</div>}

        {quote && (
          <>
            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{quote.business_name}</p>
                <Badge variant="secondary">{quote.accepted ? "Already accepted" : "Awaiting acceptance"}</Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Proposed service</p>
                <p className="font-medium">{quote.service}</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Project total</p><p className="font-semibold">{"$" + Number(quote.total).toLocaleString()}</p></div>
                <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Deposit</p><p className="font-semibold">{"$" + Number(quote.deposit).toLocaleString()}</p></div>
                <div className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Remaining</p><p className="font-semibold">{"$" + Number(quote.remaining_balance).toLocaleString()}</p></div>
              </div>
              <div className="text-xs text-muted-foreground space-y-1">
                <p>• Work begins only after the deposit clears.</p>
                <p>• The remaining balance is requested after quality review.</p>
                <p>• The deliverable is released only after full payment clears.</p>
              </div>
            </div>

            {!done && (
              <div className="space-y-4">
                <label className="flex items-start gap-3 text-sm leading-5">
                  <input type="checkbox" className="mt-1 h-4 w-4 rounded border-input" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
                  <span>I am authorized to accept this proposal for the business, and I agree to the service scope and prices shown above.</span>
                </label>
                <Button className="w-full min-h-12" onClick={acceptProposal} disabled={!accepted || accepting || quote.accepted}>
                  {accepting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                  {accepting ? "Preparing secure checkout…" : quote.accepted ? "Proposal already accepted" : "Accept proposal and continue to secure payment"}
                </Button>
              </div>
            )}
          </>
        )}

        <div className="flex items-start gap-2 border-t pt-4 text-xs text-muted-foreground">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>Payments are processed by Stripe. Do not send card details by email or text. The project is not marked complete until the full amount is confirmed by Stripe.</p>
        </div>
      </Card>
    </main>
  );
}
