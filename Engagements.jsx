const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import React, { useState, useEffect, useCallback } from "react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import EngagementRow from "@/components/agency/EngagementRow";
import EngagementCard from "@/components/agency/EngagementCard";
import EngagementPaymentEditor from "@/components/payments/EngagementPaymentEditor";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Loader2, Copy, Check, RefreshCw } from "lucide-react";
import { describeFunctionError } from "@/lib/functionError";

export default function Engagements() {
  const { toast } = useToast();
  const [engagements, setEngagements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [reconciling, setReconciling] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const engs = await db.entities.Engagement.list("-created_date", 500);
      setEngagements(engs);
    } catch (e) {
      toast({ title: "Error loading engagements", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReconcilePayments = async () => {
    setReconciling(true);
    try {
      const result = await db.functions.invoke("reconcileLegacyPayments", {});
      const data = result.data || {};
      toast({
        title: "Stripe reconciliation finished",
        description: `${data.jobs_with_verified_customer_deposit || 0} jobs have a verified customer deposit; ${data.held_for_customer_payment || 0} remain on payment hold. ${data.legacy_stripe_sessions_held_for_payer_mismatch || 0} paid sessions need customer-email review.`,
      });
      await loadData();
    } catch (e) {
      toast({ title: "Reconciliation failed", description: describeFunctionError(e, "Reconciliation could not run."), variant: "destructive" });
    } finally {
      setReconciling(false);
    }
  };

  const handleSharePayment = async (engagement) => {
    if (engagement.proposal_accepted !== true && engagement.down_payment_verified !== true) {
      const customerEmail = window.prompt(`Enter the CUSTOMER email for ${engagement.client_name}. This sends the proposal acceptance link, not a payment request.`);
      if (!customerEmail) return;
      try {
        const result = await db.functions.invoke('negotiateProposal', {
          opportunity_ids: [engagement.opportunity_id],
          customer_email: customerEmail.trim().toLowerCase(),
        });
        const proposal = result.data?.results?.[0];
        if (proposal?.status === 'awaiting_customer_acceptance') {
          toast({ title: 'Proposal sent', description: 'The customer must accept the proposal before checkout is created.' });
        } else {
          toast({ title: 'Proposal not sent', description: proposal?.message || proposal?.error || 'Customer acceptance could not be requested.', variant: 'destructive' });
        }
      } catch (e) {
        toast({ title: 'Proposal failed', description: describeFunctionError(e, 'The proposal could not be sent.'), variant: 'destructive' });
      }
      return;
    }
    const isDown = engagement.down_payment_verified !== true;
    const existingUrl = isDown ? engagement.stripe_invoice_url : engagement.final_payment_checkout_url;
    if (existingUrl) {
      try {
        await navigator.clipboard.writeText(existingUrl);
        toast({
          title: "Customer payment link copied",
          description: isDown ? "Share the deposit checkout with the customer." : "Share the remaining-balance checkout with the customer.",
        });
      } catch {
        toast({ title: "Customer payment link ready", description: existingUrl });
      }
      return;
    }

    try {
      if (isDown) {
        const customerEmail = window.prompt(
          `Enter the CUSTOMER email for ${engagement.client_name}. This Stripe checkout is for the customer to pay.`
        );
        if (!customerEmail) return;
        const res = await db.functions.invoke("createCheckoutSession", {
          engagement_id: engagement.id,
          payment_type: "down_payment",
          customer_email: customerEmail.trim().toLowerCase(),
        });
        if (!res.data?.url) throw new Error(res.data?.error || "No deposit checkout URL returned");
        setEngagements((prev) => prev.map((e) => e.id === engagement.id
          ? { ...e, stripe_invoice_url: res.data.url, stripe_invoice_id: res.data.session_id, stripe_customer_id: res.data.customer_id, client_id: res.data.client_id || e.client_id }
          : e));
        if (res.data.emailed) {
          toast({ title: "Deposit request emailed", description: "Stripe sent the deposit checkout to the saved customer email." });
        } else {
          await navigator.clipboard.writeText(res.data.url).catch(() => {});
          toast({ title: "Deposit link ready", description: "Send this customer checkout link to the customer. Do not pay it from the agency account." });
        }
      } else {
        const res = await db.functions.invoke("sendFollowUp", { engagement_id: engagement.id });
        if (!res.data?.payment_url) throw new Error(res.data?.error || "The final payment link is not ready yet. The job must pass quality review first.");
        setEngagements((prev) => prev.map((e) => e.id === engagement.id
          ? { ...e, final_payment_checkout_url: res.data.payment_url, final_payment_checkout_session_id: res.data.session_id || e.final_payment_checkout_session_id }
          : e));
        if (res.data.email_sent) {
          toast({ title: "Final payment request emailed", description: "The deliverable remains held until Stripe confirms full payment." });
        } else {
          await navigator.clipboard.writeText(res.data.payment_url).catch(() => {});
          toast({ title: "Final payment link ready", description: "The deliverable remains held until Stripe confirms full payment." });
        }
      }
    } catch (e) {
      toast({ title: "Payment request failed", description: describeFunctionError(e, "The payment request could not be created."), variant: "destructive" });
    }
  };


  const handleStrikeInvoice = async (engagement) => {
    const leg = engagement.down_payment_verified !== true ? "down_payment" : "final_payment";
    try {
      const res = await db.functions.invoke("createStrikeInvoice", {
        engagement_id: engagement.id,
        payment_type: leg,
      });
      if (!res.data?.ln_invoice) throw new Error(res.data?.error || "No Lightning invoice returned");
      await navigator.clipboard.writeText(res.data.ln_invoice).catch(() => {});
      toast({
        title: "Strike Lightning invoice copied",
        description: `Send this BOLT11 invoice to the customer to pay the ${leg === "down_payment" ? "deposit" : "final payment"} ($${res.data.amount}). Funds land in your Strike account; the engagement settles when Strike confirms PAID.`,
      });
      await loadData();
    } catch (e) {
      toast({ title: "Strike invoice failed", description: describeFunctionError(e, "The Strike invoice could not be created."), variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 py-6 sm:px-4 sm:py-8 space-y-6 safe-top">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-3xl font-heading font-bold tracking-tight">Engagements</h1>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{engagements.length} total</Badge>
          <Button variant="outline" size="sm" onClick={handleReconcilePayments} disabled={reconciling}>
            {reconciling ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
            {reconciling ? "Reconciling…" : "Reconcile Stripe"}
          </Button>
        </div>
      </div>

      {engagements.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <p>No engagements yet. Run the pipeline from the Dashboard to create client engagements.</p>
        </Card>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {engagements.map((eng) => (
              <EngagementCard
                key={eng.id}
                engagement={eng}
                onTap={() => setSelected(eng)}
                onSharePayment={handleSharePayment}
              />
            ))}
          </div>

          {/* Desktop table */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="text-left py-3 px-4 font-medium">Client</th>
                    <th className="text-left py-3 px-4 font-medium">Service</th>
                    <th className="text-left py-3 px-4 font-medium">Value</th>
                    <th className="text-left py-3 px-4 font-medium">Status</th>
                    <th className="text-left py-3 px-4 font-medium">Down / Final</th>
                    <th className="text-right py-3 px-4 font-medium">Payment Link</th>
                  </tr>
                </thead>
                <tbody>
                  {engagements.map((eng) => (
                    <EngagementRow
                      key={eng.id}
                      engagement={eng}
                      onSharePayment={handleSharePayment}
                      onTap={setSelected}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Mobile detail drawer */}
      <Drawer open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DrawerContent>
          {selected && (
            <>
              <DrawerHeader>
                <DrawerTitle>{selected.client_name}</DrawerTitle>
                <DrawerDescription>{selected.service_type}</DrawerDescription>
              </DrawerHeader>
              <div className="px-4 space-y-3 pb-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground text-sm">Total Value</span>
                  <span className="font-semibold">${selected.total_value?.toLocaleString() ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground text-sm">Down Payment</span>
                  <span className="text-sm">${selected.down_payment?.toLocaleString() ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground text-sm">Final Payment</span>
                  <span className="text-sm">${selected.final_payment?.toLocaleString() ?? 0}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-sm">Status</span>
                  <Badge variant="secondary">{selected.status?.replace(/_/g, " ")}</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground text-sm">Down Payment</span>
                  {selected.down_payment_verified === true ? (
                    <span className="text-emerald-600 font-medium text-sm flex items-center gap-1">
                      <Check className="h-3 w-3" /> Paid
                    </span>
                  ) : (
                    <span className="text-muted-foreground text-sm">Unpaid</span>
                  )}
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground text-sm">Final Payment</span>
                  {selected.final_payment_verified === true ? (
                    <span className="text-emerald-600 font-medium text-sm flex items-center gap-1">
                      <Check className="h-3 w-3" /> Paid
                    </span>
                  ) : (
                    <span className="text-muted-foreground text-sm">Unpaid</span>
                  )}
                </div>
              </div>
              <div className="px-4 pb-2 max-h-[50vh] overflow-y-auto">
                <EngagementPaymentEditor record={selected} />
              </div>
              <DrawerFooter>
                {(selected.down_payment_verified !== true || selected.final_payment_verified !== true) && (
                  <Button className="min-h-11" onClick={() => handleSharePayment(selected)}>
                    <Copy className="h-4 w-4 mr-2" />
                    {selected.stripe_invoice_url && selected.stripe_customer_id ? "Copy Customer Link" : "Create Customer Payment Request"}
                  </Button>
                )}
                {(selected.down_payment_verified !== true || selected.final_payment_verified !== true) && (
                  <Button className="min-h-11" variant="outline" onClick={() => handleStrikeInvoice(selected)}>
                    <Copy className="h-4 w-4 mr-2" />
                    Create Strike Lightning Invoice
                  </Button>
                )}
                {selected.stripe_invoice_url && selected.stripe_customer_id && (
                  <p className="text-xs text-muted-foreground text-center">
                    This is the customer's Stripe checkout. The customer—not the agency—must complete payment using the link sent to their email.
                  </p>
                )}
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}