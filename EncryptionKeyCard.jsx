import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Eye, EyeOff, Copy, Check, Trash2, KeyRound } from "lucide-react";

export default function EncryptionKeyCard({ keyData, index, onSave, onDelete }) {
  const [showKey, setShowKey] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState(keyData.name || `Key ${index + 1}`);
  const [value, setValue] = useState(keyData.value || "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value || keyData.value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      // Clipboard not available
    }
  };

  const handleSave = () => {
    onSave(index, { name, value });
    setIsEditing(false);
  };

  const displayValue = value || keyData.value || "";
  const maskedValue = displayValue ? "•".repeat(Math.min(displayValue.length, 32)) : "";

  if (isEditing) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground font-medium">Key Name</label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Primary Encryption Key"
            className="min-h-11"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground font-medium">Key Value</label>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Enter encryption key"
            className="min-h-11 font-mono text-sm"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)} className="min-h-11">
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} className="min-h-11">
            Save Key
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <KeyRound className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-medium truncate">{keyData.name || `Key ${index + 1}`}</span>
          {keyData.isActive && (
            <Badge className="bg-emerald-100 text-emerald-700 shrink-0" variant="secondary">
              Active
            </Badge>
          )}
        </div>
        <Button variant="ghost" size="icon" onClick={() => setShowKey(!showKey)} className="h-9 w-9 shrink-0">
          {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <code className="flex-1 text-xs font-mono text-muted-foreground bg-background rounded-md px-3 py-2 border truncate">
          {showKey ? displayValue : maskedValue}
        </code>
        <Button variant="ghost" size="icon" onClick={handleCopy} className="h-9 w-9 shrink-0">
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)} className="min-h-11">
          Edit
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onDelete(index)} className="min-h-11 text-destructive hover:text-destructive">
          <Trash2 className="h-4 w-4 mr-1" /> Delete
        </Button>
      </div>
    </div>
  );
}