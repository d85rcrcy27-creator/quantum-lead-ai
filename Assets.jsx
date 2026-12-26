const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], list:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, Shield, Wallet, Users, Briefcase, Bot, Link2 } from "lucide-react";

// Asset register — names/URLs only. No secret values ever belong on this page.
// Live sections read through the Supabase adapter (RLS owner-or-admin).
// nexuscore (agent registry) is service-role sealed by design, so the roster
// below is the planned enterprise seats, not a live query.
const ACCOUNTS = [
  ["GitHub", "d85rcrcy27-creator/quantum-lead-ai (repo public — make private)"],
  ["Vercel", "kingalpha / quantum-lead-ai — quantum-lead-ai-sigma.vercel.app (only UI)"],
  ["Supabase", "nexus-core-ai-quantum-lead-ai (us-east-1) — shared Nexus + Quantum backend"],
  ["Stripe USD", "KingAlpha ending 71Ji (destination) + ending 1PAQ (duplicate, close after canonical check)"],
  ["Strike BTC", "Elohm destination — Lightning/on-chain; webhook subscription pending"],
  ["Gmail", "kingalphadraco@gmail.com (outreach)"],
  ["Milo Mail", "milomuseai@muse.ai (signature/inbox)"],
  ["Social", "Facebook profile, Instagram/Threads @elohm111 — Milo Page pending professional consent"],
];
const LINKS = [
  ["Production", "https://quantum-lead-ai-sigma.vercel.app"],
  ["Pilot deposit $750", "Agreement first — link sent on written agreement"],
  ["Core $1,500 + $297/mo", "Missed-call + lead-response + scheduling"],
  ["Plus $2,500 + $497/mo", "+ AI voice, reviews, Stripe deposits"],
  ["Agency wholesale", "$750 build + $150/mo per client"],
];
const ROSTER = ["Scout","Qualifier","Proposal","Builder-Automation","Builder-Web","Quant/Python","QA","Delivery/Docs","Care","Referral"];
const GATES = [
  "AgentExchange canonical account + Stripe Connect payout + API key (7 proposals, $5,100)",
  "Instagram Messages authorization (Zapify DM)",
  "Strike webhook subscription (secret coordination)",
  "Vercel: delete 24 unused vars, keep VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY",
  "GitHub repo private; delete Base44 platform app; disable Base44/Replit Stripe webhooks",
  "Production logged-in flow verification",
];

