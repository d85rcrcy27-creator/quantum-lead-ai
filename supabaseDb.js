// db adapter: implements the interface the UI was built against
// (db.auth / db.entities / db.functions / db.integrations) on top of
// Supabase Auth + Postgres (public schema) + Edge Functions.
// Importing this module installs it as globalThis.__B44_DB__ so the
// existing pages pick it up without edits. The name is legacy; the
// backend is Supabase (shared Nexus core project).
import { supabase } from "./supabaseClient.js";

const ENTITY_TABLES = {
  Client: "clients",
  Engagement: "engagements",
  Opportunity: "opportunities",
  RevenueLog: "revenue_log",
  FundMovement: "payout_log",
  User: "profiles",
};

// Columns that exist on the mapped tables; unknown fields are dropped on
// write so legacy Base44-shaped payloads don't break inserts.
const TABLE_COLUMNS = {
  clients: ["business_name","contact_name","contact_email","industry","location","tech_maturity_score","status","contact_phone","data_quality_status","source_app","external_id"],
  opportunities: ["business_name","industry","location","tech_maturity_score","recommended_service","task_type","estimated_value","data_source","analysis_notes","execution_status","deliverables","quality_status","quality_notes","status","data_quality_status","source_app","external_id"],
  engagements: ["client_id","opportunity_id","client_name","service_type","scope","total_value","down_payment","final_payment","down_payment_status","final_payment_status","down_payment_source","down_payment_reference","down_payment_tx_hash","down_payment_network","down_payment_verified","final_payment_source","final_payment_reference","final_payment_tx_hash","final_payment_network","final_payment_verified","terms_accepted","status","stripe_invoice_id","stripe_invoice_url","stripe_customer_id","proposal_accepted","proposal_accepted_at","proposal_acceptance_token_hash","proposal_acceptance_expires_at","proposal_acceptance_source","proposal_sent_at","final_payment_checkout_session_id","final_payment_checkout_url","final_payment_requested_at","deliverable_released_at","contact_email","contact_phone","contract_email","data_quality_status","source_app","external_id"],
  revenue_log: ["engagement_id","client_name","amount","payment_type","stripe_reference","stripe_event_id","stripe_payment_intent_id","paid_at","data_quality_status","source_app","external_id"],
  payout_log: ["amount","currency","stripe_payout_id","status","failure_reason","notes","source_system","source_record_id","provider","provider_reference","provider_status","destination_type","destination_reference","asset","network","fee_amount","fee_currency","idempotency_key","metadata","submitted_at","settled_at","correlation_id","amount_decimal"],
  profiles: ["email","full_name","role"],
};

const SORT_COLUMNS = {
  created_date: "created_at",
  updated_date: "updated_at",
  created_at: "created_at",
  updated_at: "updated_at",
};

function normalizeRow(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    created_date: row.created_at ?? row.created_date,
    updated_date: row.updated_at ?? row.updated_date,
    created_by_id: row.created_by ?? row.created_by_id,
  };
}

function applyFilter(query, filter) {
  if (!filter || typeof filter !== "object") return query;
  for (const [key, value] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(value)) {
      const parts = value.flatMap((cond) =>
        Object.entries(cond).map(([k, v]) => `${SORT_COLUMNS[k] || k}.eq.${v}`)
      );
      if (parts.length) query = query.or(parts.join(","));
    } else if (value !== undefined && value !== null) {
      query = query.eq(SORT_COLUMNS[key] || key, value);
    }
  }
  return query;
}

function applySort(query, sort) {
  if (!sort || typeof sort !== "string") return query;
  const desc = sort.startsWith("-");
  const col = SORT_COLUMNS[sort.replace(/^-/, "")] || sort.replace(/^-/, "");
  return query.order(col, { ascending: !desc });
}

function pickColumns(table, data) {
  const allowed = TABLE_COLUMNS[table];
  if (!allowed || !data) return data;
  const out = {};
  for (const key of allowed) if (data[key] !== undefined) out[key] = data[key];
  return out;
}

