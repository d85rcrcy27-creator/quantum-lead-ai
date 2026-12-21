import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { NETWORK_OPTIONS, buildExplorerUrl, explorerName } from "@/lib/paymentProof";

const UNSET = "unspecified";

export default function StrikeReferenceFields({
  invoiceId,
  hash,
  preimage,
  settlement,
  errorField,
  onChange,
  onSettlementChange,
}) {
  const explorerUrl = buildExplorerUrl(settlement?.network, settlement?.hash);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-xs">Strike invoice ID</Label>
        <Input
          value={invoiceId}
          onChange={(event) => onChange({ invoiceId: event.target.value })}
          placeholder="Strike invoice identifier"
          autoComplete="off"
          spellCheck={false}
          className={cn(
            "min-h-11 font-mono text-xs",
            errorField === "strike_invoice_id" && "border-destructive focus-visible:ring-destructive"
          )}
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Lightning payment hash</Label>
        <Input
          value={hash}
          onChange={(event) => onChange({ hash: event.target.value })}
          placeholder="64 hex characters"
          autoComplete="off"
          spellCheck={false}
          className={cn(
            "min-h-11 font-mono text-xs",
            errorField === "lightning_payment_hash" && "border-destructive focus-visible:ring-destructive"
          )}
        />
        <p className="text-xs text-muted-foreground">
          The invoice ID or a valid 64-hex payment hash is required.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Lightning preimage (optional)</Label>
        <Input
          value={preimage}
          onChange={(event) => onChange({ preimage: event.target.value })}
          placeholder="64 hex characters"
          autoComplete="off"
          spellCheck={false}
          className={cn(
            "min-h-11 font-mono text-xs",
            errorField === "lightning_preimage" && "border-destructive focus-visible:ring-destructive"
          )}
        />
      </div>

      <div className="space-y-2 rounded-lg border border-input p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          On-chain settlement (optional)
        </p>
        <Select
          value={settlement?.network || UNSET}
          onValueChange={(value) =>
            onSettlementChange({ network: value === UNSET ? null : value })
          }
        >
          <SelectTrigger className="min-h-11">
            <SelectValue placeholder="Select network" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNSET}>No on-chain settlement</SelectItem>
            {NETWORK_OPTIONS.filter((network) => network !== "N/A").map((network) => (
              <SelectItem key={network} value={network}>
                {network}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={settlement?.hash || ""}
          onChange={(event) => onSettlementChange({ hash: event.target.value })}
          placeholder="Settlement transaction hash"
          autoComplete="off"
          spellCheck={false}
          className={cn(
            "min-h-11 font-mono text-xs",
            errorField === "transaction_hash" && "border-destructive focus-visible:ring-destructive"
          )}
        />
        {explorerUrl && (
          <a
            href={explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 py-1 min-h-8 text-xs text-primary"
          >
            <ExternalLink className="h-3 w-3" />
            View on {explorerName(settlement.network)}
          </a>
        )}
      </div>
    </div>
  );
}