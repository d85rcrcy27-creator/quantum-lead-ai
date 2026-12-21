import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowDownLeft, ArrowUpRight, AlertTriangle, Loader2, Landmark } from "lucide-react";

const money = (value, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(Number(value) || 0);

const statusClass = (status) => {
  switch (status) {
    case "available":
    case "paid":
      return "bg-emerald-100 text-emerald-700";
    case "in_transit":
    case "pending":
      return "bg-amber-100 text-amber-700";
    case "canceled":
    case "failed":
      return "bg-red-100 text-red-700";
    default:
      return "bg-secondary text-secondary-foreground";
  }
};

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";

export default function FundsLedger({ balance, movements = [], error }) {
  if (error) {
    return (
      <Card className="p-4 flex items-start gap-2 border-amber-200">
        <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
        <p className="text-sm text-amber-700">{error}</p>
      </Card>
    );
  }

  if (!balance) {
    return (
      <Card className="p-6 flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </Card>
    );
  }

  const currency = balance.currency || "USD";
  const incoming = movements.filter((m) => m.direction === "in");
  const outgoing = movements.filter((m) => m.direction === "out");
  const receivedNet = incoming.reduce((sum, m) => sum + Math.abs(m.net || 0), 0);
  const fees = incoming.reduce((sum, m) => sum + Math.abs(m.fee || 0), 0);
  const paidOut = outgoing
    .filter((m) => m.status !== "canceled" && m.status !== "failed")
    .reduce((sum, m) => sum + Math.abs(m.amount || 0), 0);
  const failedPayouts = outgoing.filter((m) => m.status === "failed" || m.status === "canceled");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Held in Stripe</span>
            <Landmark className="h-4 w-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-bold">{money(balance.available, currency)}</span>
          <p className="text-xs text-muted-foreground mt-1">Available to pay out</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Pending</span>
            <Loader2 className="h-4 w-4 text-amber-600" />
          </div>
          <span className="text-2xl font-bold">{money(balance.pending, currency)}</span>
          <p className="text-xs text-muted-foreground mt-1">Still clearing in Stripe</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Received</span>
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-bold">{money(receivedNet, currency)}</span>
          <p className="text-xs text-muted-foreground mt-1">
            {incoming.length} payment{incoming.length === 1 ? "" : "s"} · {money(fees, currency)} fees
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground font-medium">Sent to bank</span>
            <ArrowUpRight className="h-4 w-4 text-blue-600" />
          </div>
          <span className="text-2xl font-bold">{money(paidOut, currency)}</span>
          <p className="text-xs text-muted-foreground mt-1">
            {outgoing.length} payout{outgoing.length === 1 ? "" : "s"}
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <p className="text-xs text-muted-foreground">
          Client payments land in your Stripe balance first, then Stripe pays that balance out to your
          linked bank account. Every arrival and every payout is logged below with its source and destination.
        </p>
      </Card>

      {balance.available < 0 && (
        <Card className="p-4 flex items-start gap-2 border-red-200">
          <AlertTriangle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
          <p className="text-sm text-red-700">
            Your Stripe balance is {money(balance.available, currency)}. Nothing is being held: Stripe
            recovers a negative balance from future sales or your bank account.
          </p>
        </Card>
      )}

      {failedPayouts.length > 0 && (
        <Card className="p-4 flex items-start gap-2 border-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-sm text-amber-700">
            {failedPayouts.length} payout{failedPayouts.length === 1 ? "" : "s"} to{" "}
            {failedPayouts[0].to_label || "your bank"} did not complete, so that money never reached the
            bank. Check the payout in Stripe to see why.
          </p>
        </Card>
      )}

      {movements.length === 0 ? (
        <Card className="p-6 text-center text-muted-foreground">
          <p className="text-sm">No money has moved yet. Payments and payouts appear here automatically.</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {movements.map((movement) => {
            const isIn = movement.direction === "in";
            return (
              <Card key={movement.id} className="p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                        isIn ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {isIn ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {movement.from_label || "—"} → {movement.to_label || "—"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {formatDate(movement.occurred_at)}
                        {movement.fee ? ` · fee ${money(movement.fee, currency)}` : ""}
                        {movement.reference ? ` · ${movement.reference}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-semibold ${isIn ? "text-emerald-700" : "text-blue-700"}`}>
                      {isIn ? "+" : "−"}
                      {money(Math.abs(movement.amount || 0), currency)}
                    </p>
                    <Badge variant="secondary" className={`mt-1 text-[10px] ${statusClass(movement.status)}`}>
                      {(movement.status || "pending").replace("_", " ")}
                    </Badge>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}