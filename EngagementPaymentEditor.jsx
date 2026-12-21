import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LockKeyhole } from "lucide-react";

const LEGS = [
  { key: "down", label: "Deposit", amountField: "down_payment", statusField: "down_payment_status", verifiedField: "down_payment_verified", sourceField: "down_payment_source", referenceField: "down_payment_reference" },
  { key: "final", label: "Remaining balance", amountField: "final_payment", statusField: "final_payment_status", verifiedField: "final_payment_verified", sourceField: "final_payment_source", referenceField: "final_payment_reference" },
];

export default function EngagementPaymentEditor({ record }) {
  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center gap-2">
        <LockKeyhole className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-heading font-semibold text-sm">Provider-verified payment status</h3>
      </div>
      {LEGS.map((leg) => {
        const verified = record[leg.verifiedField] === true;
        const source = record[leg.sourceField] || "Not recorded";
        const reference = record[leg.referenceField] || "Awaiting provider confirmation";
        return (
          <div key={leg.key} className="rounded-lg border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{leg.label}</span>
              <Badge variant="secondary" className={verified ? "bg-emerald-100 text-emerald-700" : "text-muted-foreground"}>{verified ? "Provider verified" : "Not verified"}</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Amount</span>
              <span className="font-medium tabular-nums">{"$" + Number(record[leg.amountField] || 0).toLocaleString()}</span>
            </div>
            <div className="flex items-start justify-between gap-3 text-xs">
              <span className="text-muted-foreground">Provider</span>
              <span className="text-right">{source}</span>
            </div>
            <div className="flex items-start justify-between gap-3 text-xs">
              <span className="text-muted-foreground">Provider reference</span>
              <span className="font-mono text-right break-all">{reference}</span>
            </div>
          </div>
        );
      })}
      <p className="text-xs text-muted-foreground">Payment flags and provider references are server-managed. Manual edits cannot mark a payment as settled or release a job; Stripe must confirm the live transaction.</p>
    </Card>
  );
}
