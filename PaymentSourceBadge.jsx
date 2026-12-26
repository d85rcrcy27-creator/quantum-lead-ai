import React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { STRIPE, STRIKE, isLegacySource } from "@/lib/paymentSource";

const SOURCE_STYLES = {
  [STRIPE]: "bg-indigo-100 text-indigo-700 border-indigo-200",
  [STRIKE]: "bg-purple-100 text-purple-700 border-purple-200",
};

export default function PaymentSourceBadge({ source }) {
  if (!source) {
    return (
      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 font-medium">
        Missing source
      </Badge>
    );
  }

  if (isLegacySource(source)) {
    return (
      <Badge variant="outline" className="text-muted-foreground font-normal">
        {source} (legacy)
      </Badge>
    );
  }

  return (
    <Badge variant="secondary" className={cn("font-medium", SOURCE_STYLES[source])}>
      {source}
    </Badge>
  );
}