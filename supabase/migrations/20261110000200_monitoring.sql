-- E3 (D53, D59): cliente monitorado. Relatório mensal automático e alerta SÓ quando algo muda.
-- Usa o agendador no banco e a fila existentes (novo tipo de job: 'monitor'). Só consultas públicas.
-- Autorização do cliente declarada e registrada; saída fácil por link assinado; o teste grátis não monitora.
--
-- COMO DESFAZER (rodar na ordem):
--   delete from public.jobs where kind = 'monitor';
--   drop function public.monitor_record_run(uuid, jsonb, text[], jsonb), public.monitor_target(uuid), public.schedule_monitoring(integer),
--     public.monitor_stop_signature(uuid), public.stop_monitoring_by_link(uuid, text), public.disable_monitoring(uuid, uuid),
--     public.enable_monitoring(uuid, uuid, text, boolean, text, text);
--   drop table public.monitor_reports, public.monitor_alerts, public.monitor_snapshots, public.monitored_clients;
--   delete from public.app_settings where key = 'monitor_stop_secret';
--   alter table public.jobs drop constraint jobs_kind_check;
--   alter table public.jobs add constraint jobs_kind_check check (kind in ('scan_externo', 'processar', 'relatorio', 'mensal', 'evidencia',
--     'aviso', 'cobranca', 'assinatura', 'dominio', 'varredura_passiva', 'email', 'retencao', 'dossie'));

alter table public.jobs drop constraint jobs_kind_check;
alter table public.jobs add constraint jobs_kind_check
  check (kind in ('scan_externo', 'processar', 'relatorio', 'mensal', 'evidencia', 'aviso',
                  'cobranca', 'assinatura', 'dominio', 'varredura_passiva', 'email', 'retencao', 'dossie', 'monitor'));

-- Segredo do link de "parar de receber" (assinatura HMAC; nunca sai do banco). Cada ambiente gera o seu.
insert into public.app_settings (key, value) values ('monitor_stop_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create table public.monitored_clients (
  client_org        uuid primary key references public.organizations(id) on delete cascade,
  owner_org         uuid not null references public.organizations(id) on delete cascade,
  status            text not null check (status in ('ativo', 'pausado', 'parado')),   -- parado = o próprio cliente pediu para parar
  report_mode       text not null default 'parceiro' check (report_mode in ('direto', 'parceiro')),
  contact_email     text check (char_length(contact_email) <= 254),                    -- único dado pessoal; apagado quando o cliente para
  is_extra          boolean not null default false,                                    -- acima do incluído no plano: só registrado
  authorized_by     uuid not null references auth.users(id),
  authorized_at     timestamptz not null,
  auth_text_version text not null,
  last_scheduled_at timestamptz,
  stopped_at        timestamptz,
  created_at        timestamptz not null default now()
);
create index on public.monitored_clients (owner_org, status);

create table public.monitor_snapshots (
  client_org uuid primary key references public.organizations(id) on delete cascade,
  snapshot   jsonb not null,
  checked_at timestamptz not null default now()
);

-- Um problema já avisado não é avisado de novo enquanto continuar valendo; some da lista quando deixa de valer.
create table public.monitor_alerts (
  client_org        uuid not null references public.organizations(id) on delete cascade,
  fingerprint       text not null,
  first_notified_at timestamptz not null default now(),
  primary key (client_org, fingerprint)
);

create table public.monitor_reports (
  id          uuid primary key default gen_random_uuid(),
  client_org  uuid not null references public.organizations(id) on delete cascade,
  owner_org   uuid not null references public.organizations(id) on delete cascade,
  period      date not null,
  summary     jsonb not null,
  report_mode text not null,
  created_at  timestamptz not null default now(),
  unique (client_org, period)
);
create index on public.monitor_reports (owner_org, period desc);

alter table public.monitored_clients enable row level security;
alter table public.monitor_snapshots enable row level security;
alter table public.monitor_alerts enable row level security;
alter table public.monitor_reports enable row level security;
create policy mc_select on public.monitored_clients for select to authenticated using (public.is_member(owner_org) or public.is_staff());
create policy mr_select on public.monitor_reports for select to authenticated using (public.is_member(owner_org) or public.is_staff());
create policy ms_select on public.monitor_snapshots for select to authenticated
  using (exists (select 1 from public.monitored_clients m where m.client_org = monitor_snapshots.client_org and public.is_member(m.owner_org)) or public.is_staff());
create policy ma_select on public.monitor_alerts for select to authenticated
  using (exists (select 1 from public.monitored_clients m where m.client_org = monitor_alerts.client_org and public.is_member(m.owner_org)) or public.is_staff());
revoke insert, update, delete, truncate on public.monitored_clients, public.monitor_snapshots, public.monitor_alerts, public.monitor_reports from anon, authenticated;
revoke all on public.monitored_clients, public.monitor_snapshots, public.monitor_alerts, public.monitor_reports from anon;

