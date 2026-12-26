-- Opportunity -> engagement -> payment pipeline (idempotent, inbound-only)
alter table public.engagements add column if not exists currency text not null default 'USD';
alter table public.engagements add column if not exists payment_rail text;
create unique index if not exists engagements_source_external_uidx
  on public.engagements(source_app, external_id) where external_id is not null;

create or replace function public.sync_opportunity_engagements(p_include_priced_discovered boolean default true)
returns table(opportunity_id uuid, engagement_id uuid, action text)
language plpgsql security definer set search_path = public, nexuscore as $$
declare v_owner uuid;
begin
  select id into v_owner from public.profiles where email='elohmeloy@gmail.com' limit 1;
  if v_owner is null then select id into v_owner from public.profiles order by created_at limit 1; end if;
  if v_owner is null then raise exception 'no profile owner for engagements'; end if;
  return query
  with eligible as (
    select o.* from nexuscore.opportunity_pipeline o
    where o.status in ('proposal_prepared','accepted','won','proposal_accepted')
       or (p_include_priced_discovered and o.status='discovered' and coalesce(o.estimated_value,0) > 0)
  ), ins as (
    insert into public.engagements
      (client_name, service_type, scope, total_value, down_payment, final_payment,
       down_payment_status, final_payment_status, status, created_by, source_app,
       external_id, data_quality_status, currency, payment_rail)
    select coalesce(nullif(e.source,''),'Opportunity pipeline'), e.title,
           coalesce(e.description,'') || E'\nSource: ' || coalesce(e.source_url,''),
           coalesce(e.estimated_value,0), coalesce(e.estimated_value,0)/2, coalesce(e.estimated_value,0)/2,
           'unpaid','unpaid','quoted', v_owner, 'nexuscore', e.id::text, 'needs_review',
           coalesce(e.currency,'USD'),
           case when upper(coalesce(e.currency,'USD'))='BTC' then 'strike' else 'stripe' end
    from eligible e
    on conflict (source_app, external_id) where external_id is not null do nothing
    returning id, external_id
  )
  select e.id,
         coalesce(i.id, x.id),
         case when i.id is not null then 'created' else 'existing' end
  from eligible e
  left join ins i on i.external_id = e.id::text
  left join public.engagements x on x.source_app='nexuscore' and x.external_id=e.id::text;
end $$;
revoke all on function public.sync_opportunity_engagements(boolean) from public, anon, authenticated;
grant execute on function public.sync_opportunity_engagements(boolean) to service_role;

create or replace function public.sync_opportunity_paid_status() returns trigger
language plpgsql security definer set search_path = public, nexuscore as $$
begin
  if new.source_app='nexuscore' and new.external_id is not null
     and new.status='paid_in_full' and coalesce(old.status,'') <> 'paid_in_full' then
    update nexuscore.opportunity_pipeline
       set status='paid', updated_at=now()
     where id::text = new.external_id;
  end if;
  return new;
end $$;
drop trigger if exists engagements_opportunity_paid on public.engagements;
create trigger engagements_opportunity_paid after update of status on public.engagements
  for each row execute function public.sync_opportunity_paid_status();

create or replace view public.opportunity_payment_dashboard as
select o.id opportunity_id, o.title, o.source, o.source_url, o.status opportunity_status,
       o.estimated_value, o.currency,
       e.id engagement_id, e.status engagement_status, e.total_value,
       e.down_payment, e.down_payment_status, e.down_payment_verified,
       e.final_payment, e.final_payment_status, e.final_payment_verified,
       e.payment_rail,
       (case when e.down_payment_verified then e.down_payment else 0 end
      + case when e.final_payment_verified then e.final_payment else 0 end) paid_total,
       coalesce((select sum(r.amount) from public.revenue_log r where r.engagement_id=e.id),0) revenue_logged
from nexuscore.opportunity_pipeline o
left join public.engagements e on e.source_app='nexuscore' and e.external_id=o.id::text;
revoke all on public.opportunity_payment_dashboard from public, anon, authenticated;
grant select on public.opportunity_payment_dashboard to service_role;

create or replace function public.opportunity_pipeline_report()
returns jsonb language sql security definer set search_path = public, nexuscore as $$
  select jsonb_build_object(
    'opportunities', (select count(*) from nexuscore.opportunity_pipeline),
    'pipeline_value_by_currency', coalesce((select jsonb_object_agg(currency,total) from
        (select currency,sum(estimated_value) total from nexuscore.opportunity_pipeline group by currency) s),'{}'::jsonb),
    'engagements', (select count(*) from public.engagements where source_app='nexuscore'),
    'quoted_value', (select coalesce(sum(total_value),0) from public.engagements where source_app='nexuscore'),
    'paid_total', (select coalesce(sum(paid_total),0) from public.opportunity_payment_dashboard),
    'paid_in_full', (select count(*) from public.engagements where source_app='nexuscore' and status='paid_in_full'),
    'by_opportunity_status', coalesce((select jsonb_object_agg(status,c) from
        (select status,count(*) c from nexuscore.opportunity_pipeline group by status) s),'{}'::jsonb),
    'generated_at', now());
$$;
revoke all on function public.opportunity_pipeline_report() from public, anon, authenticated;
grant execute on function public.opportunity_pipeline_report() to service_role;
