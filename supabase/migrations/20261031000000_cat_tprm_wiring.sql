-- CAT-TPRM, amarração: novo tipo de job (dossiê), resultado da verificação de portas, assinatura da autorização
-- de varredura ativa, destinos de aviso (Slack, Teams, e-mail) e cadastro completo do fornecedor.
-- Mesmos princípios: RLS em toda tabela; escrita só por função security definer ou pelo worker (service role).

-- ---------------------------------------------------------------------
-- 1. Jobs: 'dossie' (inclui os tipos já previstos na migração prova_cyber_commercial)
-- ---------------------------------------------------------------------
alter table public.jobs drop constraint jobs_kind_check;
alter table public.jobs add constraint jobs_kind_check
  check (kind in ('scan_externo', 'processar', 'relatorio', 'mensal', 'evidencia', 'aviso',
                  'cobranca', 'assinatura', 'dominio', 'varredura_passiva', 'email', 'retencao', 'dossie'));

-- ---------------------------------------------------------------------
-- 2. Resultado da verificação de portas (módulo próprio: não mistura com o scan externo)
-- ---------------------------------------------------------------------
alter table public.scan_results drop constraint scan_results_module_check;
alter table public.scan_results add constraint scan_results_module_check
  check (module in ('externo', 'm365', 'windows', 'google', 'portas'));

-- ---------------------------------------------------------------------
-- 3. Autorização assinada da verificação de portas (CLAUDE.md §4.10). Vale 1 ano; o worker confere a data.
-- ---------------------------------------------------------------------
create or replace function public.sign_active_scan(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if exists (select 1 from public.authorizations a
              where a.org_id = p_org and a.kind = 'scan_ativo' and a.accepted_at > now() - interval '1 year') then
    return;
  end if;
  insert into public.authorizations (org_id, kind, doc_version, accepted_by, ip)
  values (p_org, 'scan_ativo', '1.0', (select auth.uid()), public.request_ip());
  perform public.log_event(p_org, 'scan_ativo.sign', p_org::text, '{}'::jsonb);
end $$;
revoke all on function public.sign_active_scan(uuid) from public, anon;
grant execute on function public.sign_active_scan(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Destinos de aviso. A URL do webhook é um segredo: só dono/TI lê, e a escrita passa pela função (que valida o host).
-- ---------------------------------------------------------------------
create table public.org_notification_targets (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  kind        text not null check (kind in ('slack', 'teams', 'email')),
  value       text not null check (char_length(value) between 6 and 500),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  unique (org_id, kind, value)
);
create index on public.org_notification_targets (org_id);
alter table public.org_notification_targets enable row level security;
create policy ont_select on public.org_notification_targets for select to authenticated
  using (public.has_role(org_id, array['owner', 'ti']) or public.is_staff());
revoke all on public.org_notification_targets from anon, authenticated;
grant select on public.org_notification_targets to authenticated;

create or replace function public.add_notification_target(p_org uuid, p_kind text, p_value text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v text := trim(coalesce(p_value, ''));
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if (select count(*) from public.org_notification_targets where org_id = p_org) >= 5 then raise exception 'limit_targets'; end if;
  if not (
    (p_kind = 'slack' and v ~ '^https://hooks\.slack\.com/services/[A-Za-z0-9/_-]{10,200}$')
    or (p_kind = 'teams' and v ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.(webhook\.office\.com|webhook\.office365\.com|logic\.azure\.com)/[A-Za-z0-9/_.?=&%-]{10,255}$')
    or (p_kind = 'email' and v ~ '^[^@[:space:]]{1,64}@[^@[:space:]]+\.[^@[:space:]]{2,}$')
  ) then raise exception 'invalid_target'; end if;
  insert into public.org_notification_targets (org_id, kind, value, created_by) values (p_org, p_kind, v, (select auth.uid()))
  returning id into v_id;
  perform public.log_event(p_org, 'notification_target.add', p_kind, '{}'::jsonb);  -- sem o valor: a URL é segredo
  return v_id;
end $$;
revoke all on function public.add_notification_target(uuid, text, text) from public, anon;
grant execute on function public.add_notification_target(uuid, text, text) to authenticated;

create or replace function public.remove_notification_target(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  select org_id into v_org from public.org_notification_targets where id = p_id;
  if v_org is null or not public.has_role(v_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  delete from public.org_notification_targets where id = p_id;
  perform public.log_event(v_org, 'notification_target.remove', p_id::text, '{}'::jsonb);
end $$;
revoke all on function public.remove_notification_target(uuid) from public, anon;
grant execute on function public.remove_notification_target(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Dossiê de ciberseguro: o dono/TI pede, o worker gera (job 'dossie') e grava em reports (kind 'dossie')
-- ---------------------------------------------------------------------
create or replace function public.request_dossier(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_assessment uuid;
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_can_use_vault(p_org) then raise exception 'plan_required'; end if;
  if exists (select 1 from public.jobs where org_id = p_org and kind = 'dossie' and status in ('pendente', 'rodando')) then
    return;  -- já há um sendo gerado
  end if;
  if (select count(*) from public.jobs where org_id = p_org and kind = 'dossie' and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited';
  end if;
  select id into v_assessment from public.assessments where org_id = p_org and status = 'concluido' order by created_at desc limit 1;
  if v_assessment is null then raise exception 'no_assessment'; end if;
  insert into public.jobs (org_id, assessment_id, kind) values (p_org, v_assessment, 'dossie');
  perform public.log_event(p_org, 'dossier.request', p_org::text, '{}'::jsonb);
end $$;
revoke all on function public.request_dossier(uuid) from public, anon;
grant execute on function public.request_dossier(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Fornecedor: CNPJ e e-mail de contato (opcionais no banco; a tela pede). add_vendor passa a ter 6 parâmetros.
-- ---------------------------------------------------------------------
alter table public.vendor_organizations
  add column cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  add column contact_email text check (contact_email is null or (char_length(contact_email) <= 254 and contact_email ~ '^[^@[:space:]]{1,64}@[^@[:space:]]+\.[^@[:space:]]{2,}$'));

drop function public.add_vendor(uuid, text, text, text);
create or replace function public.add_vendor(
  p_org uuid, p_name text, p_domain text, p_criticality text, p_cnpj text default null, p_email text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_can_use_tprm(p_org) then raise exception 'plan_required'; end if;
  if (select count(*) from public.vendor_organizations where organization_id = p_org) >= 200 then raise exception 'limit_vendors'; end if;
  insert into public.vendor_organizations (organization_id, name, domain, criticality, cnpj, contact_email, created_by)
  values (p_org, trim(p_name), lower(trim(p_domain)), coalesce(p_criticality, 'media'),
          nullif(regexp_replace(coalesce(p_cnpj, ''), '[^0-9]', '', 'g'), ''), nullif(lower(trim(coalesce(p_email, ''))), ''),
          (select auth.uid()))
  returning id into v_id;
  perform public.log_event(p_org, 'vendor.add', v_id::text, '{}'::jsonb);
  return v_id;
end $$;
revoke all on function public.add_vendor(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.add_vendor(uuid, text, text, text, text, text) to authenticated;
