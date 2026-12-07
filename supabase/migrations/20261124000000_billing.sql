-- Cobrança (D66, D67): tudo pelo Asaas. Mensalidade no cartão (assinatura, paga na página segura do Asaas) e Pix (anual e avulsos).
-- Nenhuma tabela nova é gravada pelo app: o servidor (service role) cria a cobrança e o webhook confirma o pagamento por funções
-- que só a service role executa. O valor cobrado vem de plan_prices / constante do servidor, nunca do navegador.
-- Não altera tabela, política nem função existente. NÃO aplicar no remoto sem o ok do Pedro (CLAUDE.md §3).
--
-- COMO DESFAZER (nesta ordem):
--   drop function public.billing_expire_plans();
--   drop function public.apply_subscription_canceled(text, text);
--   drop function public.apply_payment_failed(text, text);
--   drop function public.apply_payment_paid(text, text, timestamptz, uuid, text, integer);
--   drop table public.report_unlocks, public.org_billing, public.billing_events, public.billing_payments;

-- ===== Cobranças
create table public.billing_payments (
  id                       uuid primary key default gen_random_uuid(),
  org_id                   uuid not null references public.organizations (id) on delete cascade,
  kind                     text not null check (kind in ('assinatura_cartao', 'plano_anual_pix', 'relatorio_avulso')),
  provider_ref             text,                        -- id da cobrança no Asaas (pay_...)
  provider_subscription_id text,                        -- id da assinatura no Asaas (sub_...), só cartão
  amount_cents             int  not null check (amount_cents > 0),
  plan                     text check (plan in ('core', 'pro')),
  tier                     text check (tier in ('simples', 'medio_p', 'medio_m')),
  period                   text check (period in ('mensal', 'anual')),
  terms_version            text check (char_length(terms_version) between 1 and 20),
  status                   text not null default 'pendente' check (status in ('pendente', 'paga', 'falhou', 'cancelada')),
  created_by               uuid references auth.users (id),
  created_at               timestamptz not null default now(),
  paid_at                  timestamptz,
  check (kind = 'relatorio_avulso' or (plan is not null and tier is not null and period is not null))
);
create unique index billing_payments_provider_ref_idx on public.billing_payments (provider_ref) where provider_ref is not null;
create index billing_payments_org_created_idx on public.billing_payments (org_id, created_at desc);
create index billing_payments_subscription_idx on public.billing_payments (provider_subscription_id) where provider_subscription_id is not null;
alter table public.billing_payments enable row level security;
create policy billing_payments_select on public.billing_payments for select to authenticated using (public.is_member(org_id) or public.is_staff());
revoke insert, update, delete, truncate on public.billing_payments from anon, authenticated;

-- ===== Eventos já tratados (um webhook repetido não paga duas vezes). Sem policy: o app nem enxerga.
create table public.billing_events (
  event_id    text primary key check (char_length(event_id) between 1 and 200),
  received_at timestamptz not null default now()
);
alter table public.billing_events enable row level security;
revoke all on public.billing_events from anon, authenticated;

-- ===== Ligação da empresa com o Asaas e validade do plano pago por Pix
create table public.org_billing (
  org_id                   uuid primary key references public.organizations (id) on delete cascade,
  provider_customer_id     text,
  provider_subscription_id text unique,
  plan_expires_at          timestamptz,                 -- só para o Pix anual
  updated_at               timestamptz not null default now()
);
alter table public.org_billing enable row level security;
create policy org_billing_select on public.org_billing for select to authenticated using (public.is_member(org_id) or public.is_staff());
revoke insert, update, delete, truncate on public.org_billing from anon, authenticated;

