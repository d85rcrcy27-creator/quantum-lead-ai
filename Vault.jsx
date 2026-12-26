const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import React, { useState, useEffect, useCallback } from "react";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import {
  DollarSign,
  CheckCircle,
  AlertTriangle,
  Shield,
  Loader2,
  Bot,
  Lock,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import RevenueTable from "@/components/payments/RevenueTable";
import RevenueDetailDrawer from "@/components/payments/RevenueDetailDrawer";
import ClientPaymentsPanel from "@/components/payments/ClientPaymentsPanel";
import FundsLedger from "@/components/payments/FundsLedger";
import StripeHealthPanel from "@/components/payments/StripeHealthPanel";
import { describeFunctionError } from "@/lib/functionError";
import { ACTIVE_PAYMENT_SOURCES, isActiveSource, isValidatedRevenue } from "@/lib/paymentSource";

export default function Vault() {
  const { toast } = useToast();
  const [revenue, setRevenue] = useState([]);
  const [engagements, setEngagements] = useState([]);
  const [completedJobs, setCompletedJobs] = useState([]);
  const [taskCounts, setTaskCounts] = useState({ total: 0, completed: 0, pending: 0, failed: 0 });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [selectedRevenue, setSelectedRevenue] = useState(null);
  const [wallet, setWallet] = useState({ balance: null, movements: [] });
  const [walletError, setWalletError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rev, engs, completedPage, totalTasks, completedTotal, pendingTotal, failedTotal] = await Promise.all([
        db.entities.RevenueLog.list("-created_date", 500),
        db.entities.Engagement.list("-created_date", 500),
        db.entities.Opportunity.filter(
          { $or: [{ status: "completed" }, { execution_status: "completed" }] },
          { sort: "-updated_date", limit: 50 }
        ),
        db.entities.Opportunity.count(),
        db.entities.Opportunity.count({ $or: [{ status: "completed" }, { execution_status: "completed" }] }),
        db.entities.Opportunity.count({ status: "pending" }),
        db.entities.Opportunity.count({ execution_status: "failed" }),
      ]);
      setRevenue(rev);
      setEngagements(engs);
      setCompletedJobs(completedPage.items || []);
      setTaskCounts({ total: totalTasks, completed: completedTotal, pending: pendingTotal, failed: failedTotal });
    } catch (e) {
      toast({ title: "Error loading vault data", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Pull the live Stripe balance and every movement in and out of it
  const syncWallet = useCallback(async () => {
    try {
      const response = await db.functions.invoke("syncStripeWallet", {});
      setWallet({
        balance: response.data?.balance || null,
        movements: response.data?.movements || [],
      });
      setWalletError(null);
    } catch (e) {
      setWalletError(describeFunctionError(e, "The Stripe wallet could not be read."));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    syncWallet();
  }, [syncWallet]);

  // Real-time subscriptions for live updates
  useEffect(() => {
    const unsubRevenue = db.entities.RevenueLog.subscribe((event) => {
      loadData();
    });
    const unsubEng = db.entities.Engagement.subscribe((event) => {
      loadData();
    });
    const unsubOpp = db.entities.Opportunity.subscribe((event) => {
      loadData();
    });
    return () => {
      unsubRevenue();
      unsubEng();
      unsubOpp();
    };
  }, [loadData]);

  const validatedRevenue = revenue.filter(isValidatedRevenue);
  const incompleteRevenueCount = revenue.length - validatedRevenue.length;
  const totalRevenue = validatedRevenue.reduce((sum, r) => sum + (r.amount || 0), 0);
  const downPaymentsCollected = validatedRevenue.filter((r) => r.payment_type === "down_payment");
  const finalPaymentsCollected = validatedRevenue.filter((r) => r.payment_type === "final_payment");
  const paidEngagements = engagements.filter(
    (e) => e.down_payment_verified === true && e.final_payment_verified === true
  ).length;

  const filteredRevenue =
    sourceFilter === "all"
      ? revenue
      : sourceFilter === "incomplete"
        ? revenue.filter((entry) => !isValidatedRevenue(entry))
        : sourceFilter === "legacy"
          ? revenue.filter((entry) => !isActiveSource(entry.payment_source))
          : revenue.filter((entry) => entry.payment_source === sourceFilter);

  // Discrepancy detection: engagement marked paid but no revenue log
  const discrepancies = engagements.filter((eng) => {
    const hasRevenue = revenue.some((r) => r.engagement_id === eng.id);
    const isMarkedPaid =
      eng.down_payment_verified === true || eng.final_payment_verified === true;
    return isMarkedPaid && !hasRevenue;
  });

  // Reverse: revenue log exists but engagement not marked paid
  const unreflectedPayments = revenue.filter((rev) => {
    const eng = engagements.find((e) => e.id === rev.engagement_id);
    if (!eng) return true;
    if (rev.payment_type === "down_payment" && eng.down_payment_verified !== true) return true;
    if (rev.payment_type === "final_payment" && eng.final_payment_verified !== true) return true;
    return false;
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      // Re-fetch fresh data and reconcile the wallet with Stripe
      await Promise.all([loadData(), syncWallet()]);
      toast({ title: "Vault synced", description: "Revenue, wallet balance, and payouts refreshed." });
    } catch (e) {
      toast({ title: "Sync failed", description: e.message, variant: "destructive" });
    } finally {
      setSyncing(false);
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
    <div className="max-w-7xl mx-auto px-3 py-6 sm:px-4 sm:py-8 space-y-6 sm:space-y-8 safe-top">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-heading font-bold tracking-tight">Revenue Vault</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Live revenue tracking, task completion, and payment security audit.
          </p>
        </div>
        <Button onClick={handleSync} disabled={syncing} variant="outline" size="lg" className="min-h-11">
          {syncing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          {syncing ? "Syncing..." : "Sync Now"}
        </Button>
      </div>

      {/* Revenue Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Total Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-bold">${totalRevenue.toLocaleString()}</span>
          <p className="text-xs text-muted-foreground mt-1">
            {incompleteRevenueCount > 0
              ? `${incompleteRevenueCount} incomplete excluded`
              : "Validated payments only"}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Down Payments</span>
            <DollarSign className="h-4 w-4 text-blue-600" />
          </div>
          <span className="text-2xl font-bold">{downPaymentsCollected.length}</span>
          <p className="text-xs text-muted-foreground mt-1">
            ${downPaymentsCollected.reduce((s, r) => s + (r.amount || 0), 0).toLocaleString()} collected
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Final Payments</span>
            <DollarSign className="h-4 w-4 text-purple-600" />
          </div>
          <span className="text-2xl font-bold">{finalPaymentsCollected.length}</span>
          <p className="text-xs text-muted-foreground mt-1">
            ${finalPaymentsCollected.reduce((s, r) => s + (r.amount || 0), 0).toLocaleString()} collected
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Paid In Full</span>
            <CheckCircle className="h-4 w-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-bold">{paidEngagements}</span>
          <p className="text-xs text-muted-foreground mt-1">Engagements fully settled</p>
        </Card>
      </div>

      {/* Funds & Payouts */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Wallet className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-xl font-heading font-semibold">Funds & Payouts</h2>
        </div>
        <FundsLedger balance={wallet.balance} movements={wallet.movements} error={walletError} />
        <div className="mt-4"><StripeHealthPanel /></div>
      </section>

      {/* Task Completion */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Bot className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-xl font-heading font-semibold">Bot Task Completion</h2>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4">
            <span className="text-xs text-muted-foreground font-medium">Total Tasks</span>
            <p className="text-2xl font-bold mt-1">{taskCounts.total}</p>
          </Card>
          <Card className="p-4">
            <span className="text-xs text-muted-foreground font-medium">Completed</span>
            <p className="text-2xl font-bold mt-1 text-emerald-600">{taskCounts.completed}</p>
          </Card>
          <Card className="p-4">
            <span className="text-xs text-muted-foreground font-medium">Pending Approval</span>
            <p className="text-2xl font-bold mt-1 text-amber-600">
              {taskCounts.pending}
            </p>
          </Card>
          <Card className="p-4">
            <span className="text-xs text-muted-foreground font-medium">Failed</span>
            <p className="text-2xl font-bold mt-1 text-red-600">
              {taskCounts.failed}
            </p>
          </Card>
        </div>
      </section>

      {/* Security Layer */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Shield className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-xl font-heading font-semibold">Security Layer</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-600" />
              <h3 className="font-heading font-semibold text-sm">Row-Level Security</h3>
            </div>
            <div className="space-y-2 text-sm">
              {["Client", "Engagement", "Opportunity", "RevenueLog"].map((entity) => (
                <div key={entity} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{entity}</span>
                  <Badge className="bg-emerald-100 text-emerald-700" variant="secondary">
                    <Lock className="h-3 w-3 mr-1" /> Protected
                  </Badge>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              All entities enforce owner-based and admin access rules. Users can only access records they created.
            </p>
          </Card>
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" />
              <h3 className="font-heading font-semibold text-sm">Payment Security</h3>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Accepted Sources</span>
                <Badge variant="secondary">Stripe only</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Webhook</span>
                <span className="font-mono text-xs">/functions/stripe-webhook</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Revenue Logs</span>
                <Badge variant="secondary">{revenue.length} records</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Real-time Sync</span>
                <Badge className="bg-emerald-100 text-emerald-700" variant="secondary">Active</Badge>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Only live Stripe payments verified by the server are counted. Strike remains disabled until its provider verification adapter is connected. The Stripe webhook records settlement evidence here.
            </p>
          </Card>
        </div>
      </section>

      {/* Discrepancy Audit */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <h2 className="text-xl font-heading font-semibold">Audit & Discrepancies</h2>
        </div>
        {discrepancies.length === 0 && unreflectedPayments.length === 0 ? (
          <Card className="p-6 text-center">
            <CheckCircle className="h-8 w-8 mx-auto mb-2 text-emerald-600" />
            <p className="text-sm font-medium">No discrepancies found</p>
            <p className="text-xs text-muted-foreground mt-1">
              All engagement payment statuses match revenue logs.
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {discrepancies.length > 0 && (
              <Card className="p-4 border-amber-200">
                <p className="text-sm font-medium text-amber-700 mb-2">
                  {discrepancies.length} engagement(s) marked paid but missing revenue logs:
                </p>
                <div className="space-y-2">
                  {discrepancies.map((eng) => (
                    <div key={eng.id} className="flex items-center justify-between text-sm">
                      <span className="font-medium">{eng.client_name}</span>
                      <Badge variant="outline" className="text-amber-700">
                        {eng.down_payment_verified === true ? "Down" : ""}{" "}
                        {eng.final_payment_verified === true ? "Final" : ""}
                      </Badge>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            {unreflectedPayments.length > 0 && (
              <Card className="p-4 border-amber-200">
                <p className="text-sm font-medium text-amber-700 mb-2">
                  {unreflectedPayments.length} payment(s) logged but engagement status not updated:
                </p>
                <div className="space-y-2">
                  {unreflectedPayments.map((rev) => (
                    <div key={rev.id} className="flex items-center justify-between text-sm">
                      <span className="font-medium">{rev.client_name}</span>
                      <span className="text-muted-foreground">
                        ${rev.amount?.toLocaleString()} — {rev.payment_type}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}
      </section>

      {/* Payments by Client */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Users className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-xl font-heading font-semibold">Payments by Client</h2>
          <Badge variant="secondary">{engagements.length} clients</Badge>
        </div>
        <ClientPaymentsPanel engagements={engagements} revenue={revenue} />
      </section>

      {/* Revenue Log */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-xl font-heading font-semibold">Revenue Log</h2>
            <Badge variant="secondary">{filteredRevenue.length} entries</Badge>
          </div>
          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-full sm:w-56 min-h-11">
              <SelectValue placeholder="Filter by source" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All payments</SelectItem>
              {ACTIVE_PAYMENT_SOURCES.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
              <SelectItem value="incomplete">Incomplete only</SelectItem>
              <SelectItem value="legacy">Legacy or missing source</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {revenue.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground">
            <p className="text-sm">No payments collected yet. Revenue will appear here automatically when clients pay via Stripe or Strike.</p>
          </Card>
        ) : filteredRevenue.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground">
            <p className="text-sm">No payments recorded with this source.</p>
          </Card>
        ) : (
          <RevenueTable revenue={filteredRevenue.slice(0, 50)} onSelect={setSelectedRevenue} />
        )}
      </section>

      <RevenueDetailDrawer
        revenue={selectedRevenue}
        open={!!selectedRevenue}
        onOpenChange={(open) => {
          if (!open) setSelectedRevenue(null);
        }}
        onSaved={(updated) => {
          setRevenue((prev) =>
            prev.map((entry) => (entry.id === updated.id ? { ...entry, ...updated } : entry))
          );
          setSelectedRevenue(updated);
        }}
      />
    </div>
  );
}