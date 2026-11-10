-- E2 (D50, D51, D52, D59): configuração da empresa, teste grátis por CNPJ raiz, limites por plano, carteira,
-- análise de cliente (parceiro preenche ou link com token) e ficha interna do parceiro.
-- Todos os limites e travas são decididos AQUI (funções com trava de transação), nunca só na tela.
-- Não muda função nem política existente: só tabelas e funções novas e 3 colunas em organizations.
--
-- COMO DESFAZER (rodar na ordem):
--   drop function public.analysis_quota(uuid), public.staff_reset_trial(text, text), public.request_client_report(uuid),
--     public.save_internal_sheet(uuid, text, jsonb, integer), public.use_analysis_link(text), public.analysis_link_state(text),
--     public.revoke_analysis_link(uuid), public.create_analysis_link(uuid, integer),
--     public.generate_client_analysis(uuid, uuid, text, boolean, text), public.register_single_analysis(uuid, uuid),
--     public.register_client(uuid, uuid), public.configure_organization(uuid, text, text, text, text), public.is_valid_cnpj(text);
--   drop table public.partner_internal_sheets, public.analysis_links, public.single_purchases, public.client_analyses,
--     public.portfolio_clients, public.trial_usage, public.plan_limits, public.business_config;
--   alter table public.organizations drop column configured_at, drop column cnpj_root, drop column legal_name;

-- ---------------------------------------------------------------------
-- 1. Configuração de negócio (semeada de config/negocio.json; o teste compara as duas)
-- ---------------------------------------------------------------------
create table public.business_config (key text primary key, value integer not null check (value >= 0));
create table public.plan_limits (
  plan               text primary key check (plan in ('express', 'core', 'pro', 'scale')),
  analyses_per_month integer check (analyses_per_month >= 0),   -- null = não se aplica / sob consulta
  clients            integer check (clients >= 0),
  monitored_included integer check (monitored_included >= 0)
);

-- CONFIG-BEGIN business_config
insert into public.business_config (key, value) values
  ('trial.generations', 3),
  ('trial.redo_counts', 1),
  ('trial.clients', 3),
  ('price.single_analysis_cents', 5900),
  ('price.monitored_extra_cents', 3900),
  ('commission.services_pct', 20);
-- CONFIG-END business_config

-- CONFIG-BEGIN plan_limits
insert into public.plan_limits (plan, analyses_per_month, clients, monitored_included) values
  ('express', null, 3, 0),
  ('core', 10, 10, 5),
  ('pro', 50, 50, 25),
  ('scale', null, null, null);
-- CONFIG-END plan_limits

alter table public.business_config enable row level security;
alter table public.plan_limits enable row level security;
create policy business_config_read on public.business_config for select to authenticated using (true);
create policy plan_limits_read on public.plan_limits for select to authenticated using (true);
revoke insert, update, delete, truncate on public.business_config from anon, authenticated;
revoke insert, update, delete, truncate on public.plan_limits from anon, authenticated;
revoke all on public.business_config, public.plan_limits from anon;

create or replace function public.cfg(p_key text) returns integer
language sql stable security definer set search_path = '' as $$
  select value from public.business_config where key = p_key;
