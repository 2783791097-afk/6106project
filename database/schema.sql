-- Supabase / PostgreSQL starter schema. Chain data remains authoritative for funds and status.
create table if not exists public.order_metadata (
  id text primary key,
  client_address text not null,
  freelancer_address text not null,
  description text not null,
  work_uri text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.transaction_metadata (
  id bigserial primary key,
  order_id text not null references public.order_metadata(id) on delete cascade,
  tx_hash text not null unique,
  action text not null,
  created_at timestamptz not null default now()
);
-- Configure Row Level Security and wallet-based authorization before production use.