-- ---------------------------------------------------------------------
-- Ligar o monitoramento (o parceiro declara que o cliente autorizou)
-- ---------------------------------------------------------------------
create or replace function public.enable_monitoring(
  p_owner uuid, p_client uuid, p_email text, p_authorized boolean, p_auth_version text, p_report_mode text default 'parceiro'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_plan text; v_included int; v_active int; v_existing public.monitored_clients; v_extra boolean; v_email text := nullif(trim(coalesce(p_email, '')), '');
begin
  if not public.has_role(p_owner, array['owner']) then raise exception 'forbidden'; end if;
  if not coalesce(p_authorized, false) or coalesce(trim(p_auth_version), '') = '' then raise exception 'client_authorization_required'; end if;
  if p_report_mode not in ('direto', 'parceiro') then raise exception 'invalid_mode'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  if p_report_mode = 'direto' and v_email is null then raise exception 'email_required'; end if;
  select o.plan into v_plan from public.organizations o where o.id = p_owner and o.configured_at is not null;
  if not found then raise exception 'config_required'; end if;
  if v_plan = 'express' then raise exception 'trial_cannot_monitor'; end if;     -- o teste grátis não monitora
  if v_plan = 'scale' then raise exception 'consult_required'; end if;
  if not exists (select 1 from public.portfolio_clients where owner_org = p_owner and client_org = p_client) then raise exception 'not_in_portfolio'; end if;

  perform pg_advisory_xact_lock(hashtextextended('monitor:' || p_owner::text, 0));
  select * into v_existing from public.monitored_clients where client_org = p_client;
  if found and v_existing.status = 'parado' then raise exception 'client_opted_out'; end if;
  if found and v_existing.status = 'ativo' then
    update public.monitored_clients set contact_email = v_email, report_mode = p_report_mode where client_org = p_client;
    return jsonb_build_object('extra', v_existing.is_extra, 'already', true);
  end if;

  select l.monitored_included into v_included from public.plan_limits l where l.plan = v_plan;
  select count(*) into v_active from public.monitored_clients where owner_org = p_owner and status = 'ativo';
  v_extra := v_active >= coalesce(v_included, 0);

  insert into public.monitored_clients (client_org, owner_org, status, report_mode, contact_email, is_extra, authorized_by, authorized_at, auth_text_version)
  values (p_client, p_owner, 'ativo', p_report_mode, v_email, v_extra, (select auth.uid()), now(), trim(p_auth_version))
  on conflict (client_org) do update
    set status = 'ativo', report_mode = excluded.report_mode, contact_email = excluded.contact_email, is_extra = excluded.is_extra,
        authorized_by = excluded.authorized_by, authorized_at = excluded.authorized_at, auth_text_version = excluded.auth_text_version, stopped_at = null;
  perform public.log_event(p_owner, 'monitor.enable', p_client::text,
    jsonb_build_object('extra', v_extra, 'mode', p_report_mode, 'text_version', trim(p_auth_version)));
  return jsonb_build_object('extra', v_extra, 'already', false);
end $$;

create or replace function public.disable_monitoring(p_owner uuid, p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_owner, array['owner']) then raise exception 'forbidden'; end if;
  update public.monitored_clients set status = 'pausado' where client_org = p_client and owner_org = p_owner and status = 'ativo';
  perform public.log_event(p_owner, 'monitor.disable', p_client::text, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Parar de receber (link assinado no e-mail; idempotente; apaga o e-mail do cliente)
-- ---------------------------------------------------------------------
create or replace function public.monitor_stop_signature(p_client uuid)
returns text language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(p_client::text, (select value from public.app_settings where key = 'monitor_stop_secret'), 'sha256'), 'hex');
$$;

create or replace function public.stop_monitoring_by_link(p_client uuid, p_sig text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_sig is null or p_sig <> public.monitor_stop_signature(p_client) then return 'invalid'; end if;
  update public.monitored_clients
     set status = 'parado', contact_email = null, stopped_at = coalesce(stopped_at, now())
   where client_org = p_client and status <> 'parado';
  if found then perform public.log_event(p_client, 'monitor.stop', p_client::text, '{}'::jsonb); end if;
  return 'stopped';
end $$;

-- ---------------------------------------------------------------------
-- Agendador (cron/worker): 1 job 'monitor' por cliente ativo a cada intervalo. Sem duplicar sob concorrência.
-- ---------------------------------------------------------------------
create or replace function public.schedule_monitoring(p_interval_days integer default 30)
returns integer language plpgsql set search_path = '' as $$
declare v_c record; v_count int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('sentinela.schedule_monitoring')) then return 0; end if;
  for v_c in
    select m.client_org, m.owner_org
      from public.monitored_clients m join public.organizations o on o.id = m.owner_org
     where m.status = 'ativo' and o.plan <> 'express'
       and (m.last_scheduled_at is null or m.last_scheduled_at <= now() - make_interval(days => p_interval_days))
       and not exists (select 1 from public.jobs j where j.org_id = m.client_org and j.kind = 'monitor' and j.status in ('pendente', 'rodando'))
  loop
    insert into public.jobs (org_id, kind, payload) values (v_c.client_org, 'monitor', jsonb_build_object('owner_org', v_c.owner_org));
    update public.monitored_clients set last_scheduled_at = now() where client_org = v_c.client_org;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- O que o worker precisa para agir (inclui a assinatura do link de parar; o e-mail só vai se estiver ativo).
create or replace function public.monitor_target(p_client uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('status', m.status, 'report_mode', m.report_mode, 'contact_email', m.contact_email, 'owner_org', m.owner_org,
                              'domain', o.domain, 'stop_sig', public.monitor_stop_signature(m.client_org))
      from public.monitored_clients m join public.organizations o on o.id = m.client_org where m.client_org = p_client
  ), jsonb_build_object('status', 'none'));
