import React, { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PaymentSourceBadge from "@/components/payments/PaymentSourceBadge";
import { CheckCircle2, CircleDashed, Hash } from "lucide-react";

const LEGS = [
  {
    key: "down_payment",
    label: "Down payment",
    amountField: "down_payment",
    statusField: "down_payment_status",
    sourceField: "down_payment_source",
    refFields: ["down_payment_reference", "down_payment_tx_hash"],
  },
  {
    key: "final_payment",
    label: "Final payment",
    amountField: "final_payment",
    statusField: "final_payment_status",
    sourceField: "final_payment_source",
    refFields: ["final_payment_reference", "final_payment_tx_hash"],
  },
];

const money = (value) => `$${(value || 0).toLocaleString()}`;

function legReference(engagement, leg) {
  return (
    leg.refFields
      .map((field) => (engagement[field] || "").trim())
      .find(Boolean) || ""
  );
}

export default function ClientPaymentsPanel({ engagements, revenue }) {
  const rows = useMemo(
    () =>
      engagements.map((engagement) => {
        const legs = LEGS.map((leg) => ({
          ...leg,
          amount: engagement[leg.amountField] || 0,
          paid: engagement[leg.statusField] === "paid",
          source: engagement[leg.sourceField],
          reference: legReference(engagement, leg),
        }));
        const collected = legs
          .filter((leg) => leg.paid)
          .reduce((sum, leg) => sum + leg.amount, 0);
        return {
          engagement,
          legs,
          collected,
          outstanding: (engagement.total_value || 0) - collected,
          logs: revenue.filter((entry) => entry.engagement_id === engagement.id),
        };
      }),
    [engagements, revenue]
  );

  if (rows.length === 0) {
    return (
      <Card className="p-6 text-center text-muted-foreground">
        <p className="text-sm">No client engagements yet.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {rows.map(({ engagement, legs, collected, outstanding, logs }) => (
        <Card key={engagement.id} className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-heading font-semibold truncate">{engagement.client_name}</p>
              <p className="text-xs text-muted-foreground truncate">
                {engagement.service_type} · {money(engagement.total_value)} total
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant="secondary" className="bg-emerald-100 text-emerald-700">
                {money(collected)} collected
              </Badge>
              <Badge variant="outline" className="text-muted-foreground">
                {money(outstanding)} due
              </Badge>
            </div>
          </div>

          <div className="divide-y divide-border rounded-lg border border-border">
            {legs.map((leg) => (
              <div
                key={leg.key}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {leg.paid ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <CircleDashed className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                  <span className="text-sm font-medium">{leg.label}</span>
                  <span className="text-sm text-muted-foreground">{money(leg.amount)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-6 sm:pl-0">
                  <Badge
                    variant="outline"
                    className={
                      leg.paid
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "text-muted-foreground"
                    }
                  >
                    {leg.paid ? "Paid" : "Unpaid"}
                  </Badge>
                  <PaymentSourceBadge source={leg.source} />
                  {leg.reference ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-foreground">
                      <Hash className="h-3 w-3 text-muted-foreground" />
                      {leg.reference}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                      <CircleDashed className="h-3 w-3" />
                      No transaction ID
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {logs.length > 0 && (
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              {logs.length} logged payment{logs.length === 1 ? "" : "s"} in the revenue log
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}