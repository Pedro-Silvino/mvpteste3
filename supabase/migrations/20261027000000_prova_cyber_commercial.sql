-- Prova Cyber v1 — modelo comercial: pagamentos, assinatura, comissão, cupom, idempotência de webhook, log de e-mail
-- e acesso pago ao relatório completo e às evidências (Storage).
-- Princípios mantidos: RLS em tudo; escrita sensível só por função security definer; o plano só muda por caminho validado
-- (pagamento confirmado pelo worker ou cupom PILOTO); a plataforma guarda só o identificador da carteira Asaas do corretor.

-- ---------------------------------------------------------------------
-- 1. Novos tipos de job e carteira do corretor
-- ---------------------------------------------------------------------
alter table public.jobs drop constraint jobs_kind_check;
alter table public.jobs add constraint jobs_kind_check
  check (kind in ('scan_externo', 'processar', 'relatorio', 'mensal', 'evidencia', 'aviso',
                  'cobranca', 'assinatura', 'dominio', 'varredura_passiva', 'email', 'retencao'));

alter table public.partners
  add column asaas_wallet_id text check (asaas_wallet_id is null or asaas_wallet_id ~ '^[A-Za-z0-9-]{8,64}$');

-- ---------------------------------------------------------------------
-- 2. Tabelas comerciais (todas com RLS; escrita só por função ou pelo worker)
-- ---------------------------------------------------------------------
create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations(id) on delete cascade,
  kind             text not null check (kind in ('relatorio', 'assinatura')),
  amount_cents     int  not null check (amount_cents >= 0),
  status           text not null default 'pendente' check (status in ('pendente', 'confirmado', 'isento', 'falhou', 'estornado')),
  partner_id       uuid references public.partners(id),
  coupon_code      text,
  asaas_payment_id text unique,
  invoice_url      text check (invoice_url is null or invoice_url ~ '^https://'),
  created_by       uuid references auth.users(id),
  created_at       timestamptz not null default now(),
  confirmed_at     timestamptz
);
create index on public.payments (org_id);
create unique index payments_one_pending_report on public.payments (org_id) where kind = 'relatorio' and status = 'pendente';
alter table public.payments enable row level security;
create policy pay_select on public.payments for select to authenticated
  using (public.is_member(org_id) or public.is_staff());
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

create table public.subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references public.organizations(id) on delete cascade,
  status                text not null default 'pendente' check (status in ('pendente', 'ativa', 'suspensa', 'cancelada')),
  amount_cents          int  not null default 29000 check (amount_cents > 0),
  min_months            int  not null default 12,
  asaas_subscription_id text unique,
  started_at            timestamptz,
  overdue_since         timestamptz,
  created_by            uuid references auth.users(id),
  created_at            timestamptz not null default now()
);
create unique index subscriptions_one_open on public.subscriptions (org_id) where status in ('pendente', 'ativa', 'suspensa');
alter table public.subscriptions enable row level security;
create policy sub_select on public.subscriptions for select to authenticated
  using (public.is_member(org_id) or public.is_staff());
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

create table public.commissions (
  id            uuid primary key default gen_random_uuid(),
  partner_id    uuid not null references public.partners(id) on delete cascade,
  org_id        uuid not null references public.organizations(id) on delete cascade,
  payment_id    uuid not null unique references public.payments(id) on delete cascade,
  amount_cents  int  not null check (amount_cents >= 0),
  pct           int  not null default 15,
  created_at    timestamptz not null default now()
);
create index on public.commissions (partner_id);
alter table public.commissions enable row level security;
-- O corretor vê só as comissões da própria corretora; o cliente não vê nada daqui.
create policy com_select on public.commissions for select to authenticated
  using (public.is_partner_member(partner_id) or public.is_staff());
revoke all on public.commissions from anon, authenticated;
grant select on public.commissions to authenticated;

-- Idempotência do webhook: cada evento da Asaas só vale uma vez. Sem política: só o worker (service role) acessa.
create table public.payment_events (
  event_id     text primary key check (char_length(event_id) between 1 and 120),
  kind         text not null check (char_length(kind) <= 60),
  received_at  timestamptz not null default now()
);
alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;