$$;
revoke all on function public.cfg(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Configuração da empresa (CNPJ com validação de dígitos)
-- ---------------------------------------------------------------------
alter table public.organizations
  add column legal_name    text check (char_length(legal_name) between 2 and 160),
  add column cnpj_root     text check (cnpj_root ~ '^[0-9]{8}$'),
  add column configured_at timestamptz;

create or replace function public.is_valid_cnpj(p text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  d  text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  w1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2];
  w2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
  s int; i int; d1 int; d2 int;
begin
  if length(d) <> 14 or d ~ '^(\d)\1{13}$' then return false; end if;
  s := 0; for i in 1..12 loop s := s + substr(d, i, 1)::int * w1[i]; end loop;
  d1 := case when s % 11 < 2 then 0 else 11 - s % 11 end;
  s := 0; for i in 1..13 loop s := s + substr(d, i, 1)::int * w2[i]; end loop;
  d2 := case when s % 11 < 2 then 0 else 11 - s % 11 end;
  return d1 = substr(d, 13, 1)::int and d2 = substr(d, 14, 1)::int;
end $$;
revoke all on function public.is_valid_cnpj(text) from public, anon;
grant execute on function public.is_valid_cnpj(text) to authenticated;

-- Tela rápida depois de criar a conta. O diagnóstico próprio NÃO depende disto; análise de cliente e recursos de parceiro, sim.
create or replace function public.configure_organization(p_org uuid, p_cnpj text, p_legal_name text, p_employees_range text, p_sector text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cnpj text := regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g');
begin
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if not public.is_valid_cnpj(v_cnpj) then raise exception 'invalid_cnpj'; end if;
  if p_employees_range is null or p_employees_range not in ('1-10','11-50','51-200','201-500','500+') then raise exception 'invalid_size'; end if;
  if coalesce(trim(p_sector), '') = '' or char_length(p_sector) > 60 then raise exception 'invalid_sector'; end if;
  update public.organizations
     set cnpj = v_cnpj, cnpj_root = left(v_cnpj, 8), legal_name = nullif(trim(coalesce(p_legal_name, '')), ''),
         employees_range = p_employees_range, sector = trim(p_sector), configured_at = now()
   where id = p_org;
  perform public.log_event(p_org, 'org.configure', p_org::text, jsonb_build_object('cnpj_root', left(v_cnpj, 8)));
end $$;
revoke all on function public.configure_organization(uuid, text, text, text, text) from public, anon;
grant execute on function public.configure_organization(uuid, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Contador do teste grátis: só a raiz do CNPJ e um número. Sem FK: sobrevive à exclusão da empresa.
-- ---------------------------------------------------------------------
create table public.trial_usage (
  cnpj_root        text primary key check (cnpj_root ~ '^[0-9]{8}$'),
  generations_used integer not null default 0 check (generations_used >= 0),
  first_used_at    timestamptz not null default now(),
  last_used_at     timestamptz not null default now(),
  reset_count      integer not null default 0
);
alter table public.trial_usage enable row level security;
create policy trial_usage_staff on public.trial_usage for select to authenticated using (public.is_staff());
revoke all on public.trial_usage from anon;
revoke insert, update, delete, truncate on public.trial_usage from authenticated;

-- ---------------------------------------------------------------------
-- 4. Carteira de clientes, análises, compras avulsas
-- ---------------------------------------------------------------------
create table public.portfolio_clients (
  client_org uuid primary key references public.organizations(id) on delete cascade,
  owner_org  uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check (client_org <> owner_org)
);
create index on public.portfolio_clients (owner_org);

create table public.single_purchases (
  id                   uuid primary key default gen_random_uuid(),
  owner_org            uuid not null references public.organizations(id) on delete cascade,
  client_org           uuid not null references public.organizations(id) on delete cascade,
  price_cents          integer not null check (price_cents >= 0),
  status               text not null default 'registrada' check (status in ('registrada', 'consumida')),  -- só registro, sem cobrança
  created_by           uuid not null references auth.users(id),
  created_at           timestamptz not null default now()
);
create index on public.single_purchases (owner_org, client_org) where status = 'registrada';

create table public.client_analyses (
  id                  uuid primary key default gen_random_uuid(),
  owner_org           uuid not null references public.organizations(id) on delete cascade,
  client_org          uuid not null references public.organizations(id) on delete cascade,
  period              date not null,
  mode                text not null check (mode in ('parceiro', 'link')),
  source              text not null check (source in ('teste', 'plano', 'avulsa')),
  counted             boolean not null,
  single_purchase_id  uuid references public.single_purchases(id),
  client_authorized_at timestamptz not null default now(),
  auth_text_version   text not null,
  pdf_requested_at    timestamptz,
  created_by          uuid not null references auth.users(id),
  created_at          timestamptz not null default now()
);
create index on public.client_analyses (owner_org, period) where counted;
create index on public.client_analyses (client_org);

create table public.analysis_links (
  id          uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.client_analyses(id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  used_at     timestamptz,
  created_by  uuid not null references auth.users(id),
  created_at  timestamptz not null default now()
);
create index on public.analysis_links (analysis_id);

-- Ficha interna do parceiro (D50): só quem é membro da empresa DONA da análise lê. O cliente nunca.
create table public.partner_internal_sheets (
  analysis_id    uuid primary key references public.client_analyses(id) on delete cascade,
  owner_org      uuid not null references public.organizations(id) on delete cascade,
  notes          text check (char_length(notes) <= 4000),
  opportunities  jsonb not null default '[]'::jsonb,
  est_monthly_cents integer check (est_monthly_cents >= 0),
  updated_by     uuid references auth.users(id),
  updated_at     timestamptz not null default now()
);
create index on public.partner_internal_sheets (owner_org);

alter table public.portfolio_clients enable row level security;
alter table public.single_purchases enable row level security;
alter table public.client_analyses enable row level security;
alter table public.analysis_links enable row level security;
alter table public.partner_internal_sheets enable row level security;
create policy pc_select on public.portfolio_clients for select to authenticated using (public.is_member(owner_org) or public.is_staff());
create policy sp_select on public.single_purchases for select to authenticated using (public.is_member(owner_org) or public.is_staff());
create policy ca_select on public.client_analyses for select to authenticated using (public.is_member(owner_org) or public.is_staff());
create policy al_select on public.analysis_links for select to authenticated
  using (exists (select 1 from public.client_analyses a where a.id = analysis_id and (public.is_member(a.owner_org) or public.is_staff())));
create policy pis_select on public.partner_internal_sheets for select to authenticated using (public.is_member(owner_org));
revoke insert, update, delete, truncate on public.portfolio_clients, public.single_purchases, public.client_analyses,
  public.analysis_links, public.partner_internal_sheets from anon, authenticated;
revoke all on public.portfolio_clients, public.single_purchases, public.client_analyses, public.analysis_links,
  public.partner_internal_sheets from anon;

-- ---------------------------------------------------------------------
-- 5. Funções (as travas moram aqui)
-- ---------------------------------------------------------------------
create or replace function public.register_client(p_owner uuid, p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_plan text; v_limit int; v_used int; v_existing uuid;
begin
  if not public.has_role(p_owner, array['owner']) or not public.has_role(p_client, array['owner']) then raise exception 'forbidden'; end if;
  if p_owner = p_client then raise exception 'invalid_client'; end if;
  if (select configured_at from public.organizations where id = p_owner) is null then raise exception 'config_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('portfolio:' || p_owner::text, 0));
  select owner_org into v_existing from public.portfolio_clients where client_org = p_client;
  if v_existing = p_owner then return; end if;                       -- idempotente
  if v_existing is not null then raise exception 'client_taken'; end if;
  select o.plan into v_plan from public.organizations o where o.id = p_owner;
  select l.clients into v_limit from public.plan_limits l where l.plan = v_plan;
  if v_plan = 'scale' or (v_limit is null) then raise exception 'consult_required'; end if;
  select count(*) into v_used from public.portfolio_clients where owner_org = p_owner;
  if v_used >= v_limit then raise exception 'client_limit'; end if;
  insert into public.portfolio_clients (client_org, owner_org, created_by) values (p_client, p_owner, (select auth.uid()));
  perform public.log_event(p_owner, 'client.register', p_client::text, '{}'::jsonb);
end $$;

create or replace function public.register_single_analysis(p_owner uuid, p_client uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.has_role(p_owner, array['owner']) then raise exception 'forbidden'; end if;
  if (select configured_at from public.organizations where id = p_owner) is null then raise exception 'config_required'; end if;
  if not exists (select 1 from public.portfolio_clients where owner_org = p_owner and client_org = p_client) then raise exception 'not_in_portfolio'; end if;
  insert into public.single_purchases (owner_org, client_org, price_cents, created_by)
  values (p_owner, p_client, public.cfg('price.single_analysis_cents'), (select auth.uid())) returning id into v_id;
  perform public.log_event(p_owner, 'analysis.single_register', v_id::text, jsonb_build_object('client', p_client));
  return v_id;
end $$;

create or replace function public.generate_client_analysis(p_owner uuid, p_client uuid, p_mode text, p_client_authorized boolean, p_auth_version text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_plan text; v_root text; v_period date; v_limit int; v_used int; v_trial_limit int;
  v_source text; v_counted boolean := true; v_purchase uuid; v_id uuid; v_remaining int;
begin
  if not public.has_role(p_owner, array['owner']) then raise exception 'forbidden'; end if;
  if p_mode not in ('parceiro', 'link') then raise exception 'invalid_mode'; end if;
  if not coalesce(p_client_authorized, false) or coalesce(trim(p_auth_version), '') = '' then raise exception 'client_authorization_required'; end if;
  select o.plan, o.cnpj_root into v_plan, v_root from public.organizations o where o.id = p_owner and o.configured_at is not null;
  if not found then raise exception 'config_required'; end if;
  if not exists (select 1 from public.portfolio_clients where owner_org = p_owner and client_org = p_client) then raise exception 'not_in_portfolio'; end if;
  v_period := (date_trunc('month', now() at time zone 'America/Sao_Paulo'))::date;

  if v_plan = 'express' then
    -- Teste grátis: preso à raiz do CNPJ (duas empresas com a mesma raiz disputam o mesmo contador).
    perform pg_advisory_xact_lock(hashtextextended('trial:' || v_root, 0));
    v_trial_limit := public.cfg('trial.generations');
    insert into public.trial_usage (cnpj_root) values (v_root) on conflict (cnpj_root) do nothing;
    select generations_used into v_used from public.trial_usage where cnpj_root = v_root;
    if public.cfg('trial.redo_counts') = 0
       and exists (select 1 from public.client_analyses a where a.owner_org = p_owner and a.client_org = p_client and a.source = 'teste') then
      v_counted := false;
    end if;
    v_source := 'teste';
    if v_counted and v_used >= v_trial_limit then
      select id into v_purchase from public.single_purchases
       where owner_org = p_owner and client_org = p_client and status = 'registrada' order by created_at limit 1 for update skip locked;
      if v_purchase is null then raise exception 'trial_exhausted'; end if;
      v_source := 'avulsa';
    elsif v_counted then
      update public.trial_usage set generations_used = generations_used + 1, last_used_at = now() where cnpj_root = v_root;
    end if;
  elsif v_plan = 'scale' then
    raise exception 'consult_required';
  else
    perform pg_advisory_xact_lock(hashtextextended('analysis:' || p_owner::text, 0));
    select l.analyses_per_month into v_limit from public.plan_limits l where l.plan = v_plan;
    v_source := 'plano';
    -- Refazer o mesmo cliente no mesmo mês conta uma vez.
    if exists (select 1 from public.client_analyses a where a.owner_org = p_owner and a.client_org = p_client and a.period = v_period and a.counted) then
      v_counted := false;
    else
      select count(*) into v_used from public.client_analyses a where a.owner_org = p_owner and a.period = v_period and a.counted;
      if v_used >= v_limit then
        select id into v_purchase from public.single_purchases
         where owner_org = p_owner and client_org = p_client and status = 'registrada' order by created_at limit 1 for update skip locked;
        if v_purchase is null then raise exception 'monthly_limit'; end if;
        v_source := 'avulsa';
      end if;
    end if;
  end if;

  insert into public.client_analyses (owner_org, client_org, period, mode, source, counted, single_purchase_id, auth_text_version, created_by)
  values (p_owner, p_client, v_period, p_mode, v_source, v_counted, v_purchase, trim(p_auth_version), (select auth.uid()))
  returning id into v_id;
  if v_purchase is not null then update public.single_purchases set status = 'consumida' where id = v_purchase; end if;

  perform public.log_event(p_owner, 'analysis.client_authorization', p_client::text, jsonb_build_object('text_version', trim(p_auth_version)));
  perform public.log_event(p_owner, 'analysis.generate', v_id::text,
    jsonb_build_object('client', p_client, 'mode', p_mode, 'source', v_source, 'counted', v_counted));

  v_remaining := case
    when v_plan = 'express' then greatest(v_trial_limit - (select generations_used from public.trial_usage where cnpj_root = v_root), 0)
    else greatest(v_limit - (select count(*) from public.client_analyses a where a.owner_org = p_owner and a.period = v_period and a.counted), 0) end;
  return jsonb_build_object('id', v_id, 'source', v_source, 'counted', v_counted, 'remaining', v_remaining);
end $$;

-- Link para o cliente responder: o token é mostrado uma vez, só o hash fica guardado, com validade e revogação.
create or replace function public.create_analysis_link(p_analysis uuid, p_days integer default 14)
returns text language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_mode text; v_token text; v_id uuid;
begin
  select owner_org, mode into v_owner, v_mode from public.client_analyses where id = p_analysis;
  if v_owner is null or not public.has_role(v_owner, array['owner']) then raise exception 'forbidden'; end if;
  if v_mode <> 'link' then raise exception 'not_link_mode'; end if;
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'invalid_days'; end if;
  v_token := 'snt_al_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.analysis_links (analysis_id, token_hash, expires_at, created_by)
  values (p_analysis, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + make_interval(days => p_days), (select auth.uid()))
  returning id into v_id;
  perform public.log_event(v_owner, 'analysis.link_create', v_id::text, jsonb_build_object('days', p_days));
  return v_token;
end $$;

create or replace function public.revoke_analysis_link(p_link uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  select a.owner_org into v_owner from public.analysis_links l join public.client_analyses a on a.id = l.analysis_id where l.id = p_link;
  if v_owner is null or not public.has_role(v_owner, array['owner']) then raise exception 'forbidden'; end if;
  update public.analysis_links set revoked_at = coalesce(revoked_at, now()) where id = p_link;
  perform public.log_event(v_owner, 'analysis.link_revoke', p_link::text, '{}'::jsonb);
end $$;

-- Estado do link sem devolver nenhum dado (pode ser chamado antes do login).
create or replace function public.analysis_link_state(p_token text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when l.revoked_at is not null then 'revoked' when l.used_at is not null then 'used'
                when l.expires_at <= now() then 'expired' else 'ok' end
      from public.analysis_links l where l.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
  ), 'invalid');
$$;

-- Só o servidor (service role) consome o link: devolve a empresa e a análise e marca o uso. Link usado, vencido ou revogado não abre.
create or replace function public.use_analysis_link(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_l public.analysis_links; v_client uuid;
begin
  select * into v_l from public.analysis_links where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') for update;
  if not found or v_l.revoked_at is not null or v_l.used_at is not null or v_l.expires_at <= now() then raise exception 'invalid_link'; end if;
  update public.analysis_links set used_at = now() where id = v_l.id;
  select client_org into v_client from public.client_analyses where id = v_l.analysis_id;
  perform public.log_event(v_client, 'analysis.link_use', v_l.id::text, '{}'::jsonb);
  return jsonb_build_object('analysis_id', v_l.analysis_id, 'client_org', v_client);
end $$;

create or replace function public.save_internal_sheet(p_analysis uuid, p_notes text, p_opportunities jsonb, p_est_monthly_cents integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  select owner_org into v_owner from public.client_analyses where id = p_analysis;
  if v_owner is null or not public.has_role(v_owner, array['owner']) then raise exception 'forbidden'; end if;
  if jsonb_typeof(coalesce(p_opportunities, '[]'::jsonb)) <> 'array' then raise exception 'invalid_opportunities'; end if;
  insert into public.partner_internal_sheets (analysis_id, owner_org, notes, opportunities, est_monthly_cents, updated_by)
  values (p_analysis, v_owner, p_notes, coalesce(p_opportunities, '[]'::jsonb), p_est_monthly_cents, (select auth.uid()))
  on conflict (analysis_id) do update
    set notes = excluded.notes, opportunities = excluded.opportunities, est_monthly_cents = excluded.est_monthly_cents,
        updated_by = excluded.updated_by, updated_at = now();
end $$;

-- O PDF do cliente só é pedido quando o parceiro pedir (registro; o worker lê este campo).
create or replace function public.request_client_report(p_analysis uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  select owner_org into v_owner from public.client_analyses where id = p_analysis;
  if v_owner is null or not public.has_role(v_owner, array['owner']) then raise exception 'forbidden'; end if;
  update public.client_analyses set pdf_requested_at = coalesce(pdf_requested_at, now()) where id = p_analysis;
  perform public.log_event(v_owner, 'analysis.pdf_request', p_analysis::text, '{}'::jsonb);
end $$;

-- Equipe zera o contador do teste de um CNPJ raiz (risco aceito: e-mail sem confirmação). Fica na auditoria com o motivo.
create or replace function public.staff_reset_trial(p_cnpj_root text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  if p_cnpj_root !~ '^[0-9]{8}$' then raise exception 'invalid_cnpj_root'; end if;
  if char_length(coalesce(trim(p_reason), '')) < 5 then raise exception 'reason_required'; end if;
  update public.trial_usage set generations_used = 0, reset_count = reset_count + 1, last_used_at = now() where cnpj_root = p_cnpj_root;
  if not found then raise exception 'not_found'; end if;
  perform public.log_event(null, 'trial.reset', p_cnpj_root, jsonb_build_object('reason', left(trim(p_reason), 200)));
end $$;

-- Quanto sobra, para a tela mostrar (não decide nada: quem decide são as funções acima).
create or replace function public.analysis_quota(p_owner uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_plan text; v_root text; v_conf timestamptz; v_period date; v_l public.plan_limits; v_used int; v_clients int; v_kind text; v_limit int;
begin
  if not public.has_role(p_owner, array['owner']) then raise exception 'forbidden'; end if;
  select o.plan, o.cnpj_root, o.configured_at into v_plan, v_root, v_conf from public.organizations o where o.id = p_owner;
  select * into v_l from public.plan_limits where plan = v_plan;
  v_period := (date_trunc('month', now() at time zone 'America/Sao_Paulo'))::date;
  select count(*) into v_clients from public.portfolio_clients where owner_org = p_owner;
  if v_plan = 'express' then
    v_kind := 'trial'; v_limit := public.cfg('trial.generations');
    select coalesce((select generations_used from public.trial_usage where cnpj_root = v_root), 0) into v_used;
  elsif v_plan = 'scale' then
    v_kind := 'consult'; v_limit := null; v_used := 0;
  else
    v_kind := 'monthly'; v_limit := v_l.analyses_per_month;
    select count(*) into v_used from public.client_analyses a where a.owner_org = p_owner and a.period = v_period and a.counted;
  end if;
  return jsonb_build_object('plan', v_plan, 'configured', v_conf is not null, 'kind', v_kind, 'limit', v_limit, 'used', v_used,
    'remaining', case when v_limit is null then null else greatest(v_limit - v_used, 0) end,
    'clients_limit', v_l.clients, 'clients_used', v_clients);
end $$;

revoke all on function public.register_client(uuid, uuid), public.register_single_analysis(uuid, uuid),
  public.generate_client_analysis(uuid, uuid, text, boolean, text), public.create_analysis_link(uuid, integer),
  public.revoke_analysis_link(uuid), public.analysis_link_state(text), public.use_analysis_link(text),
  public.save_internal_sheet(uuid, text, jsonb, integer), public.request_client_report(uuid),
  public.staff_reset_trial(text, text), public.analysis_quota(uuid) from public, anon;
grant execute on function public.register_client(uuid, uuid), public.register_single_analysis(uuid, uuid),
  public.generate_client_analysis(uuid, uuid, text, boolean, text), public.create_analysis_link(uuid, integer),
  public.revoke_analysis_link(uuid), public.save_internal_sheet(uuid, text, jsonb, integer), public.request_client_report(uuid),
  public.staff_reset_trial(text, text), public.analysis_quota(uuid) to authenticated;
grant execute on function public.analysis_link_state(text) to anon, authenticated;
revoke execute on function public.use_analysis_link(text) from authenticated;  -- default privileges do Supabase
grant execute on function public.use_analysis_link(text) to service_role;
