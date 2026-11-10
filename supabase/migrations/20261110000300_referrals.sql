-- E4 (D54, D59): extrato de indicações para pagar a comissão SOBRE SERVIÇOS à mão (CSV). Não intermedia comissão de apólice
-- e não calcula nada sobre apólice: só indicados, planos contratados (informativo, sem comissão) e serviços registrados pela equipe.
-- O percentual vem de business_config ('commission.services_pct', semeado de config/negocio.json).
--
-- COMO DESFAZER (rodar na ordem):
--   drop function public.partner_referral_statement(date), public.staff_referral_statement(uuid, date),
--     public.referral_statement_rows(uuid, date), public.staff_cancel_service_order(uuid),
--     public.staff_register_service_order(uuid, text, integer, text);
--   drop table public.service_orders;

create table public.service_orders (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  partner_id    uuid not null references public.partners(id),        -- parceiro que indicou, no momento do registro
  service       text not null check (char_length(service) between 2 and 80),
  amount_cents  integer not null check (amount_cents > 0),
  status        text not null default 'registrado' check (status in ('registrado', 'cancelado')),
  note          text check (char_length(note) <= 300),
  registered_by uuid references auth.users(id),
  created_at    timestamptz not null default now()
);
create index on public.service_orders (partner_id, created_at);
create index on public.service_orders (org_id);

alter table public.service_orders enable row level security;
create policy so_staff on public.service_orders for select to authenticated using (public.is_staff());
revoke insert, update, delete, truncate on public.service_orders from anon, authenticated;
revoke all on public.service_orders from anon;

-- Equipe registra um serviço vendido a uma empresa indicada (valor em centavos). Só registro: nenhuma cobrança.
create or replace function public.staff_register_service_order(p_org uuid, p_service text, p_amount_cents integer, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_partner uuid; v_id uuid;
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  select partner_id into v_partner from public.organizations where id = p_org;
  if not found then raise exception 'not_found'; end if;
  if v_partner is null then raise exception 'no_partner'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'invalid_amount'; end if;
  if char_length(coalesce(trim(p_service), '')) < 2 then raise exception 'invalid_service'; end if;
  insert into public.service_orders (org_id, partner_id, service, amount_cents, note, registered_by)
  values (p_org, v_partner, trim(p_service), p_amount_cents, nullif(trim(coalesce(p_note, '')), ''), (select auth.uid())) returning id into v_id;
  perform public.log_event(p_org, 'service.register', v_id::text, jsonb_build_object('amount_cents', p_amount_cents));
  return v_id;
end $$;

create or replace function public.staff_cancel_service_order(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  update public.service_orders set status = 'cancelado' where id = p_id and status = 'registrado' returning org_id into v_org;
  if v_org is not null then perform public.log_event(v_org, 'service.cancel', p_id::text, '{}'::jsonb); end if;
end $$;

-- Linhas do extrato de um parceiro em um mês (mês de São Paulo). Comissão por linha, arredondada ao centavo (meio para cima),
-- e o total é a soma das linhas, então o CSV bate centavo a centavo. Só domínio da empresa: nenhum dado pessoal.
create or replace function public.referral_statement_rows(p_partner uuid, p_month date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_pct int := public.cfg('commission.services_pct');
  v_from timestamptz := (date_trunc('month', p_month)::timestamp) at time zone 'America/Sao_Paulo';
  v_to timestamptz := ((date_trunc('month', p_month) + interval '1 month')::timestamp) at time zone 'America/Sao_Paulo';
  v_referred jsonb; v_services jsonb; v_total int; v_comm int;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'domain', coalesce(o.domain, 'sem-dominio'),
           'referred_on', (o.created_at at time zone 'America/Sao_Paulo')::date,
           'plan', coalesce(s.plan || '/' || s.tier, o.plan),
           'plan_on', (s.created_at at time zone 'America/Sao_Paulo')::date) order by o.created_at, o.id), '[]'::jsonb)
    into v_referred
    from public.organizations o
    left join lateral (select ps.plan, ps.tier, ps.created_at from public.plan_subscriptions ps where ps.org_id = o.id order by ps.created_at desc limit 1) s on true
   where o.partner_id = p_partner;

  select coalesce(jsonb_agg(jsonb_build_object(
           'domain', coalesce(o.domain, 'sem-dominio'),
           'service', so.service,
           'on', (so.created_at at time zone 'America/Sao_Paulo')::date,
           'amount_cents', so.amount_cents,
           'commission_cents', (so.amount_cents * v_pct + 50) / 100) order by so.created_at, so.id), '[]'::jsonb),
         coalesce(sum(so.amount_cents), 0), coalesce(sum((so.amount_cents * v_pct + 50) / 100), 0)
    into v_services, v_total, v_comm
    from public.service_orders so join public.organizations o on o.id = so.org_id
   where so.partner_id = p_partner and so.status = 'registrado' and so.created_at >= v_from and so.created_at < v_to;

  return jsonb_build_object('pct', v_pct, 'month', to_char(p_month, 'YYYY-MM'), 'referred', v_referred, 'services', v_services,
                            'total_cents', v_total, 'commission_cents', v_comm);
end $$;

-- O parceiro vê só o próprio extrato; a equipe vê o de qualquer parceiro.
create or replace function public.partner_referral_statement(p_month date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_partner uuid;
begin
  select partner_id into v_partner from public.partner_members where user_id = (select auth.uid()) limit 1;
  if v_partner is null then raise exception 'forbidden'; end if;
  return public.referral_statement_rows(v_partner, p_month);
end $$;

create or replace function public.staff_referral_statement(p_partner uuid, p_month date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  return public.referral_statement_rows(p_partner, p_month);
end $$;

revoke all on function public.staff_register_service_order(uuid, text, integer, text), public.staff_cancel_service_order(uuid),
  public.referral_statement_rows(uuid, date), public.partner_referral_statement(date), public.staff_referral_statement(uuid, date) from public, anon;
revoke execute on function public.referral_statement_rows(uuid, date) from authenticated;   -- default privileges do Supabase
grant execute on function public.staff_register_service_order(uuid, text, integer, text), public.staff_cancel_service_order(uuid),
  public.partner_referral_statement(date), public.staff_referral_statement(uuid, date) to authenticated;
