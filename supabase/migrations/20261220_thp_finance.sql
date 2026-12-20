-- THP Finance — documentatie van het live schema op het THP-project
-- (jspsfhpuxuqzimhobhfv). De tabellen bestaan al; dit bestand is ter referentie.
-- RLS: authenticated, auth.uid() = user_id.

create table if not exists public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  type text not null default 'betaal',
  scope text not null default 'prive',
  balance numeric not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.finance_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null,
  scope text not null default 'prive',
  amount numeric not null,
  category text not null,
  description text not null,
  date date not null default current_date,
  recurring text not null default 'eenmalig',
  vat_rate numeric not null default 0,
  account_id uuid references public.finance_accounts (id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.finance_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null,
  scope text not null default 'prive',
  monthly_limit numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.finance_recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  type text not null default 'uitgave',
  scope text not null default 'prive',
  category text not null,
  amount numeric not null,
  frequency text not null default 'maandelijks',
  next_date date not null default current_date,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.finance_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  scope text not null default 'prive',
  target_amount numeric not null,
  current_amount numeric not null default 0,
  target_date date,
  category text,
  note text,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.finance_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  content text not null default '',
  tag text,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.finance_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  tax_reserve_rate numeric not null default 35,
  default_vat_rate numeric not null default 21,
  theme text not null default 'system',
  currency text not null default 'EUR',
  updated_at timestamptz not null default now()
);
