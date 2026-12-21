import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Shield, KeyRound, Bell, Lock, AlertTriangle } from "lucide-react";

function StatusRow({ label, status, good = false }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-b last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <Badge variant="secondary" className={good ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}>{status}</Badge>
    </div>
  );
}

export default function SecuritySettings() {
  return (
    <div className="max-w-3xl mx-auto px-3 py-6 sm:px-4 sm:py-8 space-y-6 safe-top">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2.5"><Shield className="h-6 w-6 text-primary" /></div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-heading font-bold tracking-tight">Security & Runtime Status</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Actual authentication and credential controls used by this application.</p>
        </div>
      </div>

      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2"><Lock className="h-5 w-5 text-muted-foreground" /><h2 className="font-heading font-semibold">Authentication</h2></div>
        <StatusRow label="Customer and administrator sessions" status="Base44 Auth" good />
        <StatusRow label="Signed application session tokens" status="Platform managed" good />
        <StatusRow label="Supabase Auth integration" status="Not connected" />
        <p className="text-xs text-muted-foreground">This app currently uses Base44 authentication. The separate KingAlpha Supabase project inspected during the repair contains a different Nexus data model; it has not been connected to this app.</p>
      </Card>

      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-muted-foreground" /><h2 className="font-heading font-semibold">Server-side credentials</h2></div>
        <StatusRow label="Stripe live API credentials" status="Stored server-side" good />
        <StatusRow label="Autonomous agent execution" status="5-minute signed JWTs" good />
        <StatusRow label="Browser access to private credentials" status="Blocked" good />
        <p className="text-xs text-muted-foreground">Private credentials are stored in Base44 application secrets. Internal agent calls receive short-lived HS256-signed JWTs with an app-specific audience and execution scope; the signing key is never sent to the browser. The encryption-key editor previously shown here was only local UI state and did not manage real keys, so it has been removed.</p>
      </Card>

      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2"><Bell className="h-5 w-5 text-muted-foreground" /><h2 className="font-heading font-semibold">Additional security controls</h2></div>
        <StatusRow label="Application-enforced MFA toggle" status="Not implemented" />
        <StatusRow label="Biometric lock" status="Not implemented" />
        <StatusRow label="IP allowlist" status="Not implemented" />
        <StatusRow label="Automated security alert delivery" status="Not connected" />
        <p className="text-xs text-muted-foreground">These controls were previously displayed as local toggles that did not change the authentication provider or persist settings. They are no longer presented as active protections. Enable MFA through the identity provider's actual authentication settings.</p>
      </Card>

      <div className="rounded-lg border p-4 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-medium">Do not treat a UI status as proof of protection.</p>
          <p className="text-xs text-muted-foreground mt-1">Job execution now requires an administrator session or the private server-side agent credential, and paid work must pass a fresh Stripe API verification before execution.</p>
        </div>
      </div>
    </div>
  );
}