function entityApi(entityName) {
  const table = ENTITY_TABLES[entityName];
  if (!table) {
    const missing = async () => {
      throw new Error(`Unknown entity "${entityName}" has no Supabase table mapping.`);
    };
    return { list: missing, filter: missing, get: missing, create: missing, update: missing, delete: missing, count: missing, subscribe: () => () => {} };
  }
  return {
    async list(sort, limit) {
      let q = supabase.from(table).select("*");
      q = applySort(q, sort);
      if (limit) q = q.limit(limit);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []).map(normalizeRow);
    },
    async filter(filter, options = {}) {
      const sort = typeof options === "string" ? options : options.sort;
      const limit = typeof options === "object" ? options.limit : undefined;
      let q = applyFilter(supabase.from(table).select("*"), filter);
      q = applySort(q, sort);
      if (limit) q = q.limit(limit);
      const { data, error } = await q;
      if (error) throw error;
      const items = (data || []).map(normalizeRow);
      items.items = items;
      return items;
    },
    async get(id) {
      const { data, error } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return normalizeRow(data);
    },
    async create(data) {
      const { data: row, error } = await supabase
        .from(table)
        .insert(pickColumns(table, data))
        .select()
        .single();
      if (error) throw error;
      return normalizeRow(row);
    },
    async update(id, data) {
      const { data: row, error } = await supabase
        .from(table)
        .update(pickColumns(table, data))
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return normalizeRow(row);
    },
    async delete(id) {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
      return { id };
    },
    async count(filter) {
      let q = supabase.from(table).select("*", { count: "exact", head: true });
      q = applyFilter(q, filter);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    },
    subscribe(callback) {
      const channel = supabase
        .channel(`public-${table}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table }, (payload) => {
          try { callback(payload); } catch { /* subscriber errors are non-fatal */ }
        })
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    },
  };
}

async function currentProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  return {
    id: user.id,
    email: user.email,
    full_name: profile?.full_name ?? user.user_metadata?.full_name ?? null,
    role: profile?.role ?? "user",
    created_date: user.created_at,
  };
}

// Edge Functions that already exist in the Supabase project.
const EDGE_FUNCTIONS = {
  scoutOpportunities: "opportunity-intake",
  strikeLightningPay: "strike-lightning-pay",
  opportunityIntake: "opportunity-intake",
  createCheckoutSession: { slug: "stripe-checkout", action: "create" },
  verifyCheckoutSession: { slug: "stripe-checkout", action: "verify" },
  stripeDiagnostics: { slug: "stripe-checkout", action: "diagnostics" },
  createStrikeInvoice: { slug: "strike-invoice" },
  syncStripeWallet: "sync-stripe-wallet",
};

// Backend functions not yet ported off Base44/Deno. Fail loudly instead
// of faking success, so payment state is never silently wrong.
const UNPORTED_FUNCTIONS = new Set([
  "reconcileLegacyPayments",
  "negotiateProposal",
  "proposalAccept",
  "rejectOpportunity",
  "runApprovedJob",
  "runAutoPipeline",
  "sendFollowUp",
]);

export const db = {
  auth: {
    async isAuthenticated() {
      const { data } = await supabase.auth.getSession();
      return Boolean(data.session);
    },
    async me() {
      return currentProfile();
    },
    async loginViaEmailPassword(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data;
    },
    async register({ email, password }) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      return data;
    },
    async verifyOtp({ email, otpCode }) {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otpCode,
        type: "signup",
      });
      if (error) throw error;
      return { ...data, access_token: data.session?.access_token };
    },
    async resendOtp(email) {
      const { data, error } = await supabase.auth.resend({ type: "signup", email });
      if (error) throw error;
      return data;
    },
    async resetPasswordRequest(email) {
      const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      return data;
    },
    async resetPassword({ newPassword }) {
      // Supabase recovery links establish a session via the URL hash
      // (detectSessionInUrl), then updateUser sets the new password.
      const { data, error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return data;
    },
    async loginWithProvider(provider, returnTo) {
      const redirectTo = returnTo
        ? new URL(returnTo, window.location.origin).href
        : window.location.origin;
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (error) throw error;
      return data;
    },
    setToken() {
      // Supabase manages its own session storage; nothing to persist here.
    },
    async logout(redirectUrl) {
      await supabase.auth.signOut();
      if (redirectUrl) window.location.href = "/login";
    },
    redirectToLogin() {
      window.location.href = "/login";
    },
  },
  entities: new Proxy(
    {},
    { get: (_target, prop) => entityApi(String(prop)) }
  ),
  functions: {
    async invoke(name, payload = {}) {
      const target = EDGE_FUNCTIONS[name];
      const slug = typeof target === "string" ? target : target?.slug;
      if (!slug) {
        const err = new Error(
          UNPORTED_FUNCTIONS.has(name)
            ? `"${name}" has not been ported to Supabase/Vercel yet.`
            : `Unknown backend function "${name}".`
        );
        err.code = "FUNCTION_NOT_PORTED";
        throw err;
      }
      const body = target?.action ? { action: target.action, ...payload } : payload;
      const { data, error } = await supabase.functions.invoke(slug, { body });
      if (error) {
        // FunctionsHttpError hides status/body; unwrap so the UI can show
        // the real reason (403 owner gate, 503 missing Stripe secret, ...)
        // instead of "Edge Function returned a non-2xx status code".
        const enriched = new Error(error.message || "Backend function failed.");
        enriched.status = error.context?.status;
        try {
          const payload = await error.context?.clone?.().json();
          if (payload?.error) enriched.code = payload.error;
          if (payload?.message) enriched.serverMessage = payload.message;
        } catch { /* body was not JSON */ }
        throw enriched;
      }
      if (data?.error) {
        const err = new Error(data.message || data.error);
        err.code = data.error;
        err.serverMessage = data.message;
        throw err;
      }
      return { data };
    },
  },
  integrations: {
    Core: {
      async UploadFile({ file }) {
        const path = `${Date.now()}-${file.name}`;
        const { error } = await supabase.storage.from("uploads").upload(path, file);
        if (error) throw error;
        const { data } = supabase.storage.from("uploads").getPublicUrl(path);
        return { file_url: data.publicUrl };
      },
    },
  },
};

globalThis.__B44_DB__ = db;

export default db;
