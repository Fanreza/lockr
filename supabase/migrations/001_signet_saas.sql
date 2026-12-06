-- Signet SaaS Production Schema (Postgres + Row-Level Security)
-- Apply via Supabase CLI (`supabase db push`) or SQL Editor.

create extension if not exists pgcrypto;

-- 1. Developer Applications
create table if not exists public.signet_apps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  app_id text not null unique check (app_id ~ '^sig_(live|test)_[a-z0-9]{8,32}$'),
  secret_prefix text not null,
  secret_hash text not null,
  name text not null check (char_length(name) between 1 and 80),
  brand_color text not null default '#0c0d10' check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  plan text not null default 'developer' check (plan in ('developer', 'core', 'scale', 'enterprise')),
  login_methods jsonb not null default '{"passkey":true,"email":true,"wallet":true}'::jsonb,
  auto_wallet boolean not null default true,
  webhook_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_signet_apps_owner on public.signet_apps(owner_id);

-- 2. Wallet Policy Engine Rules
create table if not exists public.signet_policies (
  id uuid primary key default gen_random_uuid(),
  app_uuid uuid not null references public.signet_apps(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  policy_id text not null unique check (policy_id ~ '^pol_[a-z0-9_]{4,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  max_per_tx_ugnot bigint not null check (max_per_tx_ugnot >= 0),
  allowance_ugnot bigint not null check (allowance_ugnot >= 0),
  allowed_recipients text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_signet_policies_app on public.signet_policies(app_uuid);
create index if not exists idx_signet_policies_owner on public.signet_policies(owner_id);

-- 3. Scoped Agent & Server Wallet Keys
create table if not exists public.signet_agent_keys (
  id uuid primary key default gen_random_uuid(),
  app_uuid uuid not null references public.signet_apps(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  key_id text not null unique check (key_id ~ '^agt_[a-z0-9_]{4,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  policy_id text,
  allowance_ugnot bigint not null check (allowance_ugnot >= 0),
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now()
);

create index if not exists idx_signet_agent_keys_app on public.signet_agent_keys(app_uuid);

-- 4. Immutable Audit Logs (append-only: no UPDATE or DELETE allowed via RLS)
create table if not exists public.signet_audit_logs (
  id bigint generated always as identity primary key,
  app_uuid uuid not null references public.signet_apps(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (char_length(action) between 1 and 64),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_signet_audit_app on public.signet_audit_logs(app_uuid, created_at desc);

-- Updated-at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_signet_apps_updated on public.signet_apps;
create trigger trg_signet_apps_updated
before update on public.signet_apps
for each row execute function public.set_updated_at();

-- Strict Row-Level Security (fail-closed)
alter table public.signet_apps enable row level security;
alter table public.signet_policies enable row level security;
alter table public.signet_agent_keys enable row level security;
alter table public.signet_audit_logs enable row level security;

-- Apps policies
drop policy if exists "apps_owner_select" on public.signet_apps;
create policy "apps_owner_select" on public.signet_apps
  for select using (auth.uid() = owner_id);

drop policy if exists "apps_owner_insert" on public.signet_apps;
create policy "apps_owner_insert" on public.signet_apps
  for insert with check (auth.uid() = owner_id);

drop policy if exists "apps_owner_update" on public.signet_apps;
create policy "apps_owner_update" on public.signet_apps
  for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "apps_owner_delete" on public.signet_apps;
create policy "apps_owner_delete" on public.signet_apps
  for delete using (auth.uid() = owner_id);

-- Policies table RLS (must also match parent app owner)
drop policy if exists "policies_owner_all" on public.signet_policies;
create policy "policies_owner_all" on public.signet_policies
  for all
  using (
    auth.uid() = owner_id
    and exists (select 1 from public.signet_apps a where a.id = app_uuid and a.owner_id = auth.uid())
  )
  with check (
    auth.uid() = owner_id
    and exists (select 1 from public.signet_apps a where a.id = app_uuid and a.owner_id = auth.uid())
  );

-- Agent keys RLS
drop policy if exists "agent_keys_owner_all" on public.signet_agent_keys;
create policy "agent_keys_owner_all" on public.signet_agent_keys
  for all
  using (
    auth.uid() = owner_id
    and exists (select 1 from public.signet_apps a where a.id = app_uuid and a.owner_id = auth.uid())
  )
  with check (
    auth.uid() = owner_id
    and exists (select 1 from public.signet_apps a where a.id = app_uuid and a.owner_id = auth.uid())
  );

-- Audit logs: SELECT & INSERT only (immutable: no UPDATE/DELETE)
drop policy if exists "audit_owner_select" on public.signet_audit_logs;
create policy "audit_owner_select" on public.signet_audit_logs
  for select using (auth.uid() = owner_id);

drop policy if exists "audit_owner_insert" on public.signet_audit_logs;
create policy "audit_owner_insert" on public.signet_audit_logs
  for insert with check (
    auth.uid() = owner_id
    and exists (select 1 from public.signet_apps a where a.id = app_uuid and a.owner_id = auth.uid())
  );
