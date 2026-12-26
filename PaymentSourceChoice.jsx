import React from "react";
import { Button } from "@/components/ui/button";
import { CreditCard, Zap } from "lucide-react";
import { STRIPE, STRIKE, isLegacySource } from "@/lib/paymentSource";

export default function PaymentSourceChoice({ label, value, onChange }) {
  return (
    <div className="space-y-1.5">
      {label && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Button type="button" variant={value === STRIPE ? "default" : "outline"} aria-pressed={value === STRIPE} onClick={() => onChange(STRIPE)} className="min-h-11 justify-start">
          <CreditCard className="h-4 w-4 mr-2" /> Pay with Stripe
        </Button>
        <Button type="button" variant="outline" disabled title="Strike is not connected to server-side payment verification yet." className="min-h-11 justify-start opacity-60">
          <Zap className="h-4 w-4 mr-2" /> Strike (not connected)
        </Button>
      </div>
      {value === STRIKE && <p className="text-xs text-amber-700">Strike references can be retained for history, but cannot currently verify a customer payment or release a job.</p>}
      {isLegacySource(value) && value !== STRIKE && <p className="text-xs text-muted-foreground">Legacy source “{value}” — read only.</p>}
      {!value && <p className="text-xs text-muted-foreground">Stripe is the currently verified payment provider.</p>}
    </div>
  );
}
