-- Provider-verified quarantine (2027-01-02)
--
-- Root cause fixed here: seed/demo, estimate, bot-sync, manual/admin and
-- "pending backend" ledger rows could carry paid/completed/settled/revenue
-- statuses with no provider evidence, and dashboards summed ledger rows.
--
-- Rules after this migration:
--   * Nothing is deleted. Legacy rows are classified by provenance and
--     quarantined; original claimed statuses are preserved in metadata.
--   * Only provenance_class = 'provider_verified' may count in money totals.
--   * payments.status = 'paid' requires Stripe/Strike provider evidence
--     (provider_payment_id + paid_at + settlement_evidence.verified_via).
--   * revenue_log rows can only be created from a matching provider-verified
--     payment (webhooks insert payments first, then revenue_log), which
--     disables bot/seed/manual revenue creation.
--   * An engagement leg can only become paid/verified when a matching
--     provider-verified payment exists for that engagement + leg.
--   * payout_log.status = 'paid' requires provider reference + settled_at
--     + settlement evidence.
--   * anon/authenticated lose direct write access to the money tables;
--     service-role webhook functions remain the only writers.

begin;

-- ---------------------------------------------------------------- columns
alter table public.payments
  add column if not exists provenance_class text not null default 'reconciliation_required';
alter table public.revenue_log
  add column if not exists provenance_class text not null default 'reconciliation_required',
  add column if not exists payment_source text,
  add column if not exists source_validated boolean not null default false,
  add column if not exists source_validated_at timestamptz,
  add column if not exists strike_invoice_id text,
  add column if not exists lightning_payment_hash text,
  add column if not exists settlement_evidence jsonb;
alter table public.payout_log
  add column if not exists provenance_class text not null default 'reconciliation_required';
alter table public.engagements
  add column if not exists provenance_class text not null default 'reconciliation_required';

