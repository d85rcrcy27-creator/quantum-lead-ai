import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ChevronRight, Copy, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

const STATUS_STYLES = {
  quoted: "bg-slate-100 text-slate-700",
  down_payment_received: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  completed: "bg-purple-100 text-purple-700",
  paid_in_full: "bg-emerald-100 text-emerald-700",
};

export default function EngagementCard({ engagement, onTap, onSharePayment }) {
  const needsPayment = engagement.down_payment_verified !== true || engagement.final_payment_verified !== true;
  const hasCheckoutUrl = !!engagement.stripe_invoice_url && !!engagement.stripe_customer_id;

  return (
    <Card className={cn("p-4 select-none", onTap && "cursor-pointer active:scale-[0.98] transition-transform")}>
      <div className="flex items-center justify-between gap-2" onClick={onTap} role={onTap ? "button" : undefined}>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium truncate">{engagement.client_name}</h3>
          <p className="text-xs text-muted-foreground truncate">{engagement.service_type}</p>
        </div>
        {onTap && <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
      </div>
      <div className="flex items-center justify-between mt-2">
        <span className="text-sm font-semibold">${engagement.total_value?.toLocaleString() ?? 0}</span>
        <Badge className={STATUS_STYLES[engagement.status] ?? "bg-slate-100 text-slate-700"} variant="secondary">
          {engagement.status?.replace(/_/g, " ")}
        </Badge>
      </div>
      {needsPayment && onSharePayment && (
        <div className="mt-2 flex gap-2">
          {hasCheckoutUrl ? (
            <button
              onClick={() => onSharePayment(engagement)}
              className="flex-1 text-xs flex items-center justify-center gap-1 min-h-9 px-2 py-1 rounded-md border border-input hover:bg-accent"
            >
              <Copy className="h-3 w-3" /> Share Payment Link
            </button>
          ) : (
            <button
              onClick={() => onSharePayment(engagement)}
              className="flex-1 text-xs flex items-center justify-center gap-1 min-h-9 px-2 py-1 rounded-md border border-input hover:bg-accent"
            >
              <ExternalLink className="h-3 w-3" /> Create Payment Link
            </button>
          )}
        </div>
      )}
    </Card>
  );
}