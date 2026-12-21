import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import PaymentSourceBadge from "./PaymentSourceBadge";
import PaymentReferenceCell from "./PaymentReferenceCell";
import PaymentValidationBadge from "./PaymentValidationBadge";
import { revenueValidation } from "@/lib/paymentSource";

export default function RevenueTable({ revenue, onSelect }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 border-b">
            <tr>
              <th className="text-left py-3 px-4 font-medium">Client</th>
              <th className="text-left py-3 px-4 font-medium">Type</th>
              <th className="text-left py-3 px-4 font-medium">Source</th>
              <th className="text-left py-3 px-4 font-medium">Amount</th>
              <th className="text-left py-3 px-4 font-medium">Reference</th>
              <th className="text-left py-3 px-4 font-medium">State</th>
            </tr>
          </thead>
          <tbody>
            {revenue.map((entry) => {
              const state = revenueValidation(entry);
              return (
                <tr
                  key={entry.id}
                  onClick={() => onSelect?.(entry)}
                  className={cn(
                    "border-b last:border-0",
                    onSelect && "cursor-pointer hover:bg-muted/30"
                  )}
                >
                  <td className="py-3 px-4 font-medium">{entry.client_name}</td>
                  <td className="py-3 px-4">
                    <Badge variant="outline">
                      {entry.payment_type === "down_payment" ? "Down Payment" : "Final Payment"}
                    </Badge>
                  </td>
                  <td className="py-3 px-4">
                    <PaymentSourceBadge source={entry.payment_source} />
                  </td>
                  <td className="py-3 px-4 font-semibold text-emerald-600">
                    ${entry.amount?.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <PaymentReferenceCell record={entry} />
                  </td>
                  <td className="py-3 px-4">
                    <PaymentValidationBadge validated={state.validated} reason={state.reason} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}