import React from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, MapPin, Building2, TrendingUp, Bot, FileText, Loader2, Receipt } from "lucide-react";

const TASK_LABELS = {
  website_audit: "Website Audit",
  seo_analysis: "SEO Analysis",
  content_generation: "Content Calendar",
  competitor_analysis: "Competitor Analysis",
  listing_optimization: "Listing Optimization",
};

const EXEC_STATUS_STYLES = {
  pending: "bg-slate-100 text-slate-700",
  awaiting_payment: "bg-amber-100 text-amber-700",
  executing: "bg-blue-100 text-blue-700",
  completed: "bg-emerald-100 text-emerald-700",
  failed: "bg-red-100 text-red-700",
};

export default function OpportunityCard({
  opportunity,
  engagement,
  onApprove,
  onReject,
  onViewDeliverables,
  onRunJob,
  onCopyLink,
  invoiceUrl,
}) {
  const score = opportunity.tech_maturity_score ?? 0;
  const scoreColor =
    score < 35 ? "bg-emerald-100 text-emerald-700" : score < 70 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-700";

  const isExecuting = opportunity.execution_status === "executing" || opportunity.status === "executing";
  const isCompleted = opportunity.execution_status === "completed" || opportunity.status === "completed";
  const isAwaitingDeposit = opportunity.execution_status === "awaiting_payment";
  const depositPaid = engagement?.down_payment_verified === true;
  const execLabel = opportunity.execution_status?.replace(/_/g, " ") || "pending";

  return (
    <Card className="p-3 sm:p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-muted-foreground" />
          <div>
            <h3 className="font-heading font-semibold leading-tight">{opportunity.business_name}</h3>
            <p className="text-xs text-muted-foreground">{opportunity.industry}</p>
          </div>
        </div>
        <Badge className={scoreColor} variant="secondary">
          <TrendingUp className="h-3 w-3 mr-1" />
          {score}/100
        </Badge>
      </div>

      {opportunity.location && (
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <MapPin className="h-3 w-3" /> {opportunity.location}
        </p>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        {opportunity.task_type && (
          <Badge variant="outline" className="gap-1">
            <Bot className="h-3 w-3" />
            {TASK_LABELS[opportunity.task_type] || opportunity.task_type}
          </Badge>
        )}
        {isAwaitingDeposit && (
          <Badge className={EXEC_STATUS_STYLES.awaiting_payment} variant="secondary">
            <Receipt className="h-3 w-3 mr-1" />
            {depositPaid ? "Deposit paid" : "Awaiting deposit"}
          </Badge>
        )}
        {isExecuting && (
          <Badge className={EXEC_STATUS_STYLES.executing} variant="secondary">
            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
            {execLabel}
          </Badge>
        )}
        {isCompleted && (
          <Badge className={EXEC_STATUS_STYLES.completed} variant="secondary">
            <Check className="h-3 w-3 mr-1" />
            {execLabel}
          </Badge>
        )}
      </div>

      <div className="rounded-md bg-muted/50 p-3 text-sm">
        <p className="text-xs font-medium text-muted-foreground mb-1">Bot Task</p>
        <p className="font-medium">{opportunity.recommended_service}</p>
      </div>

      {opportunity.analysis_notes && (
        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{opportunity.analysis_notes}</p>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="text-sm">
          <span className="text-muted-foreground">Task price: </span>
          <span className="font-semibold">${opportunity.estimated_value?.toLocaleString() ?? 0}</span>
        </div>
        <div className="flex gap-2">
          {isAwaitingDeposit ? (
            depositPaid ? (
              <Button size="sm" onClick={() => onRunJob?.(opportunity)}>
                <Bot className="h-3.5 w-3.5 mr-1" /> Run job
              </Button>
            ) : engagement?.stripe_customer_id && engagement?.stripe_invoice_url ? (
              <Button size="sm" variant="outline" onClick={() => onCopyLink?.(engagement)}>
                <Receipt className="h-3.5 w-3.5 mr-1" /> Copy customer link
              </Button>
            ) : (
              <Button size="sm" onClick={() => onApprove?.(opportunity)}>
                <Receipt className="h-3.5 w-3.5 mr-1" /> {engagement?.proposal_accepted ? "Create deposit checkout" : "Send proposal for acceptance"}
              </Button>
            )
          ) : isCompleted ? (
            <>
              <Button size="sm" variant="outline" onClick={() => onViewDeliverables?.(opportunity)}>
                <FileText className="h-3.5 w-3.5 mr-1" /> View Results
              </Button>
              {invoiceUrl && (
                <Badge variant="outline" className="self-center">
                  <Receipt className="h-3 w-3 mr-1" /> Customer checkout issued
                </Badge>
              )}
            </>
          ) : isExecuting ? (
            <Button size="sm" variant="secondary" disabled>
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Executing...
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={() => onReject(opportunity)}>
                <X className="h-3.5 w-3.5 mr-1" /> Reject
              </Button>
              <Button size="sm" onClick={() => onApprove(opportunity)}>
                <Check className="h-3.5 w-3.5 mr-1" /> {engagement?.proposal_accepted ? "Create deposit checkout" : "Send proposal"}
              </Button>
            </>
          )}
        </div>
      </div>

      {opportunity.data_source && (
        <p className="text-[10px] text-muted-foreground/70">Source: {opportunity.data_source}</p>
      )}
    </Card>
  );
}