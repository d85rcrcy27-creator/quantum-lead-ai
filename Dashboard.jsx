const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { queryClientInstance } from "@/lib/query-client";
import StatCard from "@/components/agency/StatCard";
import OpportunityCard from "@/components/agency/OpportunityCard";
import EngagementCard from "@/components/agency/EngagementCard";
import EngagementRow from "@/components/agency/EngagementRow";
import PullToRefresh from "@/components/agency/PullToRefresh";
import DeliverableDrawer from "@/components/agency/DeliverableDrawer";
import { isValidatedRevenue } from "@/lib/paymentSource";
import { describeFunctionError } from "@/lib/functionError";
import StripeHealthPanel from "@/components/payments/StripeHealthPanel";
import { Bot, DollarSign, Users, Loader2, Search, ChevronRight, CheckCircle, Zap } from "lucide-react";

export default function Dashboard() {
  const { toast } = useToast();
  const [opportunities, setOpportunities] = useState([]);
  const [completedJobs, setCompletedJobs] = useState([]);
  const [engagements, setEngagements] = useState([]);
  const [revenue, setRevenue] = useState([]);
  const [totals, setTotals] = useState({ pending: 0, completed: 0, clients: 0 });
  const [loading, setLoading] = useState(true);
  const [scouting, setScouting] = useState(false);
  const [executing, setExecuting] = useState(null);
  const [deliverable, setDeliverable] = useState(null);
  const [autoRunning, setAutoRunning] = useState(false);
  const [pipelineResult, setPipelineResult] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      queryClientInstance.invalidateQueries();
      const [opps, completedPage, engs, rev, pendingTotal, completedTotal, clientTotal] = await Promise.all([
        db.entities.Opportunity.list("-created_date", 500),
        db.entities.Opportunity.filter(
          { $or: [{ status: "completed" }, { execution_status: "completed" }] },
          { sort: "-updated_date", limit: 50 }
        ),
        db.entities.Engagement.list("-created_date", 500),
        db.entities.RevenueLog.list("-created_date", 500),
        db.entities.Opportunity.count({ status: "pending" }),
        db.entities.Opportunity.count({ $or: [{ status: "completed" }, { execution_status: "completed" }] }),
        db.entities.Engagement.count(),
      ]);
      setOpportunities(opps);
      setCompletedJobs(completedPage.items || []);
      setEngagements(engs);
      setRevenue(rev);
      setTotals({ pending: pendingTotal, completed: completedTotal, clients: clientTotal });
    } catch (e) {
      toast({ title: "Error loading data", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pendingOpps = opportunities.filter(
    (o) => o.status === "pending" || o.execution_status === "awaiting_payment"
  );
  const totalRevenue = revenue
    .filter(isValidatedRevenue)
    .reduce((sum, r) => sum + (r.amount || 0), 0);

  // Match each job to its own engagement; business-name-only matching can
  // attach one client's checkout to a different job for that same business.
  const getEngagementForOpportunity = (opp) => {
    if (!opp) return undefined;
    const linked = opp.engagement_id ? engagements.find((e) => e.id === opp.engagement_id) : null;
    const isExact = (e) =>
      e.client_name === opp.business_name &&
      e.service_type === opp.recommended_service &&
      Number(e.total_value) === Number(opp.estimated_value || 500);
    if (linked && (!linked.opportunity_id || linked.opportunity_id === opp.id) &&
        (linked.opportunity_id === opp.id || isExact(linked))) return linked;
    const direct = engagements.find((e) => e.opportunity_id === opp.id);
    if (direct) return direct;
    const exact = engagements.filter((e) => !e.opportunity_id && isExact(e));
    return exact.length === 1 ? exact[0] : undefined;
  };
  const activeEngagements = engagements.filter(
    (e) => e.status === "in_progress" || e.status === "down_payment_received"
  ).length;

  const handleScout = async () => {
    setScouting(true);
    try {
      const res = await db.functions.invoke("scoutOpportunities", {});
      toast({
        title: "Scout complete",
        description: `${res.data.found} new opportunities queued for approval.`,
      });
      await loadData();
    } catch (e) {
      toast({ title: "Scout failed", description: describeFunctionError(e, "Scouting could not run."), variant: "destructive" });
    } finally {
      setScouting(false);
    }
  };

  // Send a proposal for customer acceptance. Payment is requested only after the customer accepts.
  const handleApprove = async (opp) => {
    const existingEngagement = getEngagementForOpportunity(opp);
    if (existingEngagement?.proposal_accepted === true) {
      await handleSharePayment(existingEngagement);
      return;
    }
    const customerEmail = window.prompt(
      `Enter the CUSTOMER email for ${opp.business_name}. The proposal acceptance link will be sent to this address; do not enter your own email.`
    );
    if (!customerEmail) return;
    try {
      setExecuting(opp.id);
      const res = await db.functions.invoke("negotiateProposal", {
        opportunity_ids: [opp.id],
        customer_email: customerEmail.trim().toLowerCase(),
      });
      const result = res.data?.results?.[0];
      if (result?.status === "awaiting_customer_acceptance" && result?.proposal_sent) {
        toast({
          title: "Proposal sent to customer",
          description: "The customer must accept the scope and pricing before Stripe checkout is created. No work starts before the deposit clears.",
        });
      } else {
        toast({
          title: "Proposal not sent",
          description: result?.message || result?.error || res.data?.error || "A valid customer email is required.",
          variant: "destructive",
        });
      }
      await loadData();
    } catch (e) {
      toast({ title: "Approve failed", description: describeFunctionError(e, "The proposal could not be sent."), variant: "destructive" });
    } finally {
      setExecuting(null);
    }
  };

  // Used when a deposit came in outside Stripe (crypto logged manually)
  const handleRunPaidJob = async (opp) => {
    try {
      setExecuting(opp.id);
      toast({ title: "Bot dispatched", description: `Deposit cleared — executing ${opp.business_name}'s task.` });
      const res = await db.functions.invoke("runApprovedJob", { opportunity_id: opp.id });
      if (res.data?.status === "completed" && res.data?.deliverable_released) {
        toast({ title: "Task completed and released", description: `Stripe confirmed full payment and the deliverable was sent to ${opp.business_name}.` });
      } else if (res.data?.status === "awaiting_final_payment") {
        toast({ title: "Work prepared; final payment required", description: "Quality review passed. The deliverable remains held until the remaining balance clears." });
      } else if (res.data?.status === "already_completed") {
        toast({ title: "Already completed", description: "The full-payment release was already completed." });
      } else {
        toast({
          title: "Task execution issue",
          description: res.data?.error || "Bot could not complete the task.",
          variant: "destructive",
        });
      }
      await loadData();
    } catch (e) {
      toast({ title: "Run failed", description: describeFunctionError(e, "The bot job could not run."), variant: "destructive" });
    } finally {
      setExecuting(null);
    }
  };

  const handleCopyDepositLink = async (engagement) => {
    if (!engagement?.stripe_invoice_url || !engagement?.stripe_customer_id) {
      toast({
        title: "Customer checkout needs to be reissued",
        description: "Create a new Stripe link using the customer's email. Old links without a saved Stripe customer are not reused.",
        variant: "destructive",
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(engagement.stripe_invoice_url);
      toast({ title: "Customer payment link copied", description: "This link is addressed to the saved customer in Stripe." });
    } catch {
      toast({ title: "Customer payment link", description: engagement.stripe_invoice_url });
    }
  };

  const handleAutoPipeline = async () => {
    setAutoRunning(true);
    setPipelineResult(null);
    try {
      const res = await db.functions.invoke("runAutoPipeline", {
        step: "all",
        count: 5,
        max_per_step: 5,
      });
      const r = res.data?.results;
      if (r) {
        const scout = r.steps_run.find((s) => s.step === "scout");
        const negotiate = r.steps_run.find((s) => s.step === "negotiate");
        const execute = r.steps_run.find((s) => s.step === "execute");
        const quality = r.steps_run.find((s) => s.step === "quality_check");
        const followUp = r.steps_run.find((s) => s.step === "follow_up");
        setPipelineResult({ scout, negotiate, execute, quality, followUp });
        toast({
          title: "Pipeline complete",
          description: `Scouted ${scout?.found || 0} · Proposals sent ${negotiate?.proposals_sent || 0} · Awaiting customer email ${negotiate?.awaiting_customer_email || 0} · Prepared for final payment ${execute?.prepared_for_final_payment || 0} · Fully paid and released ${execute?.completed_after_full_payment || 0} · QC ${quality?.passed || 0}/${quality?.checked || 0} · Final requests ${followUp?.followed_up || 0}`,
        });
      }
      await loadData();
    } catch (e) {
      toast({ title: "Pipeline failed", description: describeFunctionError(e, "The pipeline could not run."), variant: "destructive" });
    } finally {
      setAutoRunning(false);
    }
  };

  const handleReject = async (opp) => {
    try {
      await db.functions.invoke("rejectOpportunity", { opportunity_id: opp.id });
      toast({ title: "Opportunity rejected" });
      await loadData();
    } catch (e) {
      toast({ title: "Reject failed", description: describeFunctionError(e, "The opportunity could not be rejected."), variant: "destructive" });
    }
  };

  const handleSharePayment = async (engagement) => {
    if (engagement.proposal_accepted !== true && engagement.down_payment_verified !== true) {
      const customerEmail = window.prompt(`Enter the CUSTOMER email for ${engagement.client_name}. This sends the proposal acceptance link, not a payment request.`);
      if (!customerEmail) return;
      const result = await db.functions.invoke("negotiateProposal", {
        opportunity_ids: [engagement.opportunity_id],
        customer_email: customerEmail.trim().toLowerCase(),
      });
      const proposal = result.data?.results?.[0];
      if (proposal?.status === "awaiting_customer_acceptance") {
        toast({ title: "Proposal sent", description: "The customer must accept the proposal before checkout is created." });
      } else {
        toast({ title: "Proposal not sent", description: proposal?.message || proposal?.error || "Customer acceptance could not be requested.", variant: "destructive" });
      }
      return;
    }
    const isDown = engagement.down_payment_verified !== true;
    const existingUrl = isDown ? engagement.stripe_invoice_url : engagement.final_payment_checkout_url;
    if (existingUrl) {
      try {
        await navigator.clipboard.writeText(existingUrl);
        toast({ title: "Customer payment link copied", description: isDown ? "Share the deposit checkout with the customer." : "Share the remaining-balance checkout with the customer." });
      } catch {
        toast({ title: "Customer payment link", description: existingUrl });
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
        if (!res.data.emailed) {
          await navigator.clipboard.writeText(res.data.url).catch(() => {});
          toast({ title: "Deposit link ready", description: "Send this customer checkout link to the customer. Do not pay it from the agency account." });
        } else {
          toast({ title: "Deposit request emailed", description: "Stripe sent the deposit checkout to the saved customer email." });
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

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <PullToRefresh onRefresh={loadData}>
      <div className="max-w-7xl mx-auto px-3 py-6 sm:px-4 sm:py-8 space-y-6 sm:space-y-8 safe-top">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-heading font-bold tracking-tight">Agency Command Center</h1>
            <p className="text-muted-foreground text-sm mt-1">
              Bot-scouted opportunities, client engagements, and revenue — all in one view.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={handleScout} disabled={scouting || autoRunning} size="lg" className="min-h-11">
              {scouting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Bot className="h-4 w-4 mr-2" />}
              {scouting ? "Scouting..." : "Deploy Scout Bots"}
            </Button>
            <Button onClick={handleAutoPipeline} disabled={autoRunning || scouting} variant="default" size="lg" className="min-h-11 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white">
              {autoRunning ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Zap className="h-4 w-4 mr-2" />}
              {autoRunning ? "Running Pipeline..." : "Run Full Pipeline"}
            </Button>
          </div>
        </div>

        {/* Pipeline Result Banner */}
        {pipelineResult && (
          <div className="rounded-lg border bg-gradient-to-r from-violet-50 to-indigo-50 dark:from-violet-950/30 dark:to-indigo-950/30 p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle className="h-4 w-4 text-emerald-600" />
              <span className="font-semibold text-sm">Pipeline Complete</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <div>
                <span className="text-muted-foreground">Scouted:</span>{" "}
                <span className="font-semibold">{pipelineResult.scout?.found || 0}</span>
                <span className="text-xs text-muted-foreground ml-1">({pipelineResult.scout?.source === "ai" ? "AI" : "Database"})</span>
              </div>
              <div>
                <span className="text-muted-foreground">Negotiated:</span>{" "}
                <span className="font-semibold">{pipelineResult.negotiate?.negotiated || 0}</span>
                {pipelineResult.negotiate?.remaining > 0 && (
                  <span className="text-xs text-muted-foreground ml-1">({pipelineResult.negotiate.remaining} remaining)</span>
                )}
              </div>
              <div>
                <span className="text-muted-foreground">Executed:</span>{" "}
                <span className="font-semibold">{pipelineResult.execute?.executed || 0}</span>
                {pipelineResult.execute?.failed > 0 && (
                  <span className="text-xs text-destructive ml-1">({pipelineResult.execute.failed} failed)</span>
                )}
              </div>
              <div>
                <span className="text-muted-foreground">Quality Check:</span>{" "}
                <span className="font-semibold">{pipelineResult.quality?.passed || 0}/{pipelineResult.quality?.checked || 0}</span>
                {pipelineResult.quality?.failed > 0 && (
                  <span className="text-xs text-destructive ml-1">({pipelineResult.quality.failed} failed)</span>
                )}
              </div>
              <div>
                <span className="text-muted-foreground">Follow-ups:</span>{" "}
                <span className="font-semibold">{pipelineResult.followUp?.followed_up || 0}</span>
              </div>
            </div>
          </div>
        )}

        {/* Live Stripe health and receiving-account verification */}
        <StripeHealthPanel />

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Pending Approvals" value={totals.pending} icon={<Search className="h-4 w-4" />} sublabel="Awaiting your review" />
          <StatCard label="Jobs Completed" value={totals.completed} icon={<CheckCircle className="h-4 w-4" />} sublabel="Bot-executed tasks" />
          <StatCard label="Total Clients" value={totals.clients} icon={<Users className="h-4 w-4" />} sublabel="All time" />
          <StatCard label="Revenue Collected" value={`$${totalRevenue.toLocaleString()}`} icon={<DollarSign className="h-4 w-4" />} sublabel="From completed work" />
        </div>

        {/* Approval Queue */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <h2 className="text-xl font-heading font-semibold">Approval Queue</h2>
            <Badge variant="secondary">{pendingOpps.length} pending</Badge>
          </div>
          {pendingOpps.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground">
              <Bot className="h-8 w-8 mx-auto mb-2 opacity-40" />
              <p>No pending opportunities. Deploy scout bots to find new prospects.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingOpps.map((opp) => (
                <OpportunityCard
                  key={opp.id}
                  opportunity={opp}
                  engagement={getEngagementForOpportunity(opp)}
                  onApprove={handleApprove}
                  onReject={handleReject}
                  onRunJob={handleRunPaidJob}
                  onCopyLink={handleCopyDepositLink}
                />
              ))}
              {opportunities
                .filter((o) => o.status === "executing" || o.execution_status === "executing")
                .map((opp) => (
                  <OpportunityCard key={opp.id} opportunity={opp} onApprove={handleApprove} onReject={handleReject} />
                ))}
            </div>
          )}
        </section>

        {/* Completed Bot Jobs */}
        {completedJobs.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <h2 className="text-xl font-heading font-semibold">Completed Bot Jobs</h2>
              <Badge variant="secondary">{completedJobs.length} delivered</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {completedJobs.map((opp) => (
                <OpportunityCard
                  key={opp.id}
                  opportunity={opp}
                  onApprove={handleApprove}
                  onReject={handleReject}
                  onViewDeliverables={(o) => setDeliverable(o)}
                  invoiceUrl={getEngagementForOpportunity(opp)?.stripe_invoice_url}
                />
              ))}
            </div>
          </section>
        )}

        {/* Engagements */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-heading font-semibold">Engagements & Payments</h2>
            {engagements.length > 3 && (
              <Link to="/engagements" className="text-sm text-primary flex items-center gap-1 min-h-11 px-2">
                View all <ChevronRight className="h-4 w-4" />
              </Link>
            )}
          </div>
          {engagements.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground">
              <p>No engagements yet. Approve opportunities to create client engagements.</p>
            </Card>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="md:hidden space-y-3">
                {engagements.slice(0, 5).map((eng) => (
                  <Link to="/engagements" key={eng.id}>
                    <EngagementCard engagement={eng} onSharePayment={handleSharePayment} />
                  </Link>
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
                        <th className="text-right py-3 px-4 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {engagements.map((eng) => (
                        <EngagementRow key={eng.id} engagement={eng} onSharePayment={handleSharePayment} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </section>
      </div>

      {/* Deliverables Drawer */}
      <DeliverableDrawer
        deliverable={deliverable}
        open={!!deliverable}
        onOpenChange={(open) => { if (!open) setDeliverable(null); }}
        invoiceUrl={deliverable ? getEngagementForOpportunity(deliverable)?.stripe_invoice_url : undefined}
      />
    </PullToRefresh>
  );
}