$$;

-- Registra uma rodada de forma atômica: foto nova, problemas resolvidos saem, problemas NOVOS voltam para avisar, e no máximo
-- um relatório por cliente e mês. Duas rodadas simultâneas nunca avisam o mesmo problema duas vezes.
create or replace function public.monitor_record_run(p_client uuid, p_snapshot jsonb, p_present text[], p_summary jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_m public.monitored_clients; v_first boolean; v_new text[]; v_report uuid; v_period date;
begin
  select * into v_m from public.monitored_clients where client_org = p_client;
  if not found or v_m.status <> 'ativo' then return jsonb_build_object('skipped', true); end if;
  perform pg_advisory_xact_lock(hashtextextended('monitor-run:' || p_client::text, 0));
  v_period := (date_trunc('month', now() at time zone 'America/Sao_Paulo'))::date;
  v_first := not exists (select 1 from public.monitor_snapshots where client_org = p_client);
  insert into public.monitor_snapshots (client_org, snapshot) values (p_client, p_snapshot)
  on conflict (client_org) do update set snapshot = excluded.snapshot, checked_at = now();

  delete from public.monitor_alerts where client_org = p_client and fingerprint <> all (coalesce(p_present, '{}'::text[]));
  with ins as (
    insert into public.monitor_alerts (client_org, fingerprint)
    select p_client, f from unnest(coalesce(p_present, '{}'::text[])) f
    on conflict do nothing returning fingerprint
  ) select coalesce(array_agg(fingerprint), '{}'::text[]) into v_new from ins;

  insert into public.monitor_reports (client_org, owner_org, period, summary, report_mode)
  values (p_client, v_m.owner_org, v_period, coalesce(p_summary, '{}'::jsonb), v_m.report_mode)
  on conflict (client_org, period) do nothing returning id into v_report;

  perform public.log_event(p_client, 'monitor.run', p_client::text, jsonb_build_object('new_alerts', coalesce(array_length(v_new, 1), 0), 'first_run', v_first));
  return jsonb_build_object('skipped', false, 'first_run', v_first, 'new', to_jsonb(v_new), 'report_id', v_report);
end $$;

revoke all on function public.enable_monitoring(uuid, uuid, text, boolean, text, text), public.disable_monitoring(uuid, uuid),
  public.monitor_stop_signature(uuid), public.stop_monitoring_by_link(uuid, text), public.schedule_monitoring(integer),
  public.monitor_target(uuid), public.monitor_record_run(uuid, jsonb, text[], jsonb) from public, anon;
revoke execute on function public.monitor_stop_signature(uuid), public.schedule_monitoring(integer), public.monitor_target(uuid),
  public.monitor_record_run(uuid, jsonb, text[], jsonb) from authenticated;   -- default privileges do Supabase
grant execute on function public.enable_monitoring(uuid, uuid, text, boolean, text, text), public.disable_monitoring(uuid, uuid) to authenticated;
grant execute on function public.stop_monitoring_by_link(uuid, text) to anon, authenticated;
grant execute on function public.monitor_stop_signature(uuid), public.schedule_monitoring(integer), public.monitor_target(uuid),
  public.monitor_record_run(uuid, jsonb, text[], jsonb) to service_role;

-- Agenda no banco (pg_cron), como a verificação mensal. Sem a extensão, o agendador do worker chama a mesma função.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('sentinela-monitor', '30 */6 * * *', 'select public.schedule_monitoring()');
  else
    raise notice 'pg_cron indisponível: o agendador do worker chama schedule_monitoring (SCHEDULER_IN_WORKER=1)';
  end if;
end $$;
-- Para desfazer o agendamento: select cron.unschedule('sentinela-monitor');