create table public.coupons (
  code             text primary key check (code ~ '^[A-Z0-9]{3,20}$'),
  max_per_partner  int  not null default 3 check (max_per_partner > 0),
  active           boolean not null default true
);
alter table public.coupons enable row level security;
revoke all on public.coupons from anon, authenticated;
insert into public.coupons (code, max_per_partner) values ('PILOTO', 3);

create table public.coupon_redemptions (
  org_id      uuid primary key references public.organizations(id) on delete cascade,   -- 1 por empresa
  coupon_code text not null references public.coupons(code),
  partner_id  uuid not null references public.partners(id),
  redeemed_by uuid not null references auth.users(id),
  redeemed_at timestamptz not null default now()
);
create index on public.coupon_redemptions (partner_id, coupon_code);
alter table public.coupon_redemptions enable row level security;
create policy cr_select on public.coupon_redemptions for select to authenticated
  using (public.is_member(org_id) or public.is_staff());
revoke all on public.coupon_redemptions from anon, authenticated;
grant select on public.coupon_redemptions to authenticated;

-- E-mails já enviados (ou gerados): uma vez por empresa, tipo e referência.
create table public.email_log (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  tipo       text not null check (char_length(tipo) <= 40),
  referencia text not null check (char_length(referencia) <= 80),
  created_at timestamptz not null default now(),
  unique (org_id, tipo, referencia)
);
alter table public.email_log enable row level security;
create policy el_select on public.email_log for select to authenticated using (public.is_staff());
revoke all on public.email_log from anon, authenticated;
grant select on public.email_log to authenticated;

-- ---------------------------------------------------------------------
-- 3. Acesso pago: pagamento confirmado, isenção PILOTO, assinatura ativa ou plano ativado pela equipe
-- ---------------------------------------------------------------------
create or replace function public.org_has_report_access(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan <> 'express')
      or exists (select 1 from public.payments p where p.org_id = p_org and p.kind = 'relatorio' and p.status in ('confirmado', 'isento'))
      or exists (select 1 from public.subscriptions s where s.org_id = p_org and s.status = 'ativa');
$$;
revoke execute on function public.org_has_report_access(uuid) from public, anon;
grant execute on function public.org_has_report_access(uuid) to authenticated;

-- Leitura no Storage: o resumo grátis (express.pdf) continua livre para os membros; o PDF completo, o Relatório de Prova
-- e as evidências exigem acesso pago. Documentos seguem a regra anterior (só plano pago os gera).
drop policy storage_read on storage.objects;
create policy storage_read on storage.objects for select to authenticated
  using (
    bucket_id in ('reports', 'documents', 'evidence')
    and (
      public.is_staff()
      or exists (select 1 from public.memberships m
                 where m.user_id = (select auth.uid())
                   and m.org_id::text = (storage.foldername(name))[1]
                   and (bucket_id = 'documents'
                        or (bucket_id = 'reports' and name ~ '/express\.pdf$')
                        or public.org_has_report_access(m.org_id)))
    )
  );

-- Evidência também fica liberada para quem já abriu o pedido da Prova Cyber (pagamento pode estar pendente).
create or replace function public.org_can_collect_evidence(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and (o.plan <> 'express' or o.partner_id is not null))
      or exists (select 1 from public.payments p where p.org_id = p_org and p.kind = 'relatorio' and p.status in ('pendente', 'confirmado', 'isento'));
