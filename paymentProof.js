export const NETWORK_OPTIONS = [
  "Ethereum",
  "Base",
  "Polygon",
  "Solana",
  "Bitcoin",
  "Other",
  "N/A",
];

const EVM_NETWORKS = ["Ethereum", "Base", "Polygon"];
const BASE58_HASH = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function explorerName(network) {
  switch (network) {
    case "Ethereum":
      return "Etherscan";
    case "Base":
      return "Basescan";
    case "Polygon":
      return "Polygonscan";
    case "Solana":
      return "Solscan";
    case "Bitcoin":
      return "mempool.space";
    default:
      return "the block explorer";
  }
}

export function buildExplorerUrl(network, hash) {
  const value = (hash || "").trim();
  if (!value) return "";
  switch (network) {
    case "Ethereum":
      return `https://etherscan.io/tx/${value}`;
    case "Base":
      return `https://basescan.org/tx/${value}`;
    case "Polygon":
      return `https://polygonscan.com/tx/${value}`;
    case "Solana":
      return `https://solscan.io/tx/${value}`;
    case "Bitcoin":
      return `https://mempool.space/tx/${value}`;
    default:
      return "";
  }
}

export function validateTransactionHash(network, hash) {
  const value = (hash || "").trim();
  if (!value) {
    return { valid: false, error: "Transaction hash is required for crypto payments." };
  }
  if (EVM_NETWORKS.includes(network)) {
    return /^0x[a-fA-F0-9]{64}$/.test(value)
      ? { valid: true, error: null }
      : { valid: false, error: `${network} hashes must be 0x followed by 64 hex characters.` };
  }
  if (network === "Solana") {
    return BASE58_HASH.test(value) && (value.length === 87 || value.length === 88)
      ? { valid: true, error: null }
      : { valid: false, error: "Solana signatures must be 87–88 base58 characters." };
  }
  if (network === "Bitcoin") {
    return /^[a-fA-F0-9]{64}$/.test(value)
      ? { valid: true, error: null }
      : { valid: false, error: "Bitcoin transaction IDs must be 64 hex characters." };
  }
  if (network === "Other") {
    return value.length >= 10 && value.length <= 200
      ? { valid: true, error: null }
      : { valid: false, error: "Enter a transaction reference between 10 and 200 characters." };
  }
  return { valid: false, error: "Select a blockchain network for this on-chain payment." };
}

export function truncateHash(hash) {
  const value = (hash || "").trim();
  if (!value) return "";
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export function formatTimestamp(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}