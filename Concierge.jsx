const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

// @ts-nocheck
import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

import { useAuth } from "@/lib/AuthContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Bot, Send, Sparkles, RefreshCw, Loader2, User, ShieldCheck } from "lucide-react";

const AGENT_NAME = "quantumlead_concierge";

export default function Concierge() {
  const { user } = useAuth();
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  const loadConversation = useCallback(async (newConversation = false) => {
    setLoading(true);
    setError("");
    try {
      let current = null;
      if (!newConversation) {
        const items = await db.agents.listConversations({
          q: { agent_name: AGENT_NAME },
          sort: "-created_date",
          limit: 10,
        });
        if (items.length) current = await db.agents.getConversation(items[0].id);
      }
      if (!current) {
        current = await db.agents.createConversation({
          agent_name: AGENT_NAME,
          metadata: { name: "QuantumLead Concierge", description: "Fast-response billing and operations assistant" },
        });
      }
      setConversation(current);
      setMessages(current.messages || []);
    } catch (e) {
      setError(e?.message || "The concierge could not start.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") loadConversation();
  }, [user?.role, loadConversation]);

  useEffect(() => {
    if (!conversation?.id) return undefined;
    const unsubscribe = db.agents.subscribeToConversation(conversation.id, (data) => {
      setMessages(data?.messages || []);
    });
    return () => unsubscribe?.();
  }, [conversation?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = async (content = input) => {
    const message = String(content || "").trim();
    if (!message || !conversation || sending) return;
    setSending(true);
    setError("");
    setInput("");
    try {
      await db.agents.addMessage(conversation, { role: "user", content: message });
      const refreshed = await db.agents.getConversation(conversation.id);
      setConversation(refreshed);
      setMessages(refreshed.messages || []);
    } catch (e) {
      setError(e?.message || "The concierge could not complete that request.");
      setInput(message);
    } finally {
      setSending(false);
    }
  };

  if (user?.role !== "admin") {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <Card className="p-6 text-center space-y-2">
          <ShieldCheck className="h-8 w-8 mx-auto text-muted-foreground" />
          <h1 className="font-semibold text-lg">Operator access required</h1>
          <p className="text-sm text-muted-foreground">QuantumLead Concierge is available to the app administrator only.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-3 py-5 sm:px-4 sm:py-8 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-heading font-bold">QuantumLead Concierge</h1>
            <Badge variant="secondary">Operator agent</Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">Fast billing triage, customer follow-through, and safe workflow execution.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => loadConversation(true)} disabled={loading || sending}>
          <RefreshCw className="h-4 w-4 mr-2" /> New chat
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <Button variant="outline" className="justify-start min-h-11" disabled={loading || sending} onClick={() => sendMessage("Run a read-only live Stripe health check. Confirm the receiving account identity, webhook endpoints, and actual paid sessions for this app.")}>
          <ShieldCheck className="h-4 w-4 mr-2" /> Check Stripe
        </Button>
        <Button variant="outline" className="justify-start min-h-11" disabled={loading || sending} onClick={() => sendMessage("Safely reconcile legacy Stripe payments. Verify every payment directly with Stripe and do not mark anything paid unless all customer and amount checks pass.")}>
          <RefreshCw className="h-4 w-4 mr-2" /> Reconcile payments
        </Button>
        <Button variant="outline" className="justify-start min-h-11" disabled={loading || sending} onClick={() => sendMessage("Run the approved QuantumLead pipeline. Do not create any charge or subscription without the customer's explicit acceptance and required payment authorization.")}>
          <Bot className="h-4 w-4 mr-2" /> Run safe pipeline
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <div className="rounded-full bg-primary/10 p-2"><Bot className="h-4 w-4 text-primary" /></div>
          <div className="min-w-0">
            <p className="font-semibold text-sm">QuantumLead Concierge</p>
            <p className="text-xs text-muted-foreground">Ready to diagnose and move the next task forward</p>
          </div>
          <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Ready</div>
        </div>

        <div className="h-[52vh] min-h-[320px] max-h-[620px] overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground"><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Starting concierge…</div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-12 text-center space-y-3">
              <div className="rounded-full bg-primary/10 p-4 w-fit mx-auto"><Sparkles className="h-7 w-7 text-primary" /></div>
              <h2 className="font-semibold text-lg">What needs attention?</h2>
              <p className="text-sm text-muted-foreground">Ask for a payment check, customer follow-up, reconciliation, or a safe pipeline run. The concierge will verify before it reports success.</p>
            </div>
          ) : messages.map((message, index) => (
            <div key={message.id || index} className={message.role === "user" ? "flex justify-end gap-2" : "flex justify-start gap-2"}>
              {message.role !== "user" && <div className="rounded-full bg-primary/10 p-2 h-fit"><Bot className="h-4 w-4 text-primary" /></div>}
              <div className={message.role === "user" ? "max-w-[88%] rounded-2xl rounded-br-sm bg-primary text-primary-foreground px-4 py-3 text-sm whitespace-pre-wrap" : "max-w-[88%] rounded-2xl rounded-bl-sm bg-muted px-4 py-3 text-sm"}>
                {message.role === "user" ? message.content : <ReactMarkdown className="prose prose-sm dark:prose-invert max-w-none">{message.content || ""}</ReactMarkdown>}
                {message.tool_calls?.length > 0 && (
                  <div className="mt-3 border-t border-border/60 pt-2 space-y-1">
                    {message.tool_calls.map((call, i) => (
                      <p key={call.id || i} className="text-xs text-muted-foreground">{call.display_projection?.label || call.name} · {call.status || "processing"}</p>
                    ))}
                  </div>
                )}
              </div>
              {message.role === "user" && <div className="rounded-full bg-muted p-2 h-fit"><User className="h-4 w-4" /></div>}
            </div>
          ))}
          {sending && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Concierge is working…</div>}
          <div ref={endRef} />
        </div>

        {error && <div className="mx-4 mb-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</div>}

        <div className="border-t p-3 sm:p-4 space-y-2">
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }}
            placeholder="Ask QuantumLead to diagnose or execute the next safe action…"
            className="min-h-[88px] resize-none"
            disabled={loading || sending || !conversation}
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">Customer charges require explicit customer acceptance and provider authorization.</p>
            <Button onClick={() => sendMessage()} disabled={!input.trim() || loading || sending || !conversation} className="min-h-10">
              {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
              Send
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
