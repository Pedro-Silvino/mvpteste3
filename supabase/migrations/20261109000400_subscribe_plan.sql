-- Preços no banco e contratação imediata. Preços de HIPÓTESE (D48), em validação: mudar o valor é UPDATE em plan_prices.
-- Enquanto não houver cobrança (Asaas), a contratação ativa o plano na hora e fica registrada como "sem_cobranca".
-- Quando a cobrança entrar: app_settings.billing_required = 'true' faz a contratação ficar "aguardando_pagamento" e o plano
-- só muda depois do pagamento (o webhook do Asaas, ainda não escrito, marca "paga" e ativa o plano).

-- ===== Preços (o valor cobrado NUNCA vem do navegador: a função lê daqui)
create table public.plan_prices (
  plan        text    not null check (plan in ('core', 'pro')),
  tier        text    not null check (tier in ('simples', 'medio_p', 'medio_m')),  -- medio_p: até 20 funcionários; medio_m: 21 a 100
  period      text    not null check (period in ('mensal', 'anual')),
  price_cents int     not null check (price_cents > 0),
  active      boolean not null default true,
  primary key (plan, tier, period),
  check ((plan = 'core' and tier = 'simples') or (plan = 'pro' and tier in ('medio_p', 'medio_m')))
);
alter table public.plan_prices enable row level security;
create policy plan_prices_select on public.plan_prices for select to authenticated using (active);

insert into public.plan_prices (plan, tier, period, price_cents) values
  ('core', 'simples', 'mensal',  14900),
  ('core', 'simples', 'anual',  149000),   -- 10 mensalidades (2 meses grátis)
  ('pro',  'medio_p', 'mensal',  39000),
  ('pro',  'medio_p', 'anual',  390000),
  ('pro',  'medio_m', 'mensal',  79000),
  ('pro',  'medio_m', 'anual',  790000);

-- ===== Chaves de configuração (só as funções do banco leem; sem policy = o app não vê nem grava)
create table public.app_settings (
  key   text primary key,
  value text not null
);
alter table public.app_settings enable row level security;
insert into public.app_settings (key, value) values ('billing_required', 'false');

-- ===== Contratações
create table public.plan_subscriptions (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations (id) on delete cascade,
  plan           text not null check (plan in ('core', 'pro')),
  tier           text not null check (tier in ('simples', 'medio_p', 'medio_m')),
  period         text not null check (period in ('mensal', 'anual')),
  price_cents    int  not null check (price_cents > 0),
  billing_status text not null default 'sem_cobranca'
                 check (billing_status in ('sem_cobranca', 'aguardando_pagamento', 'paga', 'atrasada', 'cancelada')),
  terms_version  text not null check (char_length(terms_version) between 1 and 20),
  created_by     uuid references auth.users (id),
  created_at     timestamptz not null default now(),
  canceled_at    timestamptz
);
create index plan_subscriptions_org_id_created_at_idx on public.plan_subscriptions (org_id, created_at desc);
alter table public.plan_subscriptions enable row level security;
create policy plan_subscriptions_select on public.plan_subscriptions for select to authenticated
  using (public.is_member(org_id) or public.is_staff());
-- sem policy de insert/update/delete: só a função abaixo (e o futuro webhook) gravam

-- Só leitura para o app: ninguém grava preço, configuração ou contratação direto (a RLS já barraria; o revoke é a segunda trava)
revoke insert, update, delete, truncate on public.plan_prices        from anon, authenticated;
revoke insert, update, delete, truncate on public.plan_subscriptions from anon, authenticated;
revoke all                              on public.app_settings       from anon, authenticated;

-- ===== Contratar (só o dono da empresa, com conta de verdade)
create or replace function public.subscribe_plan(p_org uuid, p_plan text, p_tier text, p_period text, p_terms_version text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_price    int;
  v_current  text;
  v_rank_cur int;
  v_rank_new int;
  v_billing  boolean;
  v_status   text;
  v_id       uuid;
begin
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if coalesce(trim(p_terms_version), '') = '' then raise exception 'terms_required'; end if;

  select price_cents into v_price from public.plan_prices
   where plan = p_plan and tier = p_tier and period = p_period and active;
  if v_price is null then raise exception 'invalid_plan'; end if;

  select plan into v_current from public.organizations where id = p_org;
  v_rank_cur := case v_current when 'core' then 1 when 'pro' then 2 when 'scale' then 3 else 0 end;
  v_rank_new := case p_plan when 'core' then 1 when 'pro' then 2 end;
  if v_rank_new <= v_rank_cur then raise exception 'already_on_plan'; end if;  -- mesmo plano ou menor: pela equipe

  v_billing := coalesce((select s.value from public.app_settings s where s.key = 'billing_required'), 'false') = 'true';
  v_status  := case when v_billing then 'aguardando_pagamento' else 'sem_cobranca' end;

  insert into public.plan_subscriptions (org_id, plan, tier, period, price_cents, billing_status, terms_version, created_by)
  values (p_org, p_plan, p_tier, p_period, v_price, v_status, trim(p_terms_version), (select auth.uid()))
  returning id into v_id;

  if not v_billing then
    update public.organizations set plan = p_plan where id = p_org;
  end if;
  update public.alerts set resolved_at = now()
   where org_id = p_org and resolved_at is null and message like 'Pedido de proposta:%';
  insert into public.alerts (org_id, severity, message)
  values (p_org, 'info', 'Contratação: plano ' || p_plan || ' (' || p_tier || ', ' || p_period || ') - '
                         || case when v_billing then 'aguardando pagamento' else 'sem cobrança' end);
  perform public.log_event(p_org, 'plan.subscribe', v_id::text,
    jsonb_build_object('plan', p_plan, 'tier', p_tier, 'period', p_period, 'price_cents', v_price, 'billing_status', v_status));

  return jsonb_build_object(
    'plan', case when v_billing then v_current else p_plan end,
    'billing_status', v_status,
    'price_cents', v_price
  );
end $$;

revoke all on function public.subscribe_plan(uuid, text, text, text, text) from public, anon;
grant execute on function public.subscribe_plan(uuid, text, text, text, text) to authenticated;
