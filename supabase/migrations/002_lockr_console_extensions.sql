-- Lockr Console Extensions: Allowed Origins, Webhooks, Gas Sponsorship Policy, & Per-App Accounts
alter table if exists public.signet_apps
  add column if not exists allowed_origins jsonb not null default '[]'::jsonb,
  add column if not exists webhooks jsonb not null default '[]'::jsonb,
  add column if not exists gas_policy jsonb not null default '{"enabled":true,"mode":"app_pays","dailyCapGnot":10}'::jsonb,
  add column if not exists account_ids jsonb not null default '[]'::jsonb;
