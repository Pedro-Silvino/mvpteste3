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
