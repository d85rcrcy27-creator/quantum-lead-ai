import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LockKeyhole } from "lucide-react";
import PaymentValidationBadge from "./PaymentValidationBadge";
import PaymentReferenceCell from "./PaymentReferenceCell";
import { revenueValidation } from "@/lib/paymentSource";

export default function RevenuePaymentEditor({ record }) {
  const state = revenueValidation(record);
  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-heading font-semibold text-sm">Provider-verified payment record</h3>
        <PaymentValidationBadge validated={state.validated} reason={state.reason} />
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Provider</span>
        <Badge variant="outline">{record.payment_source || "Unknown"}</Badge>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Provider reference</span>
        <PaymentReferenceCell record={record} />
      </div>
      <div className="rounded-md border p-3 flex gap-2 text-xs text-muted-foreground">
        <LockKeyhole className="h-4 w-4 shrink-0" />
        Revenue records are written by the verified payment webhook or reconciliation service. Manual edits cannot mark a payment as settled.
      </div>
    </Card>
  );
}
