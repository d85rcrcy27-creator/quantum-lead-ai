import React from "react";
import { STRIPE, STRIKE } from "@/lib/paymentSource";
import PaymentSourceChoice from "./PaymentSourceChoice";
import StripeReferenceFields from "./StripeReferenceFields";
import StrikeReferenceFields from "./StrikeReferenceFields";

export default function PaymentProviderFields({
  source,
  stripe,
  strike,
  settlement,
  errorField,
  onSourceChange,
  onStripeChange,
  onStrikeChange,
  onSettlementChange,
}) {
  return (
    <div className="space-y-4">
      <PaymentSourceChoice value={source} onChange={onSourceChange} />

      {source === STRIPE && (
        <StripeReferenceFields
          paymentIntentId={stripe.paymentIntentId}
          invoiceId={stripe.invoiceId}
          errorField={errorField}
          onChange={onStripeChange}
        />
      )}

      {source === STRIKE && (
        <StrikeReferenceFields
          invoiceId={strike.invoiceId}
          hash={strike.hash}
          preimage={strike.preimage}
          settlement={settlement}
          errorField={errorField}
          onChange={onStrikeChange}
          onSettlementChange={onSettlementChange}
        />
      )}
    </div>
  );
}