import React, { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { buildExplorerUrl, explorerName, truncateHash } from "@/lib/paymentProof";
import { primaryReference } from "@/lib/paymentSource";

export default function PaymentReferenceCell({ record, txHash, txUrl, network }) {
  const [copied, setCopied] = useState(false);
  const value = primaryReference(record);
  const onChainHash = (txHash || record?.transaction_hash || "").trim();
  const explorerUrl = txUrl || record?.block_explorer_url || buildExplorerUrl(network || record?.blockchain_network, onChainHash);

  if (!value) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  const handleCopy = async (event) => {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-0.5">
      <button
        type="button"
        onClick={handleCopy}
        title="Copy provider reference"
        className="inline-flex items-center gap-1 font-mono text-xs px-1.5 py-1 min-h-8 rounded-md hover:bg-muted"
      >
        {truncateHash(value)}
        {copied ? (
          <Check className="h-3 w-3 text-emerald-600" />
        ) : (
          <Copy className="h-3 w-3 text-muted-foreground" />
        )}
      </button>
      {explorerUrl && (
        <a
          href={explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
          title={`View settlement on ${explorerName(network || record?.blockchain_network)}`}
          className="inline-flex items-center p-1.5 min-h-8 text-muted-foreground hover:text-foreground"
        >
          <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </span>
  );
}