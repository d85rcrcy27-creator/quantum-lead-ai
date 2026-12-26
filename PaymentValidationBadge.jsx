import React from "react";
import { Badge } from "@/components/ui/badge";
import { CircleAlert, ShieldCheck } from "lucide-react";

export default function PaymentValidationBadge({ validated, reason }) {
  if (validated) {
    return (
      <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 font-medium">
        <ShieldCheck className="h-3 w-3 mr-1" />
        Validated
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      title={reason || "Incomplete payment record"}
      className="border-amber-200 bg-amber-50 text-amber-700 font-medium"
    >
      <CircleAlert className="h-3 w-3 mr-1" />
      Incomplete
    </Badge>
  );
}