export default function Assets() {
  const [data, setData] = useState({ clients: [], engagements: [], opportunities: [], revenue: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [clients, engagements, opportunities, revenue] = await Promise.all([
        db.entities.Client.list("-created_date", 500),
        db.entities.Engagement.list("-created_date", 500),
        db.entities.Opportunity.list("-created_date", 500),
        db.entities.RevenueLog.list("-created_date", 500),
      ]);
      setData({ clients, engagements, opportunities, revenue });
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const quoted = data.engagements.reduce((s, e) => s + (Number(e.total_amount || e.amount || 0)), 0);
  const paid = data.revenue.reduce((s, r) => s + (Number(r.amount || 0)), 0);
  const section = (title, icon, rows) => (
    <Card className="p-4">
      <h2 className="font-semibold flex items-center gap-2 mb-3">{icon}{title}</h2>
      <ul className="space-y-2 text-sm">{rows}</ul>
    </Card>
  );

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Assets</h1>
          <p className="text-sm text-muted-foreground">Fleet operations command center: agents, assignments, bids, agreements, settlements, care, maintenance, infrastructure. No secrets; paid counts only when money lands.</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Refresh
        </Button>
      </div>
      {error && <Card className="p-4 text-sm text-red-600">Could not load live data: {error}</Card>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[["Clients", data.clients.length],["Engagements", data.engagements.length],["Opportunities", data.opportunities.length],["Revenue logged", `$${paid.toLocaleString()}`]].map(([k,v]) => (
          <Card key={k} className="p-4"><div className="text-2xl font-bold">{loading ? "…" : v}</div><div className="text-xs text-muted-foreground">{k}</div></Card>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Quoted engagements total (live): ${quoted.toLocaleString()} · Paid counts only when provider-verified money lands.</p>

      <div className="grid md:grid-cols-2 gap-4">
        {section("Accounts", <Shield className="w-4 h-4" />, ACCOUNTS.map(([k,v]) => <li key={k}><Badge variant="outline" className="mr-2">{k}</Badge>{v}</li>))}
        {section("Offers & links", <Link2 className="w-4 h-4" />, LINKS.map(([k,v]) => <li key={k}><strong>{k}:</strong> {v}</li>))}
        {section("Pipeline (live)", <Briefcase className="w-4 h-4" />,
          data.opportunities.slice(0, 15).map((o) => <li key={o.id}>{o.title || o.name || o.id} <Badge variant="secondary">{o.status || "open"}</Badge></li>).concat(
            data.opportunities.length === 0 ? [<li key="none">No opportunities visible under your access.</li>] : []))}
        {section("Engagements / bids (live)", <Wallet className="w-4 h-4" />,
          data.engagements.slice(0, 15).map((e) => <li key={e.id}>{e.title || e.client_name || e.id} <Badge variant="secondary">{e.status || "quoted"}</Badge></li>).concat(
            data.engagements.length === 0 ? [<li key="none">No engagements visible under your access.</li>] : []))}
        {section("Clients (live)", <Users className="w-4 h-4" />,
          data.clients.slice(0, 15).map((c) => <li key={c.id}>{c.business_name || c.name || c.id} <Badge variant="secondary">{c.status || "lead"}</Badge></li>).concat(
            data.clients.length === 0 ? [<li key="none">No clients visible under your access.</li>] : []))}
        {section("Fleet roster / seats", <Bot className="w-4 h-4" />, ROSTER.map((r) => <li key={r}>{r} <Badge variant="outline">planned · disabled until settled demand</Badge></li>))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {section("Assignments", <Bot className="w-4 h-4" />, [
          <li key="a1">Scout → live demand + agency overflow (n8n/Make/public boards)</li>,
          <li key="a2">Qualifier → net-positive filter, premium pricing gate</li>,
          <li key="a3">Proposal → bids/offers, agreement-first deposit</li>,
          <li key="a4">Builder/QA → execute only after verified settlement</li>,
          <li key="a5">Scheduler → bookings, reminders, waitlist, ledger</li>,
          <li key="a6">Care → monitoring, fixes, monthly stack</li>,
          <li key="a7">Maintenance → webhook probes, production, balances, stale proposals</li>,
        ])}
        {section("Agreements / settlements / care", <Wallet className="w-4 h-4" />, [
          <li key="s1">Agreements: counted only in writing (reply agreed / signed scope)</li>,
          <li key="s2">Settlements: Stripe 71Ji USD + Strike BTC, webhook/provider-verified only</li>,
          <li key="s3">Care clients: $297/mo Core · $497/mo Plus · wholesale $150/mo</li>,
          <li key="s4">Revenue logged (live): ${paid.toLocaleString()}</li>,
          <li key="s5">Manager cut off top; agent/referral payout after settlement + acceptance</li>,
        ])}
        {section("Maintenance health", <Shield className="w-4 h-4" />, [
          <li key="m1">Production: Vercel READY check each autopilot cycle</li>,
          <li key="m2">Webhooks: unsigned probe must return 401, never 503</li>,
          <li key="m3">Balances/fees: Stripe + Strike watch, Revenue Recognition check</li>,
          <li key="m4">Pipeline: sync idempotent, stale proposals escalated &gt;7d</li>,
          <li key="m5">Security: RLS all tables, nexuscore sealed, secrets in Supabase only</li>,
        ])}
        {section("Operations doctrine", <Users className="w-4 h-4" />, [
          <li key="d1">One owner per lead — balance and tranquility among the bionics</li>,
          <li key="d2">No spam, respect rate limits, one thoughtful contact per business</li>,
          <li key="d3">Positive revenue only; no entry fees / commission-only</li>,
          <li key="d4">Direct + agency only; least accounts, least attack surface</li>,
          <li key="d5">Learn from every reply/rejection/settlement; scale what works</li>,
        ])}
      </div>

      {section("Gates / blockers", <Shield className="w-4 h-4" />, GATES.map((g) => <li key={g}>{g}</li>))}
    </div>
  );
}
