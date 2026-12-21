import React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy, ExternalLink, Check } from "lucide-react";

const STATUS_STYLES = {
  quoted: "bg-slate-100 text-slate-700",
  down_payment_received: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  completed: "bg-purple-100 text-purple-700",
  paid_in_full: "bg-emerald-100 text-emerald-700",
};

export default function EngagementRow({ engagement, onSharePayment, onTap }) {
  const statusLabel = engagement.status?.replace(/_/g, " ");
  const needsPayment = engagement.down_payment_verified !== true || engagement.final_payment_verified !== true;
  const hasCheckoutUrl = !!engagement.stripe_invoice_url && !!engagement.stripe_customer_id;

  return (
    <tr className="border-b last:border-0 hover:bg-muted/30">
      <td className="py-3 px-4 font-medium">
        {onTap ? (
          <button
            type="button"
            onClick={() => onTap(engagement)}
            className="text-left font-medium hover:underline min-h-8"
          >
            {engagement.client_name}
          </button>
        ) : (
          engagement.client_name
        )}
      </td>
      <td className="py-3 px-4 text-sm text-muted-foreground">{engagement.service_type}</td>
      <td className="py-3 px-4 text-sm">${engagement.total_value?.toLocaleString() ?? 0}</td>
      <td className="py-3 px-4">
        <Badge className={STATUS_STYLES[engagement.status] ?? "bg-slate-100 text-slate-700"} variant="secondary">
          {statusLabel}
        </Badge>
      </td>
      <td className="py-3 px-4 text-sm">
        {engagement.down_payment_verified === true ? (
          <span className="text-emerald-600 font-medium">Paid</span>
        ) : (
          <span className="text-muted-foreground">Unpaid</span>
        )}
        <span className="mx-2 text-muted-foreground/40">/</span>
        {engagement.final_payment_verified === true ? (
          <span className="text-emerald-600 font-medium">Paid</span>
        ) : (
          <span className="text-muted-foreground">Unpaid</span>
        )}
      </td>
      <td className="py-3 px-4 text-right">
        {needsPayment && hasCheckoutUrl ? (
          <Button size="sm" variant="outline" onClick={() => onSharePayment(engagement)}>
            <Copy className="h-3.5 w-3.5 mr-1" /> Share Link
          </Button>
        ) : needsPayment ? (
          <Button size="sm" variant="outline" onClick={() => onSharePayment(engagement)}>
            <ExternalLink className="h-3.5 w-3.5 mr-1" /> Create Link
          </Button>
        ) : (
          <span className="text-xs text-emerald-600 font-medium inline-flex items-center gap-1">
            <Check className="h-3 w-3" /> Paid in Full
          </span>
        )}
      </td>
    </tr>
  );
}