do $$
declare t text;
begin
  foreach t in array array['payments','revenue_log','payout_log','engagements'] loop
    if not exists (
      select 1 from pg_constraint
      where conname = t || '_provenance_class_check'
        and conrelid = ('public.' || t)::regclass
    ) then
      execute format(
        'alter table public.%I add constraint %I check (provenance_class in '
        || '(''seed_demo'',''estimate_discovered'',''quoted'',''manual_admin'','
        || '''pending_backend_stub'',''provider_verified'',''reconciliation_required''))',
        t, t || '_provenance_class_check');
    end if;
  end loop;
end $$;

-- ------------------------------------------------- classify legacy payments
-- Provider-verified only with real settlement evidence from a webhook.
update public.payments set provenance_class = 'provider_verified'
where status = 'paid'
  and provider in ('stripe','strike')
  and nullif(btrim(coalesce(provider_payment_id,'')),'') is not null
  and paid_at is not null
  and coalesce(settlement_evidence->>'verified_via','')
      in ('stripe_checkout_session','stripe_invoice_paid','strike_invoice_paid');

update public.payments set provenance_class = 'seed_demo'
where provenance_class = 'reconciliation_required'
  and (coalesce(source_system,'') ~* '(seed|demo|synthetic|sample|placeholder)'
       or coalesce(metadata->>'provenance','') ~* '(seed|demo|synthetic)');

update public.payments set provenance_class = 'manual_admin'
where provenance_class = 'reconciliation_required'
  and (provider = 'legacy_unverified' or payment_method = 'legacy_import');

update public.payments set provenance_class = 'pending_backend_stub'
where provenance_class = 'reconciliation_required' and status = 'pending';

-- Quarantine claimed-paid rows without evidence: preserve the claim in
-- metadata, stop presenting them as paid. Evidence rows are untouched.
update public.payments
set metadata = coalesce(metadata,'{}'::jsonb)
               || jsonb_build_object('quarantined_claimed_status', status,
                                     'quarantined_at', now(),
                                     'quarantine_reason', 'paid_without_provider_evidence'),
    status = 'reconciliation_required'
where status = 'paid' and provenance_class <> 'provider_verified';

-- ------------------------------------------------ classify legacy payout_log
update public.payout_log set provenance_class = 'provider_verified'
where status = 'paid'
  and nullif(btrim(coalesce(provider_reference, stripe_payout_id,'')),'') is not null
  and settled_at is not null
  and settlement_evidence is not null;

update public.payout_log
set metadata = coalesce(metadata,'{}'::jsonb)
               || jsonb_build_object('quarantined_claimed_status', status,
                                     'quarantined_at', now(),
                                     'quarantine_reason', 'paid_without_provider_evidence'),
    status = 'reconciliation_required'
where status = 'paid' and provenance_class <> 'provider_verified';

-- ----------------------------------------------- classify legacy revenue_log
-- Verified only when a provider-verified payment matches by external id
-- (stripe:<id> / strike:<id>) or by Stripe reference.
update public.revenue_log r
set provenance_class = 'provider_verified',
    payment_source = case p.provider when 'stripe' then 'Stripe' else 'Strike' end,
    source_validated = true,
    source_validated_at = coalesce(r.source_validated_at, p.paid_at),
    strike_invoice_id = case when p.provider = 'strike'
                             then coalesce(r.strike_invoice_id, p.provider_payment_id)
                             else r.strike_invoice_id end,
    settlement_evidence = coalesce(r.settlement_evidence, p.settlement_evidence),
    data_quality_status = 'verified'
from public.payments p
where p.provenance_class = 'provider_verified'
  and (r.external_id in ('stripe:' || p.provider_payment_id,
                         'strike:' || p.provider_payment_id)
       or (p.provider = 'stripe' and r.stripe_reference = p.provider_payment_id));

-- Everything else stays quarantined and must not claim verified quality.
update public.revenue_log
set source_validated = false,
    data_quality_status = case when data_quality_status = 'verified'
                               then 'needs_review' else data_quality_status end
where provenance_class <> 'provider_verified';

-- ---------------------------------------------- classify legacy engagements
-- A leg keeps paid/verified only with a matching provider-verified payment
-- (webhooks record source_record_id = '<engagement_id>:<leg>').
update public.engagements e
set down_payment_status = 'unpaid', down_payment_verified = false
where (e.down_payment_status = 'paid' or e.down_payment_verified)
  and not exists (select 1 from public.payments p
                  where p.provenance_class = 'provider_verified'
                    and p.source_record_id = e.id::text || ':down_payment');

update public.engagements e
set final_payment_status = 'unpaid', final_payment_verified = false
where (e.final_payment_status = 'paid' or e.final_payment_verified)
  and not exists (select 1 from public.payments p
                  where p.provenance_class = 'provider_verified'
                    and p.source_record_id = e.id::text || ':final_payment');

update public.engagements
set status = 'quoted', provenance_class = 'quoted'
where status in ('paid_in_full','down_payment_received')
  and not coalesce(down_payment_verified,false)
  and not coalesce(final_payment_verified,false);

update public.engagements e set provenance_class = 'provider_verified'
where exists (select 1 from public.payments p
              where p.provenance_class = 'provider_verified'
                and p.source_record_id like e.id::text || ':%');

update public.engagements set provenance_class = 'quoted'
where provenance_class = 'reconciliation_required' and status = 'quoted';

-- ------------------------------------------------------------- enforcement
create or replace function public.enforce_payment_evidence() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'paid' then
    if new.provider not in ('stripe','strike')
       or nullif(btrim(coalesce(new.provider_payment_id,'')),'') is null
       or new.paid_at is null
       or coalesce(new.settlement_evidence->>'verified_via','')
          not in ('stripe_checkout_session','stripe_invoice_paid','strike_invoice_paid') then
      raise exception 'paid requires provider evidence (provider, provider_payment_id, paid_at, settlement_evidence.verified_via)';
    end if;
    new.provenance_class := 'provider_verified';
  elsif new.provenance_class = 'provider_verified' then
    raise exception 'provider_verified provenance requires status paid with provider evidence';
  end if;
  return new;
end $$;

drop trigger if exists payments_evidence_gate on public.payments;
create trigger payments_evidence_gate
  before insert or update on public.payments
  for each row execute function public.enforce_payment_evidence();

create or replace function public.enforce_revenue_evidence() returns trigger
language plpgsql set search_path = public as $$
declare p public.payments%rowtype;
begin
  -- Quarantined legacy rows may still be annotated; they just can never
  -- become verified/totalled without a matching provider payment.
  if tg_op = 'UPDATE'
     and new.provenance_class <> 'provider_verified'
     and not coalesce(new.source_validated,false) then
    return new;
  end if;
  select * into p from public.payments
  where provenance_class = 'provider_verified' and status = 'paid'
    and (new.external_id in ('stripe:' || provider_payment_id,
                             'strike:' || provider_payment_id)
         or (provider = 'stripe' and new.stripe_reference = provider_payment_id)
         or (provider = 'strike' and new.strike_invoice_id = provider_payment_id))
  limit 1;
  if not found then
    raise exception 'revenue_log requires a matching provider-verified payment; bot/seed/manual revenue is disabled';
  end if;
  new.provenance_class := 'provider_verified';
  new.payment_source := case p.provider when 'stripe' then 'Stripe' else 'Strike' end;
  new.source_validated := true;
  new.source_validated_at := coalesce(new.source_validated_at, p.paid_at);
  new.settlement_evidence := coalesce(new.settlement_evidence, p.settlement_evidence);
  new.data_quality_status := 'verified';
  return new;
end $$;

drop trigger if exists revenue_log_evidence_gate on public.revenue_log;
create trigger revenue_log_evidence_gate
  before insert or update on public.revenue_log
  for each row execute function public.enforce_revenue_evidence();

create or replace function public.enforce_engagement_leg_evidence() returns trigger
language plpgsql set search_path = public as $$
declare leg text;
begin
  foreach leg in array array['down_payment','final_payment'] loop
    if (case leg when 'down_payment'
          then new.down_payment_status = 'paid' or coalesce(new.down_payment_verified,false)
          else new.final_payment_status = 'paid' or coalesce(new.final_payment_verified,false) end)
       and not exists (select 1 from public.payments p
                       where p.provenance_class = 'provider_verified'
                         and p.status = 'paid'
                         and p.source_record_id = new.id::text || ':' || leg) then
      raise exception 'engagement % leg cannot be paid/verified without a provider-verified payment', leg;
    end if;
  end loop;
  if new.status = 'paid_in_full'
     and not ((coalesce(new.down_payment_verified,false) or coalesce(new.down_payment,0) <= 0)
              and (coalesce(new.final_payment_verified,false) or coalesce(new.final_payment,0) <= 0)) then
    raise exception 'paid_in_full requires every nonzero leg provider-verified';
  end if;
  return new;
end $$;

drop trigger if exists engagements_leg_evidence_gate on public.engagements;
create trigger engagements_leg_evidence_gate
  before insert or update on public.engagements
  for each row execute function public.enforce_engagement_leg_evidence();

create or replace function public.enforce_payout_evidence() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'paid' then
    if nullif(btrim(coalesce(new.provider_reference, new.stripe_payout_id,'')),'') is null
       or new.settled_at is null
       or new.settlement_evidence is null then
      raise exception 'payout paid requires provider reference, settled_at and settlement evidence';
    end if;
    new.provenance_class := 'provider_verified';
  elsif new.provenance_class = 'provider_verified' then
    raise exception 'provider_verified provenance requires status paid with provider evidence';
  end if;
  return new;
end $$;

drop trigger if exists payout_log_evidence_gate on public.payout_log;
create trigger payout_log_evidence_gate
  before insert or update on public.payout_log
  for each row execute function public.enforce_payout_evidence();

-- ------------------------------------------- totals: provider-verified only
create or replace view public.provider_verified_revenue_totals as
select payment_source,
       count(*) as payments,
       coalesce(sum(amount),0) as total_amount
from public.revenue_log
where provenance_class = 'provider_verified' and source_validated
group by payment_source;

create or replace view public.money_quarantine_summary as
select 'payments' as table_name, provenance_class, status, count(*) as records
from public.payments group by provenance_class, status
union all
select 'revenue_log', provenance_class, data_quality_status, count(*)
from public.revenue_log group by provenance_class, data_quality_status
union all
select 'payout_log', provenance_class, status, count(*)
from public.payout_log group by provenance_class, status
union all
select 'engagements', provenance_class, status, count(*)
from public.engagements group by provenance_class, status;

revoke all on public.provider_verified_revenue_totals from public, anon, authenticated;
revoke all on public.money_quarantine_summary from public, anon, authenticated;
grant select on public.provider_verified_revenue_totals to service_role;
grant select on public.money_quarantine_summary to service_role;

-- Dashboard revenue_logged must never sum quarantined ledger rows again.
create or replace view public.opportunity_payment_dashboard as
select o.id opportunity_id, o.title, o.source, o.source_url, o.status opportunity_status,
       o.estimated_value, o.currency,
       e.id engagement_id, e.status engagement_status, e.total_value,
       e.down_payment, e.down_payment_status, e.down_payment_verified,
       e.final_payment, e.final_payment_status, e.final_payment_verified,
       e.payment_rail,
       (case when e.down_payment_verified then e.down_payment else 0 end
      + case when e.final_payment_verified then e.final_payment else 0 end) paid_total,
       coalesce((select sum(r.amount) from public.revenue_log r
                 where r.engagement_id = e.id
                   and r.provenance_class = 'provider_verified'
                   and r.source_validated),0) revenue_logged
from nexuscore.opportunity_pipeline o
left join public.engagements e on e.source_app='nexuscore' and e.external_id=o.id::text;
revoke all on public.opportunity_payment_dashboard from public, anon, authenticated;
grant select on public.opportunity_payment_dashboard to service_role;

-- ------------------------------------------------- disable client-side writes
-- Money tables are written only by service-role webhook functions.
revoke insert, update, delete on public.payments from public, anon, authenticated;
revoke insert, update, delete on public.revenue_log from public, anon, authenticated;
revoke insert, update, delete on public.payout_log from public, anon, authenticated;

commit;
