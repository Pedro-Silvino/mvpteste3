-- Assinatura Asaas. NÃO aplicada no remoto: mostrar ao Pedro e aplicar só com o ok.
-- O navegador não grava nesta tabela. A rota do webhook usa a service role.

create table public.billing_subscriptions (
  org_id                  uuid primary key references public.organizations (id) on delete cascade,
  plan                    text not null check (plan in ('core', 'pro')),
  asaas_customer_id       text not null,
  asaas_subscription_id   text unique,
  status                  text not null check (status in ('pending', 'active', 'overdue', 'canceled')),
  updated_at              timestamptz not null default now()
);

alter table public.billing_subscriptions enable row level security;

create policy bill_select on public.billing_subscriptions
  for select to authenticated
  using (public.is_member(org_id));

create table public.billing_events (
  event_id     text primary key,
  received_at  timestamptz not null default now()
);

alter table public.billing_events enable row level security;
-- Sem política de membro: só a service role lê e grava o id do evento (idempotência).
