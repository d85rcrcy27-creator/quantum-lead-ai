-- Run after 20270102120500_provider_verified_quarantine.sql.
-- Everything runs in a transaction and rolls back; no evidence is deleted.
begin;

do $$
begin
  -- 1. Paid without provider evidence must fail.
  begin
    insert into public.payments (provider, provider_payment_id, amount, currency, status, paid_at)
    values ('stripe', 'pi_fake123', 100, 'USD', 'paid', now());
    raise exception 'FAIL: paid without settlement evidence was accepted';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- 2. Bot/seed/manual revenue without a verified payment must fail.
  begin
    insert into public.revenue_log (client_name, amount, payment_type, external_id)
    values ('Bot Sync', 500, 'down_payment', 'bot:fake');
    raise exception 'FAIL: unverified revenue_log was accepted';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;

  -- 3. Payout paid without provider proof must fail.
  begin
    insert into public.payout_log (amount, currency, status)
    values (100, 'USD', 'paid');
    raise exception 'FAIL: payout paid without evidence was accepted';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
end $$;

-- 4. A real webhook-shaped payment + revenue row is accepted and totalled.
insert into public.payments
  (provider, provider_payment_id, amount, currency, status, paid_at,
   settlement_evidence, source_record_id)
values ('stripe', 'pi_test_verified', 750, 'USD', 'paid', now(),
        '{"verified_via":"stripe_checkout_session","session_id":"cs_test"}'::jsonb,
        'test-engagement:down_payment');

insert into public.revenue_log
  (client_name, amount, payment_type, stripe_reference, external_id, paid_at)
values ('Test Client', 750, 'down_payment', 'pi_test_verified',
        'stripe:pi_test_verified', now());

do $$
declare total numeric;
begin
  select coalesce(sum(total_amount),0) into total
  from public.provider_verified_revenue_totals;
  if total < 750 then
    raise exception 'FAIL: provider-verified total % does not include verified 750', total;
  end if;
  if exists (select 1 from public.revenue_log
             where provenance_class <> 'provider_verified'
               and source_validated) then
    raise exception 'FAIL: quarantined revenue row is source_validated';
  end if;
end $$;

rollback;