-- ===== Relatório completo avulso: libera o download por 30 dias, sem plano
create table public.report_unlocks (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id) on delete cascade,
  payment_id uuid not null unique references public.billing_payments (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index report_unlocks_org_idx on public.report_unlocks (org_id, expires_at desc);
alter table public.report_unlocks enable row level security;
create policy report_unlocks_select on public.report_unlocks for select to authenticated using (public.is_member(org_id) or public.is_staff());
revoke insert, update, delete, truncate on public.report_unlocks from anon, authenticated;

-- ===== Pagamento confirmado (webhook). Idempotente: o mesmo evento nunca age duas vezes.
-- A mensalidade dos meses seguintes chega com uma cobrança nova da mesma assinatura: cria a linha a partir da primeira.
create or replace function public.apply_payment_paid(
  p_event_id text, p_provider_ref text, p_paid_at timestamptz,
  p_payment_id uuid default null, p_subscription text default null, p_received integer default null
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pay      public.billing_payments;
  v_first    public.billing_payments;
  v_rank_cur int;
  v_rank_new int;
  v_cur      text;
begin
  insert into public.billing_events (event_id) values (p_event_id) on conflict do nothing;
  if not found then return 'duplicate'; end if;

  select * into v_pay from public.billing_payments where provider_ref = p_provider_ref for update;
  if not found and p_subscription is not null then
    select * into v_first from public.billing_payments
     where provider_subscription_id = p_subscription and kind = 'assinatura_cartao' order by created_at limit 1;
    if found then
      insert into public.billing_payments (org_id, kind, provider_ref, provider_subscription_id, amount_cents, plan, tier, period, terms_version, created_by)
      values (v_first.org_id, 'assinatura_cartao', p_provider_ref, p_subscription, v_first.amount_cents, v_first.plan, v_first.tier, v_first.period, v_first.terms_version, v_first.created_by)
      returning * into v_pay;
    end if;
  end if;
  if v_pay.id is null and p_payment_id is not null then
    select * into v_pay from public.billing_payments where id = p_payment_id and provider_ref is null for update;
  end if;
  if v_pay.id is null then
    delete from public.billing_events where event_id = p_event_id;  -- deixa o Asaas tentar de novo
    return 'unknown';
  end if;
  if v_pay.status = 'paga' then return 'already'; end if;
  -- O valor que o Asaas diz ter recebido tem de ser o da cobrança que criamos; senão nada é liberado (revisão manual).
  if p_received is not null and p_received <> v_pay.amount_cents then
    perform public.log_event(v_pay.org_id, 'payment.amount_mismatch', v_pay.id::text, jsonb_build_object('expected', v_pay.amount_cents, 'received', p_received));
    return 'amount_mismatch';
  end if;

  update public.billing_payments
     set status = 'paga', paid_at = coalesce(p_paid_at, now()), provider_ref = coalesce(provider_ref, p_provider_ref)
   where id = v_pay.id;

  if v_pay.kind in ('assinatura_cartao', 'plano_anual_pix') then
    select plan into v_cur from public.organizations where id = v_pay.org_id;
    v_rank_cur := case v_cur when 'core' then 1 when 'pro' then 2 when 'scale' then 3 else 0 end;
    v_rank_new := case v_pay.plan when 'core' then 1 when 'pro' then 2 else 0 end;
    if v_rank_new > v_rank_cur then update public.organizations set plan = v_pay.plan where id = v_pay.org_id; end if;

    update public.plan_subscriptions set billing_status = 'paga'
     where org_id = v_pay.org_id and plan = v_pay.plan and billing_status in ('atrasada', 'aguardando_pagamento') and canceled_at is null;
    insert into public.plan_subscriptions (org_id, plan, tier, period, price_cents, billing_status, terms_version, created_by)
    select v_pay.org_id, v_pay.plan, v_pay.tier, v_pay.period, v_pay.amount_cents, 'paga', coalesce(v_pay.terms_version, '1.0'), v_pay.created_by
     where v_pay.kind = 'plano_anual_pix'
        or not exists (select 1 from public.plan_subscriptions s where s.org_id = v_pay.org_id and s.plan = v_pay.plan and s.billing_status = 'paga' and s.canceled_at is null);

    insert into public.org_billing (org_id, provider_subscription_id, plan_expires_at)
    values (v_pay.org_id, v_pay.provider_subscription_id,
            case when v_pay.kind = 'plano_anual_pix' then coalesce(p_paid_at, now()) + interval '365 days' end)
    on conflict (org_id) do update set
      provider_subscription_id = coalesce(excluded.provider_subscription_id, public.org_billing.provider_subscription_id),
      plan_expires_at          = case when v_pay.kind = 'plano_anual_pix' then excluded.plan_expires_at else public.org_billing.plan_expires_at end,
      updated_at               = now();
  else
    insert into public.report_unlocks (org_id, payment_id, expires_at)
    values (v_pay.org_id, v_pay.id, coalesce(p_paid_at, now()) + interval '30 days')
    on conflict (payment_id) do nothing;
  end if;

  perform public.log_event(v_pay.org_id, 'payment.paid', v_pay.id::text, jsonb_build_object('kind', v_pay.kind));
  return 'paid';
end $$;

-- ===== Cobrança vencida, recusada ou apagada
create or replace function public.apply_payment_failed(p_event_id text, p_provider_ref text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_pay public.billing_payments;
begin
  insert into public.billing_events (event_id) values (p_event_id) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  select * into v_pay from public.billing_payments where provider_ref = p_provider_ref for update;
  if not found then return 'unknown'; end if;
  if v_pay.status <> 'pendente' then return 'already'; end if;
  update public.billing_payments set status = 'falhou' where id = v_pay.id;
  if v_pay.kind = 'assinatura_cartao' then
    update public.plan_subscriptions set billing_status = 'atrasada'
     where org_id = v_pay.org_id and billing_status = 'paga' and canceled_at is null;  -- o plano continua até o cancelamento
  end if;
  perform public.log_event(v_pay.org_id, 'payment.failed', v_pay.id::text, jsonb_build_object('kind', v_pay.kind));
  return 'failed';
end $$;

-- ===== Assinatura cancelada no Asaas: volta ao grátis só se o plano veio dela e não há Pix anual válido
create or replace function public.apply_subscription_canceled(p_event_id text, p_subscription text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_b public.org_billing;
begin
  insert into public.billing_events (event_id) values (p_event_id) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  select * into v_b from public.org_billing where provider_subscription_id = p_subscription for update;
  if not found then return 'unknown'; end if;
  update public.org_billing set provider_subscription_id = null, updated_at = now() where org_id = v_b.org_id;
  if exists (select 1 from public.billing_payments where provider_subscription_id = p_subscription and status = 'paga') then
    update public.plan_subscriptions set billing_status = 'cancelada', canceled_at = now() where org_id = v_b.org_id and canceled_at is null;
    if v_b.plan_expires_at is null or v_b.plan_expires_at < now() then
      update public.organizations set plan = 'express' where id = v_b.org_id and plan in ('core', 'pro');
    end if;
  end if;
  perform public.log_event(v_b.org_id, 'subscription.canceled', p_subscription, '{}'::jsonb);
  return 'canceled';
end $$;

-- ===== Plano anual por Pix que passou da validade volta ao grátis (o agendador do worker chama)
create or replace function public.billing_expire_plans() returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_n integer := 0;
  r record;
begin
  for r in
    select b.org_id from public.org_billing b
     where b.plan_expires_at < now()
       and not exists (select 1 from public.billing_payments p
                        where p.provider_subscription_id = b.provider_subscription_id and p.status = 'paga')  -- cartão ativo mantém o plano
     for update of b
  loop
    update public.organizations set plan = 'express' where id = r.org_id and plan in ('core', 'pro');
    if found then v_n := v_n + 1; end if;
    update public.plan_subscriptions set billing_status = 'cancelada', canceled_at = now() where org_id = r.org_id and canceled_at is null;
    update public.org_billing set plan_expires_at = null, updated_at = now() where org_id = r.org_id;
  end loop;
  return v_n;
end $$;

-- Só a service role (servidor e worker) executa estas funções.
revoke all on function public.apply_payment_paid(text, text, timestamptz, uuid, text, integer) from public, anon, authenticated;
revoke all on function public.apply_payment_failed(text, text) from public, anon, authenticated;
revoke all on function public.apply_subscription_canceled(text, text) from public, anon, authenticated;
revoke all on function public.billing_expire_plans() from public, anon, authenticated;
grant execute on function public.apply_payment_paid(text, text, timestamptz, uuid, text, integer) to service_role;
grant execute on function public.apply_payment_failed(text, text) to service_role;
grant execute on function public.apply_subscription_canceled(text, text) to service_role;
grant execute on function public.billing_expire_plans() to service_role;
