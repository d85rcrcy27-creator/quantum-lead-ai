import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export default function StripeReferenceFields({ paymentIntentId, invoiceId, errorField, onChange }) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-xs">Stripe payment intent ID</Label>
        <Input
          value={paymentIntentId}
          onChange={(event) => onChange({ paymentIntentId: event.target.value })}
          placeholder="pi_…"
          autoComplete="off"
          spellCheck={false}
          className={cn(
            "min-h-11 font-mono text-xs",
            errorField === "stripe_payment_intent_id" && "border-destructive focus-visible:ring-destructive"
          )}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Stripe invoice ID</Label>
        <Input
          value={invoiceId}
          onChange={(event) => onChange({ invoiceId: event.target.value })}
          placeholder="in_…"
          autoComplete="off"
          spellCheck={false}
          className={cn(
            "min-h-11 font-mono text-xs",
            errorField === "stripe_invoice_id" && "border-destructive focus-visible:ring-destructive"
          )}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        At least one reference is required — the payment intent ID is preferred.
      </p>
    </div>
  );
}