$$;
revoke execute on function public.org_can_collect_evidence(uuid) from public, anon;
grant execute on function public.org_can_collect_evidence(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Plano: único ponto interno que promove a empresa (chamado só por confirmação de pagamento e cupom)
-- ---------------------------------------------------------------------
create or replace function public.grant_report_plan(p_org uuid)
returns void language sql security definer set search_path = '' as $$
  update public.organizations set plan = 'dossie' where id = p_org and plan in ('express', 'essencial');
$$;
revoke all on function public.grant_report_plan(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Pedido do Relatório de Prova (dono, conta permanente). O worker cria a cobrança na Asaas.
-- ---------------------------------------------------------------------
create or replace function public.create_report_order(p_org uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pay uuid; v_partner uuid;
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if exists (select 1 from public.payments where org_id = p_org and kind = 'relatorio' and status in ('confirmado', 'isento')) then
    raise exception 'already_paid';
  end if;
  select id into v_pay from public.payments where org_id = p_org and kind = 'relatorio' and status = 'pendente';
  if v_pay is not null then return v_pay; end if;   -- idempotente: um pedido aberto por empresa
  select partner_id into v_partner from public.organizations where id = p_org;
  insert into public.payments (org_id, kind, amount_cents, partner_id, created_by)
  values (p_org, 'relatorio', 49000, v_partner, (select auth.uid())) returning id into v_pay;
  insert into public.jobs (org_id, kind, payload) values (p_org, 'cobranca', jsonb_build_object('payment_id', v_pay));
  perform public.log_event(p_org, 'payment.order', v_pay::text, jsonb_build_object('kind', 'relatorio'));
  return v_pay;
end $$;
revoke all on function public.create_report_order(uuid) from public, anon;
grant execute on function public.create_report_order(uuid) to authenticated;

-- Assinatura de monitoramento: só depois do relatório liberado; uma aberta por empresa.
create or replace function public.create_subscription_order(p_org uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_sub uuid;
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if not public.org_has_report_access(p_org) then raise exception 'report_required'; end if;
  select id into v_sub from public.subscriptions where org_id = p_org and status in ('pendente', 'ativa', 'suspensa');
  if v_sub is not null then return v_sub; end if;
  insert into public.subscriptions (org_id, created_by) values (p_org, (select auth.uid())) returning id into v_sub;
  insert into public.jobs (org_id, kind, payload) values (p_org, 'assinatura', jsonb_build_object('subscription_id', v_sub));
  perform public.log_event(p_org, 'subscription.order', v_sub::text, '{}'::jsonb);
  return v_sub;
end $$;
revoke all on function public.create_subscription_order(uuid) from public, anon;
grant execute on function public.create_subscription_order(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Cupom PILOTO: zera o relatório; só empresa indicada por corretor; máx. 3 por corretor e 1 por empresa
-- ---------------------------------------------------------------------
create or replace function public.redeem_coupon(p_org uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_code text := upper(trim(coalesce(p_code, ''))); v_max int; v_partner uuid;
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  select max_per_partner into v_max from public.coupons where code = v_code and active;
  if v_max is null then raise exception 'invalid_coupon'; end if;
  select partner_id into v_partner from public.organizations where id = p_org;
  if v_partner is null then raise exception 'coupon_requires_partner'; end if;
  perform 1 from public.partners where id = v_partner for update;   -- serializa o limite por corretor
  if exists (select 1 from public.coupon_redemptions where org_id = p_org) then raise exception 'coupon_already_used'; end if;
  if (select count(*) from public.coupon_redemptions where partner_id = v_partner and coupon_code = v_code) >= v_max then
    raise exception 'coupon_limit_reached';
  end if;
  if exists (select 1 from public.payments where org_id = p_org and kind = 'relatorio' and status in ('confirmado', 'isento')) then
    raise exception 'already_paid';
  end if;
  insert into public.coupon_redemptions (org_id, coupon_code, partner_id, redeemed_by)
  values (p_org, v_code, v_partner, (select auth.uid()));
  update public.payments set status = 'isento', coupon_code = v_code, confirmed_at = now()
   where org_id = p_org and kind = 'relatorio' and status = 'pendente';
  if not found then
    insert into public.payments (org_id, kind, amount_cents, status, partner_id, coupon_code, created_by, confirmed_at)
    values (p_org, 'relatorio', 0, 'isento', v_partner, v_code, (select auth.uid()), now());
  end if;
  perform public.grant_report_plan(p_org);
  perform public.log_event(p_org, 'coupon.redeem', v_code, jsonb_build_object('partner', v_partner));
end $$;
revoke all on function public.redeem_coupon(uuid, text) from public, anon;
grant execute on function public.redeem_coupon(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 7. Funções do worker (service role): confirmar pagamento, marcar atraso, suspender inadimplente
-- ---------------------------------------------------------------------
-- Devolve: 'duplicate' (evento repetido), 'unknown_payment', 'already' ou 'confirmed'.
create or replace function public.worker_confirm_payment(
  p_event_id text, p_asaas_payment_id text, p_asaas_subscription_id text default null, p_amount_cents int default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_pay public.payments; v_sub public.subscriptions; v_active boolean;
begin
  insert into public.payment_events (event_id, kind) values (p_event_id, 'PAYMENT_CONFIRMED') on conflict do nothing;
  if not found then return 'duplicate'; end if;

  select * into v_pay from public.payments where asaas_payment_id = p_asaas_payment_id for update;
  if not found and p_asaas_subscription_id is not null then
    -- cobrança recorrente nova: cria a linha a partir da assinatura conhecida
    select * into v_sub from public.subscriptions where asaas_subscription_id = p_asaas_subscription_id;
    if found then
      insert into public.payments (org_id, kind, amount_cents, partner_id, asaas_payment_id)
      values (v_sub.org_id, 'assinatura', coalesce(p_amount_cents, v_sub.amount_cents),
              (select partner_id from public.organizations where id = v_sub.org_id), p_asaas_payment_id)
      returning * into v_pay;
    end if;
  end if;
  if v_pay.id is null then return 'unknown_payment'; end if;
  if v_pay.status in ('confirmado', 'isento') then return 'already'; end if;

  update public.payments set status = 'confirmado', confirmed_at = now() where id = v_pay.id;
  if v_pay.partner_id is not null then
    select active into v_active from public.partners where id = v_pay.partner_id;
    if v_active then
      insert into public.commissions (partner_id, org_id, payment_id, amount_cents)
      values (v_pay.partner_id, v_pay.org_id, v_pay.id, (v_pay.amount_cents * 15) / 100)
      on conflict (payment_id) do nothing;
    end if;
  end if;
  if v_pay.kind = 'relatorio' then
    perform public.grant_report_plan(v_pay.org_id);
  else
    update public.subscriptions set status = 'ativa', overdue_since = null, started_at = coalesce(started_at, now())
     where org_id = v_pay.org_id and status in ('pendente', 'ativa', 'suspensa');
  end if;
  perform public.log_event(v_pay.org_id, 'payment.confirmed', v_pay.id::text, jsonb_build_object('kind', v_pay.kind));
  return 'confirmed';
end $$;
revoke all on function public.worker_confirm_payment(text, text, text, int) from public, anon, authenticated;

-- Cobrança de assinatura vencida: guarda a data do primeiro atraso.
create or replace function public.worker_mark_overdue(p_asaas_subscription_id text)
returns void language sql security definer set search_path = '' as $$
  update public.subscriptions set overdue_since = coalesce(overdue_since, now())
   where asaas_subscription_id = p_asaas_subscription_id and status = 'ativa';
$$;
revoke all on function public.worker_mark_overdue(text) from public, anon, authenticated;

-- Atraso acima de 15 dias suspende o monitoramento e cria alerta. Devolve quantas assinaturas foram suspensas.
create or replace function public.worker_suspend_overdue()
returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id, org_id from public.subscriptions
            where status = 'ativa' and overdue_since is not null and overdue_since < now() - interval '15 days' for update loop
    update public.subscriptions set status = 'suspensa' where id = r.id;
    insert into public.alerts (org_id, severity, message)
    values (r.org_id, 'atencao', 'Monitoramento suspenso por pagamento em atraso há mais de 15 dias.');
    perform public.log_event(r.org_id, 'subscription.suspended', r.id::text, '{}'::jsonb);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.worker_suspend_overdue() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 8. Carteira Asaas do corretor: guarda só o identificador (nunca dado bancário)
-- ---------------------------------------------------------------------
create or replace function public.set_partner_wallet(p_wallet text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_partner uuid; v_wallet text := nullif(trim(coalesce(p_wallet, '')), '');
begin
  select partner_id into v_partner from public.partner_members where user_id = (select auth.uid()) and role = 'owner';
  if v_partner is null then raise exception 'forbidden'; end if;
  if v_wallet is not null and v_wallet !~ '^[A-Za-z0-9-]{8,64}$' then raise exception 'invalid_wallet'; end if;
  update public.partners set asaas_wallet_id = v_wallet where id = v_partner;
  perform public.log_event(null, 'partner.wallet', v_partner::text, jsonb_build_object('set', v_wallet is not null));
end $$;
revoke all on function public.set_partner_wallet(text) from public, anon;
grant execute on function public.set_partner_wallet(text) to authenticated;
