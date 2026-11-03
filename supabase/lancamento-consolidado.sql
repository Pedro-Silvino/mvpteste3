-- Sentinela: consolidado de lançamento para colar no SQL Editor do projeto sentinela-mvp (gcysfzzpiwospnmwkcar).
-- Já aplicadas no remoto: init, fix_security_definer_execute_grants, request_plan. NÃO inclui prova_cyber_commercial.
-- Ordem: features, partners, cat_tprm_core, cat_tprm_wiring, launch_plans. Tudo numa transação: se algo falhar, nada é aplicado.
begin;

-- =================== 20261022000000_features ===================
-- Funcionalidades do painel: dados da empresa, staff (plano e alertas), SOS, evidência e pedido de documentos.
-- Princípios do init mantidos: RLS em tudo, escrita sensível só por função com security definer que valida o usuário.

-- Plano pago? (usado nas políticas de evidência e nos pedidos de documento)
create or replace function public.org_is_paid(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan <> 'express');
$$;
revoke execute on function public.org_is_paid(uuid) from public, anon;
grant execute on function public.org_is_paid(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 1. Dados da empresa (o dono completa depois do diagnóstico; o CNPJ só muda por aqui)
-- ---------------------------------------------------------------------
create or replace function public.update_organization_profile(
  p_org uuid, p_name text, p_cnpj text, p_sector text, p_employees_range text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cnpj text := nullif(regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g'), '');
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if v_cnpj is not null and v_cnpj !~ '^[0-9]{14}$' then raise exception 'invalid_cnpj'; end if;
  update public.organizations
     set name = trim(p_name), cnpj = v_cnpj,
         sector = nullif(trim(coalesce(p_sector, '')), ''),
         employees_range = nullif(trim(coalesce(p_employees_range, '')), '')
   where id = p_org;
  perform public.log_event(p_org, 'org.profile_update', p_org::text, '{}'::jsonb);
end $$;
revoke all on function public.update_organization_profile(uuid, text, text, text, text) from public, anon;
grant execute on function public.update_organization_profile(uuid, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Staff: ativar plano e resolver alerta (quem muda organizations.plan é a equipe, nunca o cliente)
-- ---------------------------------------------------------------------
create or replace function public.staff_set_plan(p_org uuid, p_plan text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  if p_plan not in ('express', 'essencial', 'dossie', '360') then raise exception 'invalid_plan'; end if;
  update public.organizations set plan = p_plan where id = p_org;
  if not found then raise exception 'not_found'; end if;
  update public.alerts set resolved_at = now()
   where org_id = p_org and resolved_at is null and message like 'Pedido de proposta:%';
  perform public.log_event(p_org, 'plan.set', p_org::text, jsonb_build_object('plan', p_plan));
end $$;

create or replace function public.staff_resolve_alert(p_alert uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  update public.alerts set resolved_at = now() where id = p_alert and resolved_at is null returning org_id into v_org;
  if v_org is not null then
    perform public.log_event(v_org, 'alert.resolve', p_alert::text, '{}'::jsonb);
  end if;
end $$;

revoke all on function public.staff_set_plan(uuid, text) from public, anon;
revoke all on function public.staff_resolve_alert(uuid) from public, anon;
grant execute on function public.staff_set_plan(uuid, text) to authenticated;
grant execute on function public.staff_resolve_alert(uuid) to authenticated;

-- Novos tipos de job: 'evidencia' (o worker confere e registra o arquivo) e 'aviso' (e-mail para a equipe).
alter table public.jobs drop constraint jobs_kind_check;
alter table public.jobs add constraint jobs_kind_check
  check (kind in ('scan_externo', 'processar', 'relatorio', 'mensal', 'evidencia', 'aviso'));

-- ---------------------------------------------------------------------
-- 3. SOS: abre o incidente e avisa a equipe (alerta crítico + e-mail pelo worker). Qualquer membro pode abrir,
--    até 3 por empresa por hora (evita uma enxurrada de alertas críticos).
-- ---------------------------------------------------------------------
create or replace function public.open_incident(p_org uuid, p_description text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_member(p_org) then raise exception 'forbidden'; end if;
  if (select count(*) from public.incidents where org_id = p_org and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'rate_limited';
  end if;
  insert into public.incidents (org_id, opened_by, description)
  values (p_org, (select auth.uid()), trim(p_description))
  returning id into v_id;
  insert into public.alerts (org_id, severity, message)
  values (p_org, 'critico', 'SOS: incidente aberto pelo cliente (chamado ' || left(v_id::text, 8) || ')');
  -- o e-mail leva só o número do chamado; a descrição fica no /staff (pode ter dado sensível)
  insert into public.jobs (org_id, kind, payload)
  values (p_org, 'aviso', jsonb_build_object('tipo', 'sos', 'chamado', left(v_id::text, 8)));
  perform public.log_event(p_org, 'incident.open', v_id::text, '{}'::jsonb);
  return v_id;
end $$;
revoke all on function public.open_incident(uuid, text) from public, anon;
grant execute on function public.open_incident(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Evidência: registro de cada arquivo enviado. Só o worker (service role) grava a linha, depois de ler o
--    arquivo do bucket, conferir o tipo real e calcular o SHA-256. O cliente nunca informa o hash.
-- ---------------------------------------------------------------------
create table public.evidence (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  control_id   text not null references public.controls(id),
  storage_path text not null unique,
  file_name    text not null check (char_length(file_name) between 1 and 120),
  mime         text not null check (mime in ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes   int  not null check (size_bytes between 1 and 10485760),
  sha256       text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  uploaded_by  uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now()
);
create index on public.evidence (org_id, control_id);
alter table public.evidence enable row level security;

create policy ev_select on public.evidence for select to authenticated
  using (public.is_member(org_id) or public.is_staff());
-- Sem política de INSERT e sem grant: o cliente não grava a linha (nem com hash inventado).
revoke insert, update, delete on public.evidence from authenticated;

-- O cliente (dono/TI, plano pago) pede o registro de um arquivo que já subiu para a pasta {org}/{controle}/.
create or replace function public.request_evidence_registration(p_org uuid, p_control text, p_path text, p_file_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_is_paid(p_org) then raise exception 'plan_required'; end if;
  if coalesce(p_control, '') !~ '^C[0-9]{2}$' then raise exception 'invalid_control'; end if;
  if p_path is null or p_path not like p_org::text || '/' || p_control || '/%'
     or p_path like '%..%' or position('/' in substr(p_path, char_length(p_org::text || '/' || p_control || '/') + 1)) > 0 then
    raise exception 'invalid_path';
  end if;
  insert into public.jobs (org_id, kind, payload)
  values (p_org, 'evidencia', jsonb_build_object(
    'path', p_path, 'control', p_control,
    'file_name', left(trim(coalesce(p_file_name, '')), 120), 'uploaded_by', (select auth.uid())));
  perform public.log_event(p_org, 'evidence.request', p_path, '{}'::jsonb);
end $$;
revoke all on function public.request_evidence_registration(uuid, text, text, text) from public, anon;
grant execute on function public.request_evidence_registration(uuid, text, text, text) to authenticated;

-- Diagnóstico que deu erro: dono/TI pede de novo (volta para 'processando' e ganha um job novo).
create or replace function public.retry_assessment(p_assessment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select id, org_id, kind into a from public.assessments where id = p_assessment and status = 'erro';
  if a.id is null or not public.has_role(a.org_id, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  update public.assessments set status = 'processando' where id = a.id;
  insert into public.jobs (org_id, assessment_id, kind, payload)
  values (a.org_id, a.id,
          case when a.kind = 'mensal' then 'mensal' else 'processar' end,
          case when a.kind = 'completo' then '{"completo": true}'::jsonb else '{}'::jsonb end);
  perform public.log_event(a.org_id, 'assessment.retry', a.id::text, '{}'::jsonb);
end $$;
revoke all on function public.retry_assessment(uuid) from public, anon;
grant execute on function public.retry_assessment(uuid) to authenticated;

-- O upload no Storage também passa a exigir plano pago.
drop policy storage_evidence_insert on storage.objects;
create policy storage_evidence_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidence'
    and exists (select 1 from public.memberships m
                where m.user_id = (select auth.uid())
                  and m.role in ('owner', 'ti')
                  and m.org_id::text = (storage.foldername(name))[1]
                  and public.org_is_paid(m.org_id))
  );

-- ---------------------------------------------------------------------
-- 5. Documentos: o dono pede, o worker gera (job 'relatorio') e grava em public.documents
-- ---------------------------------------------------------------------
create or replace function public.request_document(p_org uuid, p_kind text, p_params jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text := left(trim(coalesce(p_params ->> 'responsavel', '')), 120);
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if not public.org_is_paid(p_org) then raise exception 'plan_required'; end if;
  if p_kind not in ('politica', 'plano_incidente', 'designacao') then raise exception 'invalid_kind'; end if;
  if p_kind = 'designacao' and char_length(v_name) < 3 then raise exception 'responsavel_required'; end if;
  -- um pedido em andamento por tipo de documento
  if exists (select 1 from public.jobs
             where org_id = p_org and kind = 'relatorio' and status in ('pendente', 'rodando')
               and payload ->> 'document' = p_kind) then
    return;
  end if;
  insert into public.jobs (org_id, kind, payload)
  values (p_org, 'relatorio', jsonb_build_object('document', p_kind, 'responsavel', v_name));
  perform public.log_event(p_org, 'document.request', p_kind, '{}'::jsonb);
end $$;
revoke all on function public.request_document(uuid, text, jsonb) from public, anon;
grant execute on function public.request_document(uuid, text, jsonb) to authenticated;


-- =================== 20261026000000_partners ===================
-- Programa de corretores: cadastro do corretor, vínculo de usuários, autorização do cliente para compartilhar o
-- diagnóstico, painel de clientes indicados e evidência liberada para cliente indicado (mesmo no plano grátis).
-- Princípios mantidos: RLS em tudo; leitura sensível só por função security definer que valida o usuário (D06);
-- o corretor só vê dados da empresa depois que o dono da empresa autoriza (LGPD), e isso pode ser revogado.

-- ---------------------------------------------------------------------
-- 1. Corretora: SUSEP opcional e vínculo de usuários
-- ---------------------------------------------------------------------
alter table public.partners
  add column susep text check (susep is null or susep ~ '^[0-9]{1,20}$'),
  add column created_by uuid references auth.users(id);

create table public.partner_members (
  partner_id  uuid not null references public.partners(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'owner' check (role in ('owner', 'member')),
  created_at  timestamptz not null default now(),
  primary key (partner_id, user_id)
);
create index on public.partner_members (user_id);
alter table public.partner_members enable row level security;
create policy pm_select on public.partner_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());
revoke insert, update, delete on public.partner_members from authenticated;

-- Autorização do cliente: sem linha ativa aqui, o corretor não vê nada além do domínio e da etapa.
create table public.partner_shares (
  org_id      uuid primary key references public.organizations(id) on delete cascade,
  partner_id  uuid not null references public.partners(id) on delete cascade,
  granted_by  uuid not null references auth.users(id),
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz
);
alter table public.partner_shares enable row level security;
create policy ps_select on public.partner_shares for select to authenticated
  using (public.is_member(org_id) or public.is_staff());
revoke insert, update, delete on public.partner_shares from authenticated;

create or replace function public.is_partner_member(p_partner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.partner_members m where m.partner_id = p_partner and m.user_id = (select auth.uid()));
$$;
revoke execute on function public.is_partner_member(uuid) from public, anon;
grant execute on function public.is_partner_member(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Cadastro do corretor (conta permanente; sessão anônima não vale)
-- ---------------------------------------------------------------------
create or replace function public.register_partner(p_name text, p_kind text, p_susep text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_base text;
  v_code text;
  v_partner uuid;
  v_susep text := nullif(trim(coalesce(p_susep, '')), '');
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 3 or char_length(trim(p_name)) > 120 then raise exception 'invalid_name'; end if;
  if p_kind not in ('corretor', 'msp') then raise exception 'invalid_kind'; end if;
  if v_susep is not null and v_susep !~ '^[0-9]{1,20}$' then raise exception 'invalid_susep'; end if;
  if exists (select 1 from public.partner_members where user_id = v_uid) then raise exception 'already_partner'; end if;

  -- código do link de indicação: nome sem acento/símbolos + sufixo aleatório (não adivinhável)
  v_base := left(regexp_replace(lower(translate(trim(p_name),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
    '[^a-z0-9]+', '-', 'g'), 24);
  v_base := trim(both '-' from v_base);
  if char_length(v_base) < 2 then v_base := 'corretor'; end if;
  loop
    v_code := v_base || '-' || substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6);
    exit when not exists (select 1 from public.partners where code = v_code);
  end loop;

  insert into public.partners (code, name, kind, susep, created_by)
  values (v_code, trim(p_name), p_kind, v_susep, v_uid)
  returning id into v_partner;
  insert into public.partner_members (partner_id, user_id, role) values (v_partner, v_uid, 'owner');
  perform public.log_event(null, 'partner.register', v_partner::text, jsonb_build_object('kind', p_kind));
  return v_code;
end $$;
revoke all on function public.register_partner(text, text, text) from public, anon;
grant execute on function public.register_partner(text, text, text) to authenticated;

-- Nome da corretora pelo código do link (para a tela de consentimento, antes do login). Só devolve o nome.
create or replace function public.partner_name_by_code(p_code text)
returns text language sql stable security definer set search_path = '' as $$
  select p.name from public.partners p where p.code = lower(trim(coalesce(p_code, ''))) and p.active;
$$;
revoke all on function public.partner_name_by_code(text) from public;
grant execute on function public.partner_name_by_code(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Autorização do cliente (dono da empresa)
-- ---------------------------------------------------------------------
create or replace function public.grant_partner_share(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_partner uuid;
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  select partner_id into v_partner from public.organizations where id = p_org;
  if v_partner is null then raise exception 'no_partner'; end if;
  insert into public.partner_shares (org_id, partner_id, granted_by)
  values (p_org, v_partner, (select auth.uid()))
  on conflict (org_id) do update
    set partner_id = excluded.partner_id, granted_by = excluded.granted_by, granted_at = now(), revoked_at = null
    where public.partner_shares.revoked_at is not null;  -- já ativa: não muda nada (nem a data)
  perform public.log_event(p_org, 'partner_share.grant', v_partner::text, '{}'::jsonb);
end $$;

create or replace function public.revoke_partner_share(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  update public.partner_shares set revoked_at = now() where org_id = p_org and revoked_at is null;
  perform public.log_event(p_org, 'partner_share.revoke', p_org::text, '{}'::jsonb);
end $$;

-- O cliente vê quem é o corretor e se já autorizou.
create or replace function public.org_partner_status(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_member(p_org) then raise exception 'forbidden'; end if;
  select jsonb_build_object(
           'name', p.name,
           'shared', exists (select 1 from public.partner_shares s where s.org_id = o.id and s.revoked_at is null))
    into r
    from public.organizations o join public.partners p on p.id = o.partner_id
   where o.id = p_org;
  return r;  -- nulo = empresa sem corretor
end $$;

revoke all on function public.grant_partner_share(uuid) from public, anon;
revoke all on function public.revoke_partner_share(uuid) from public, anon;
revoke all on function public.org_partner_status(uuid) from public, anon;
grant execute on function public.grant_partner_share(uuid) to authenticated;
grant execute on function public.revoke_partner_share(uuid) to authenticated;
grant execute on function public.org_partner_status(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Painel do corretor. Nunca devolve CNPJ, e-mail, nome de pessoa nem o arquivo da evidência.
-- ---------------------------------------------------------------------
-- Fotografia de uma empresa autorizada (uso interno; sem EXECUTE para o cliente).
create or replace function public.partner_client_snapshot(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_asmt record;
  v_controls jsonb := '{}'::jsonb;
  v_evidence jsonb := '[]'::jsonb;
  v_devices int := 0;
  v_ext jsonb;
begin
  select id, kind, status, score, external_score, completed_at into v_asmt
    from public.assessments where org_id = p_org and status = 'concluido'
   order by created_at desc limit 1;
  if v_asmt.id is not null then
    select coalesce(jsonb_object_agg(control_id, status), '{}'::jsonb) into v_controls
      from public.control_results where assessment_id = v_asmt.id;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'control_id', control_id, 'file_name', file_name, 'created_at', created_at, 'sha256', left(sha256, 12))
           order by created_at desc), '[]'::jsonb) into v_evidence
    from public.evidence where org_id = p_org;
  select count(distinct device_ref) into v_devices
    from public.scan_results where org_id = p_org and module = 'windows' and device_ref is not null;
  select summary -> 'checks' into v_ext
    from public.scan_results where org_id = p_org and module = 'externo' order by received_at desc limit 1;
  return jsonb_build_object(
    'score', v_asmt.score,
    'external_score', v_asmt.external_score,
    'assessment_kind', v_asmt.kind,
    'completed_at', v_asmt.completed_at,
    'controls', v_controls,
    'evidence', v_evidence,
    'collector_devices', v_devices,
    'external_checks', v_ext);
end $$;
revoke all on function public.partner_client_snapshot(uuid) from public, anon, authenticated;

create or replace function public.my_partner_id()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  select m.partner_id into v
    from public.partner_members m join public.partners p on p.id = m.partner_id
   where m.user_id = (select auth.uid()) and p.active;
  if v is null then raise exception 'forbidden'; end if;
  return v;
end $$;
revoke all on function public.my_partner_id() from public, anon, authenticated;

create or replace function public.partner_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner uuid := public.my_partner_id();
  v_info jsonb;
  v_clients jsonb;
begin
  select jsonb_build_object('name', name, 'code', code, 'kind', kind) into v_info from public.partners where id = v_partner;
  select coalesce(jsonb_agg(row order by created desc), '[]'::jsonb) into v_clients from (
    select o.created_at as created,
           jsonb_build_object(
             'org_id', o.id, 'domain', o.domain, 'created_at', o.created_at,
             'shared', (s.org_id is not null and s.revoked_at is null),
             'stage', case
                        when a.status = 'concluido' then 'concluido'
                        when a.status in ('processando') then 'processando'
                        else 'iniciado' end
           ) || case when s.org_id is not null and s.revoked_at is null
                     then public.partner_client_snapshot(o.id) - 'external_checks' - 'evidence' || jsonb_build_object(
                            'evidence_controls', (select coalesce(jsonb_agg(distinct e.control_id), '[]'::jsonb) from public.evidence e where e.org_id = o.id))
                     else '{}'::jsonb end as row
      from public.organizations o
      left join public.partner_shares s on s.org_id = o.id and s.partner_id = v_partner
      left join lateral (
        select status from public.assessments x where x.org_id = o.id and x.kind = 'express' order by created_at desc limit 1
      ) a on true
     where o.partner_id = v_partner
  ) t;
  return jsonb_build_object('partner', v_info, 'clients', v_clients);
end $$;

create or replace function public.partner_client_detail(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_partner uuid := public.my_partner_id();
  v_org record;
begin
  select o.id, o.domain, o.name, o.sector, o.employees_range, o.plan, o.created_at into v_org
    from public.organizations o
    join public.partner_shares s on s.org_id = o.id and s.revoked_at is null and s.partner_id = v_partner
   where o.id = p_org and o.partner_id = v_partner;
  if v_org.id is null then raise exception 'forbidden'; end if;
  perform public.log_event(p_org, 'partner.view_client', v_partner::text, '{}'::jsonb);
  return jsonb_build_object(
    'org_id', v_org.id, 'domain', v_org.domain, 'name', v_org.name, 'sector', v_org.sector,
    'employees_range', v_org.employees_range, 'plan', v_org.plan, 'created_at', v_org.created_at
  ) || public.partner_client_snapshot(p_org);
end $$;

revoke all on function public.partner_overview() from public, anon;
revoke all on function public.partner_client_detail(uuid) from public, anon;
grant execute on function public.partner_overview() to authenticated;
grant execute on function public.partner_client_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Equipe ativa/desativa corretora (desativada: perde o painel e o link deixa de atribuir clientes)
-- ---------------------------------------------------------------------
create or replace function public.staff_set_partner_active(p_partner uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  update public.partners set active = p_active where id = p_partner;
  if not found then raise exception 'not_found'; end if;
  perform public.log_event(null, 'partner.set_active', p_partner::text, jsonb_build_object('active', p_active));
end $$;
revoke all on function public.staff_set_partner_active(uuid, boolean) from public, anon;
grant execute on function public.staff_set_partner_active(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Evidência: liberada para plano pago OU empresa indicada por corretor.
--    (Substitui a exigência de plano pago da migração features; só o worker grava a linha, como antes.)
-- ---------------------------------------------------------------------
create or replace function public.org_can_collect_evidence(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and (o.plan <> 'express' or o.partner_id is not null));
$$;
revoke execute on function public.org_can_collect_evidence(uuid) from public, anon;
grant execute on function public.org_can_collect_evidence(uuid) to authenticated;

drop policy storage_evidence_insert on storage.objects;
create policy storage_evidence_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidence'
    and exists (select 1 from public.memberships m
                where m.user_id = (select auth.uid())
                  and m.role in ('owner', 'ti')
                  and m.org_id::text = (storage.foldername(name))[1]
                  and public.org_can_collect_evidence(m.org_id))
  );

create or replace function public.request_evidence_registration(p_org uuid, p_control text, p_path text, p_file_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_can_collect_evidence(p_org) then raise exception 'plan_required'; end if;
  if coalesce(p_control, '') !~ '^C[0-9]{2}$' then raise exception 'invalid_control'; end if;
  if p_path is null or p_path not like p_org::text || '/' || p_control || '/%'
     or p_path like '%..%' or position('/' in substr(p_path, char_length(p_org::text || '/' || p_control || '/') + 1)) > 0 then
    raise exception 'invalid_path';
  end if;
  insert into public.jobs (org_id, kind, payload)
  values (p_org, 'evidencia', jsonb_build_object(
    'path', p_path, 'control', p_control,
    'file_name', left(trim(coalesce(p_file_name, '')), 120), 'uploaded_by', (select auth.uid())));
  perform public.log_event(p_org, 'evidence.request', p_path, '{}'::jsonb);
end $$;


-- =================== 20261030000000_cat_tprm_core ===================
-- CAT-TPRM, ciclo 1: tiers B2B, cofre de evidências imutável (WORM) e módulo de fornecedores (TPRM).
-- Princípios mantidos: RLS em toda tabela; escrita sensível só por função security definer ou pelo worker (service role);
-- fornecedor (sem login) acessa só o próprio assessment, por token de uso único guardado como hash.

-- ---------------------------------------------------------------------
-- 1. Tiers B2B (core, pro, scale). Os valores antigos continuam válidos até o Pedro definir a migração comercial
--    (o código existente usa 'express' como "grátis" e "<> express" como "pago").
-- ---------------------------------------------------------------------
alter table public.organizations drop constraint organizations_plan_check;
alter table public.organizations add constraint organizations_plan_check
  check (plan in ('express', 'essencial', 'dossie', '360', 'core', 'pro', 'scale'));

create or replace function public.org_can_use_vault(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan in ('pro', 'scale', 'dossie', '360'));
$$;
revoke execute on function public.org_can_use_vault(uuid) from public, anon;
grant execute on function public.org_can_use_vault(uuid) to authenticated;

create or replace function public.org_can_use_tprm(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan in ('scale', '360'));
$$;
revoke execute on function public.org_can_use_tprm(uuid) from public, anon;
grant execute on function public.org_can_use_tprm(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Cofre de evidências (WORM: grava uma vez, lê quantas vezes quiser)
-- ---------------------------------------------------------------------
create table public.evidence_vault (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete restrict,
  title             text not null check (char_length(title) between 3 and 160),
  category          text not null check (category in ('politica', 'backup', 'mfa', 'patch', 'continuidade', 'treinamento', 'contrato', 'laudo', 'outro')),
  file_path         text not null check (file_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._/-]{1,255}$' and file_path not like '%..%'),
  file_hash_sha256  text not null check (file_hash_sha256 ~ '^[a-f0-9]{64}$'),
  metadata          jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 8192),
  created_at        timestamptz not null default now(),
  created_by        uuid references auth.users(id),
  check (split_part(file_path, '/', 1) = organization_id::text)
);
create index on public.evidence_vault (organization_id, category, created_at desc);
create index on public.evidence_vault (file_hash_sha256);
alter table public.evidence_vault enable row level security;
create policy vault_select on public.evidence_vault for select to authenticated
  using (public.is_member(organization_id) or public.is_staff());
-- Sem política de insert/update/delete: a escrita passa só por vault_register (abaixo) ou pelo worker (service role).
revoke all on public.evidence_vault from anon, authenticated;
grant select on public.evidence_vault to authenticated;

create or replace function public.evidence_vault_worm()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'WORM Violation: Evidence cannot be modified or deleted';
end $$;

create trigger evidence_vault_no_change
  before update or delete on public.evidence_vault
  for each row execute function public.evidence_vault_worm();
create trigger evidence_vault_no_truncate
  before truncate on public.evidence_vault
  for each statement execute function public.evidence_vault_worm();

-- Registro de uma evidência (o hash é calculado pelo servidor que recebeu o arquivo; aqui só se valida e grava).
create or replace function public.vault_register(
  p_org uuid, p_title text, p_category text, p_file_path text, p_hash text, p_metadata jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_can_use_vault(p_org) then raise exception 'plan_required'; end if;
  insert into public.evidence_vault (organization_id, title, category, file_path, file_hash_sha256, metadata, created_by)
  values (p_org, trim(p_title), p_category, p_file_path, lower(p_hash), coalesce(p_metadata, '{}'::jsonb), (select auth.uid()))
  returning id into v_id;
  perform public.log_event(p_org, 'vault.register', v_id::text, jsonb_build_object('category', p_category, 'sha256', lower(p_hash)));
  return v_id;
end $$;
revoke all on function public.vault_register(uuid, text, text, text, text, jsonb) from public, anon;
grant execute on function public.vault_register(uuid, text, text, text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 3. TPRM: fornecedores, avaliações e provas
-- ---------------------------------------------------------------------
create table public.vendor_organizations (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  name              text not null check (char_length(name) between 2 and 160),
  domain            text not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  criticality       text not null default 'media' check (criticality in ('baixa', 'media', 'alta')),
  status            text not null default 'convidado' check (status in ('convidado', 'em_andamento', 'concluido', 'homologado', 'reprovado')),
  tprm_score        int check (tprm_score between 0 and 100),
  last_assessed_at  timestamptz,
  created_by        uuid references auth.users(id),
  created_at        timestamptz not null default now(),
  unique (organization_id, domain)
);
create index on public.vendor_organizations (organization_id);
alter table public.vendor_organizations enable row level security;
create policy vendor_select on public.vendor_organizations for select to authenticated
  using (public.is_member(organization_id) or public.is_staff());
revoke all on public.vendor_organizations from anon, authenticated;
grant select on public.vendor_organizations to authenticated;

create table public.vendor_assessments (
  id                uuid primary key default gen_random_uuid(),
  vendor_id         uuid not null references public.vendor_organizations(id) on delete cascade,
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  token_hash        text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  token_expires_at  timestamptz not null default now() + interval '30 days',
  revoked_at        timestamptz,
  status            text not null default 'pendente' check (status in ('pendente', 'enviada', 'expirada')),
  answers           jsonb not null default '{}'::jsonb check (pg_column_size(answers) <= 32768),
  answers_score     int check (answers_score between 0 and 100),
  external_score    int check (external_score between 0 and 100),
  tprm_score        int check (tprm_score between 0 and 100),
  submitted_at      timestamptz,
  created_by        uuid references auth.users(id),
  created_at        timestamptz not null default now()
);
create index on public.vendor_assessments (vendor_id, created_at desc);
create index on public.vendor_assessments (organization_id);
alter table public.vendor_assessments enable row level security;
-- O token_hash nunca sai pela API: a coluna não é concedida ao cliente.
create policy vassess_select on public.vendor_assessments for select to authenticated
  using (public.is_member(organization_id) or public.is_staff());
revoke all on public.vendor_assessments from anon, authenticated;
grant select (id, vendor_id, organization_id, token_expires_at, revoked_at, status, answers_score, external_score,
              tprm_score, submitted_at, created_at) on public.vendor_assessments to authenticated;

create table public.vendor_evidence_links (
  id                uuid primary key default gen_random_uuid(),
  assessment_id     uuid not null references public.vendor_assessments(id) on delete cascade,
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  control_id        text not null check (control_id ~ '^C[0-9]{2}$'),
  file_name         text not null check (char_length(file_name) between 1 and 160),
  file_path         text not null check (file_path ~ '^[0-9a-f-]{36}/vendors/[A-Za-z0-9._/-]{1,255}$' and file_path not like '%..%'),
  file_hash_sha256  text not null check (file_hash_sha256 ~ '^[a-f0-9]{64}$'),
  vault_id          uuid references public.evidence_vault(id) on delete restrict,
  created_at        timestamptz not null default now(),
  check (split_part(file_path, '/', 1) = organization_id::text)
);
create index on public.vendor_evidence_links (assessment_id);
create index on public.vendor_evidence_links (organization_id);
alter table public.vendor_evidence_links enable row level security;
create policy vlink_select on public.vendor_evidence_links for select to authenticated
  using (public.is_member(organization_id) or public.is_staff());
-- Gravação só pelo servidor (rota do portal que valida o token e calcula o hash).
revoke all on public.vendor_evidence_links from anon, authenticated;
grant select on public.vendor_evidence_links to authenticated;

-- ---------------------------------------------------------------------
-- 4. Funções do TPRM
-- ---------------------------------------------------------------------
create or replace function public.add_vendor(p_org uuid, p_name text, p_domain text, p_criticality text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_can_use_tprm(p_org) then raise exception 'plan_required'; end if;
  if (select count(*) from public.vendor_organizations where organization_id = p_org) >= 200 then raise exception 'limit_vendors'; end if;
  insert into public.vendor_organizations (organization_id, name, domain, criticality, created_by)
  values (p_org, trim(p_name), lower(trim(p_domain)), coalesce(p_criticality, 'media'), (select auth.uid()))
  returning id into v_id;
  perform public.log_event(p_org, 'vendor.add', v_id::text, '{}'::jsonb);
  return v_id;
end $$;
revoke all on function public.add_vendor(uuid, text, text, text) from public, anon;
grant execute on function public.add_vendor(uuid, text, text, text) to authenticated;

-- Gera o convite do fornecedor. O token aparece uma vez; no banco fica só o SHA-256.
create or replace function public.create_vendor_assessment(p_vendor uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_token text;
begin
  select organization_id into v_org from public.vendor_organizations where id = p_vendor;
  if v_org is null or not public.has_role(v_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_can_use_tprm(v_org) then raise exception 'plan_required'; end if;
  update public.vendor_assessments set revoked_at = now()
   where vendor_id = p_vendor and status = 'pendente' and revoked_at is null;
  v_token := 'vnd_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.vendor_assessments (vendor_id, organization_id, token_hash, created_by)
  values (p_vendor, v_org, encode(extensions.digest(v_token, 'sha256'), 'hex'), (select auth.uid()));
  update public.vendor_organizations set status = 'convidado' where id = p_vendor and status in ('convidado', 'concluido', 'homologado', 'reprovado');
  perform public.log_event(v_org, 'vendor.invite', p_vendor::text, '{}'::jsonb);
  return v_token;
end $$;
revoke all on function public.create_vendor_assessment(uuid) from public, anon;
grant execute on function public.create_vendor_assessment(uuid) to authenticated;

create or replace function public.revoke_vendor_assessment(p_assessment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.vendor_assessments where id = p_assessment;
  if v_org is null or not public.has_role(v_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  update public.vendor_assessments set revoked_at = now() where id = p_assessment and revoked_at is null;
  perform public.log_event(v_org, 'vendor.revoke', p_assessment::text, '{}'::jsonb);
end $$;
revoke all on function public.revoke_vendor_assessment(uuid) from public, anon;
grant execute on function public.revoke_vendor_assessment(uuid) to authenticated;

-- Visão do fornecedor (sem login): só nome do fornecedor, nome do contratante, situação e respostas já dadas.
create or replace function public.vendor_get_assessment(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v record;
begin
  if p_token is null or p_token !~ '^vnd_[a-f0-9]{64}$' then return null; end if;
  select a.id, a.status, a.answers, a.token_expires_at, vo.name as vendor_name, o.name as org_name
    into v
    from public.vendor_assessments a
    join public.vendor_organizations vo on vo.id = a.vendor_id
    join public.organizations o on o.id = a.organization_id
   where a.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and a.revoked_at is null and a.token_expires_at > now();
  if not found then return null; end if;
  return jsonb_build_object('id', v.id, 'status', v.status, 'answers', v.answers,
                            'vendor_name', v.vendor_name, 'org_name', v.org_name, 'expires_at', v.token_expires_at);
end $$;
revoke all on function public.vendor_get_assessment(text) from public;
grant execute on function public.vendor_get_assessment(text) to anon, authenticated;

-- Envio das respostas (uma única vez). Respostas: {"C01": "sim"|"parcial"|"nao"|"nao_sei", ...}
create or replace function public.vendor_submit_assessment(p_token text, p_answers jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_vendor uuid; v_org uuid; v_key text; v_val jsonb;
begin
  if p_token is null or p_token !~ '^vnd_[a-f0-9]{64}$' then raise exception 'invalid_token'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or pg_column_size(p_answers) > 32768 then raise exception 'invalid_answers'; end if;
  for v_key, v_val in select * from jsonb_each(p_answers) loop
    if v_key !~ '^C[0-9]{2}$' or jsonb_typeof(v_val) <> 'string' or (v_val #>> '{}') not in ('sim', 'parcial', 'nao', 'nao_sei') then
      raise exception 'invalid_answers';
    end if;
  end loop;
  select a.id, a.vendor_id, a.organization_id into v_id, v_vendor, v_org
    from public.vendor_assessments a
   where a.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and a.revoked_at is null and a.token_expires_at > now() and a.status = 'pendente'
   for update;
  if v_id is null then raise exception 'invalid_token'; end if;
  update public.vendor_assessments set answers = p_answers, status = 'enviada', submitted_at = now() where id = v_id;
  update public.vendor_organizations set status = 'em_andamento' where id = v_vendor;
  perform public.log_event(v_org, 'vendor.submit', v_id::text, '{}'::jsonb);
end $$;
revoke all on function public.vendor_submit_assessment(text, jsonb) from public;
grant execute on function public.vendor_submit_assessment(text, jsonb) to anon, authenticated;


-- =================== 20261031000000_cat_tprm_wiring ===================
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


-- =================== 20261101000000_launch_plans ===================
-- Lançamento: planos Grátis (express), Simples (core), Médio (pro) e PRO futuro (scale); acesso por plano;
-- pedido de proposta com a escolha "auditoria com profissional"; parceiro entra "em análise" até a equipe aprovar;
-- e o PDF completo deixa de ser legível por quem não tem o plano (antes só a tela escondia o botão).
-- Mapa dos nomes antigos: essencial -> core, dossie -> pro, 360 -> scale. express continua sendo o grátis.

-- ---------------------------------------------------------------------
-- 1. Planos
-- ---------------------------------------------------------------------
alter table public.organizations drop constraint organizations_plan_check;
update public.organizations set plan = 'core'  where plan = 'essencial';
update public.organizations set plan = 'pro'   where plan = 'dossie';
update public.organizations set plan = 'scale' where plan = '360';
alter table public.organizations add constraint organizations_plan_check
  check (plan in ('express', 'core', 'pro', 'scale'));

-- Simples (core) = monitoramento externo mensal com alertas. Médio (pro) = processo guiado: lacunas e como resolver,
-- evidências, documentos, coletor e dossiê. PRO futuro (scale) = cofre imutável, questionários e fornecedores.
create or replace function public.org_is_pro(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan in ('pro', 'scale'));
$$;
revoke execute on function public.org_is_pro(uuid) from public, anon;
grant execute on function public.org_is_pro(uuid) to authenticated;

create or replace function public.org_can_use_vault(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan = 'scale');
$$;

create or replace function public.org_can_use_tprm(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan = 'scale');
$$;

-- Evidência: plano Médio em diante, ou empresa indicada por corretor/MSP (mesmo no grátis, como já era).
create or replace function public.org_can_collect_evidence(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and (o.plan in ('pro', 'scale') or o.partner_id is not null));
$$;

create or replace function public.request_document(p_org uuid, p_kind text, p_params jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text := left(trim(coalesce(p_params ->> 'responsavel', '')), 120);
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if not public.org_is_pro(p_org) then raise exception 'plan_required'; end if;
  if p_kind not in ('politica', 'plano_incidente', 'designacao') then raise exception 'invalid_kind'; end if;
  if p_kind = 'designacao' and char_length(v_name) < 3 then raise exception 'responsavel_required'; end if;
  if exists (select 1 from public.jobs
             where org_id = p_org and kind = 'relatorio' and status in ('pendente', 'rodando')
               and payload ->> 'document' = p_kind) then
    return;
  end if;
  insert into public.jobs (org_id, kind, payload)
  values (p_org, 'relatorio', jsonb_build_object('document', p_kind, 'responsavel', v_name));
  perform public.log_event(p_org, 'document.request', p_kind, '{}'::jsonb);
end $$;

create or replace function public.request_dossier(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_assessment uuid;
begin
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_is_pro(p_org) then raise exception 'plan_required'; end if;
  if exists (select 1 from public.jobs where org_id = p_org and kind = 'dossie' and status in ('pendente', 'rodando')) then
    return;
  end if;
  if (select count(*) from public.jobs where org_id = p_org and kind = 'dossie' and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited';
  end if;
  select id into v_assessment from public.assessments where org_id = p_org and status = 'concluido' order by created_at desc limit 1;
  if v_assessment is null then raise exception 'no_assessment'; end if;
  insert into public.jobs (org_id, assessment_id, kind) values (p_org, v_assessment, 'dossie');
  perform public.log_event(p_org, 'dossier.request', p_org::text, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- 2. Pedido de proposta: plano Simples, plano Médio ou auditoria com profissional (o funil do painel)
-- ---------------------------------------------------------------------
create or replace function public.request_plan(p_org uuid, p_plan text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_msg text;
begin
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if p_plan is null or p_plan not in ('core', 'pro', 'auditoria') then raise exception 'invalid_plan'; end if;

  v_msg := case p_plan when 'auditoria' then 'Pedido de proposta: auditoria com profissional' else 'Pedido de proposta: plano ' || p_plan end;
  update public.alerts set message = v_msg
  where org_id = p_org and resolved_at is null and message like 'Pedido de proposta:%';
  if not found then
    insert into public.alerts (org_id, severity, message) values (p_org, 'info', v_msg);
  end if;
  perform public.log_event(p_org, 'plan.request', p_org::text, jsonb_build_object('plan', p_plan));
end $$;

create or replace function public.staff_set_plan(p_org uuid, p_plan text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  if p_plan not in ('express', 'core', 'pro', 'scale') then raise exception 'invalid_plan'; end if;
  update public.organizations set plan = p_plan where id = p_org;
  if not found then raise exception 'not_found'; end if;
  update public.alerts set resolved_at = now()
   where org_id = p_org and resolved_at is null and message like 'Pedido de proposta:%';
  perform public.log_event(p_org, 'plan.set', p_org::text, jsonb_build_object('plan', p_plan));
end $$;

-- ---------------------------------------------------------------------
-- 3. Parceiro (corretor/MSP) nasce "em análise": o link de indicação só vale depois que a equipe ativa
-- ---------------------------------------------------------------------
create or replace function public.register_partner(p_name text, p_kind text, p_susep text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_base text;
  v_code text;
  v_partner uuid;
  v_susep text := nullif(trim(coalesce(p_susep, '')), '');
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 3 or char_length(trim(p_name)) > 120 then raise exception 'invalid_name'; end if;
  if p_kind not in ('corretor', 'msp') then raise exception 'invalid_kind'; end if;
  if v_susep is not null and v_susep !~ '^[0-9]{1,20}$' then raise exception 'invalid_susep'; end if;
  if exists (select 1 from public.partner_members where user_id = v_uid) then raise exception 'already_partner'; end if;

  v_base := left(regexp_replace(lower(translate(trim(p_name),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')),
    '[^a-z0-9]+', '-', 'g'), 24);
  v_base := trim(both '-' from v_base);
  if char_length(v_base) < 2 then v_base := 'corretor'; end if;
  loop
    v_code := v_base || '-' || substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6);
    exit when not exists (select 1 from public.partners where code = v_code);
  end loop;

  insert into public.partners (code, name, kind, susep, created_by, active)
  values (v_code, trim(p_name), p_kind, v_susep, v_uid, false)
  returning id into v_partner;
  insert into public.partner_members (partner_id, user_id, role) values (v_partner, v_uid, 'owner');
  perform public.log_event(null, 'partner.register', v_partner::text, jsonb_build_object('kind', p_kind));
  return v_code;
end $$;

-- ---------------------------------------------------------------------
-- 4. Storage: PDF completo, dossiê e histórico só para o plano Médio em diante.
--    O resumo grátis (express.pdf) e o relatório mensal continuam livres para os membros.
-- ---------------------------------------------------------------------
drop policy storage_read on storage.objects;
create policy storage_read on storage.objects for select to authenticated
  using (
    bucket_id in ('reports', 'documents', 'evidence')
    and (
      public.is_staff()
      or exists (select 1 from public.memberships m
                 where m.user_id = (select auth.uid())
                   and m.org_id::text = (storage.foldername(name))[1]
                   and (bucket_id <> 'reports'
                        or name ~ '/(express|mensal)\.pdf$'
                        or public.org_is_pro(m.org_id)))
    )
  );

-- ---------------------------------------------------------------------
-- 5. A verificação de portas faz parte do plano Médio: só ele assina a autorização
-- ---------------------------------------------------------------------
create or replace function public.sign_active_scan(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if coalesce((select auth.jwt() ->> 'is_anonymous'), 'false')::boolean then raise exception 'account_required'; end if;
  if not public.org_is_pro(p_org) then raise exception 'plan_required'; end if;
  if exists (select 1 from public.authorizations a
              where a.org_id = p_org and a.kind = 'scan_ativo' and a.accepted_at > now() - interval '1 year') then
    return;
  end if;
  insert into public.authorizations (org_id, kind, doc_version, accepted_by, ip)
  values (p_org, 'scan_ativo', '1.0', (select auth.uid()), public.request_ip());
  perform public.log_event(p_org, 'scan_ativo.sign', p_org::text, '{}'::jsonb);
end $$;

-- Registra no histórico de migrações (mantém o remoto alinhado com supabase/migrations)
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261022000000','features'),('20261026000000','partners'),('20261030000000','cat_tprm_core'),('20261031000000','cat_tprm_wiring'),('20261101000000','launch_plans')
on conflict (version) do nothing;
commit;
