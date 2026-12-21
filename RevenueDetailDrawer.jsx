import React from "react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import PaymentSourceBadge from "./PaymentSourceBadge";
import PaymentReferenceCell from "./PaymentReferenceCell";
import PaymentValidationBadge from "./PaymentValidationBadge";
import RevenuePaymentEditor from "./RevenuePaymentEditor";
import { formatTimestamp } from "@/lib/paymentProof";
import { revenueValidation } from "@/lib/paymentSource";

export default function RevenueDetailDrawer({ revenue, open, onOpenChange, onSaved }) {
  const state = revenue ? revenueValidation(revenue) : { validated: false, reason: null };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {revenue && (
          <>
            <DrawerHeader>
              <DrawerTitle>{revenue.client_name}</DrawerTitle>
              <DrawerDescription>
                ${revenue.amount?.toLocaleString() ?? 0} ·{" "}
                {revenue.payment_type === "down_payment" ? "Down payment" : "Final payment"}
              </DrawerDescription>
            </DrawerHeader>
            <div className="px-4 pb-8 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Source</span>
                <PaymentSourceBadge source={revenue.payment_source} />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Reference</span>
                <PaymentReferenceCell record={revenue} txHash={revenue.transaction_hash} txUrl={revenue.block_explorer_url} network={revenue.blockchain_network} />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">State</span>
                <PaymentValidationBadge validated={state.validated} reason={state.reason} />
              </div>
              {revenue.source_validated_at && (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">Validated at</span>
                  <span className="text-xs">{formatTimestamp(revenue.source_validated_at)}</span>
                </div>
              )}
              {!state.validated && state.reason && (
                <p className="text-xs text-amber-700">{state.reason} — excluded from validated revenue.</p>
              )}
              <RevenuePaymentEditor record={revenue} />
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}