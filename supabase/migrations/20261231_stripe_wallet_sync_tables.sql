create table if not exists public.stripe_wallet_movements (
  id uuid primary key default gen_random_uuid(),
  stripe_transaction_id text not null unique,
  owner_id uuid references auth.users(id) on delete set null,
  direction text not null check (direction in ('in','out')),
  type text not null,
  amount_cents bigint not null,
  fee_cents bigint not null default 0,
  net_cents bigint not null,
  currency text not null default 'USD',
  status text not null,
  from_label text,
  to_label text,
  reference text,
  occurred_at timestamptz,
  available_on timestamptz,
  livemode boolean not null default true,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table if not exists public.stripe_wallet_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  available_cents bigint not null,
  pending_cents bigint not null,
  currency text not null default 'USD',
  livemode boolean not null default true,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.stripe_wallet_movements enable row level security;
alter table public.stripe_wallet_snapshots enable row level security;
drop policy if exists stripe_wallet_movements_owner_or_admin_read on public.stripe_wallet_movements;
create policy stripe_wallet_movements_owner_or_admin_read on public.stripe_wallet_movements
  for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
drop policy if exists stripe_wallet_snapshots_owner_or_admin_read on public.stripe_wallet_snapshots;
create policy stripe_wallet_snapshots_owner_or_admin_read on public.stripe_wallet_snapshots
  for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
revoke all on public.stripe_wallet_movements from anon, authenticated;
revoke all on public.stripe_wallet_snapshots from anon, authenticated;
grant select on public.stripe_wallet_movements to authenticated;
grant select on public.stripe_wallet_snapshots to authenticated;
grant all on public.stripe_wallet_movements to service_role;
grant all on public.stripe_wallet_snapshots to service_role;
