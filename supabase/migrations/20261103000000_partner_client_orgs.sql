-- Corretor/MSP roda o diagnóstico em nome de vários clientes (uma "instância" de empresa por cliente, ligada à carteira).
-- Única mudança: o limite de empresas por conta (3) não vale para quem é membro de um parceiro (limite 200).
create or replace function public.create_organization(
  p_name text, p_cnpj text, p_domain text, p_sector text, p_employees_range text,
  p_partner_code text, p_terms_version text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_org uuid;
  v_partner uuid;
  v_asmt uuid;
  v_domain text;
  v_limit int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  -- normaliza domínio: "https://www.Empresa.com.br/contato" -> "empresa.com.br"
  v_domain := lower(trim(coalesce(p_domain, '')));
  v_domain := regexp_replace(v_domain, '^https?://', '');
  v_domain := regexp_replace(v_domain, '[/:?#].*$', '');
  v_domain := regexp_replace(v_domain, '^www\.', '');
  v_domain := nullif(v_domain, '');

  v_limit := case when exists (select 1 from public.partner_members m where m.user_id = v_uid) then 200 else 3 end;
  if (select count(*) from public.organizations where created_by = v_uid) >= v_limit then
    raise exception 'limit_orgs';
  end if;

  if p_partner_code is not null and p_partner_code <> '' then
    select id into v_partner from public.partners where code = lower(p_partner_code) and active;
  end if;

  insert into public.organizations (name, cnpj, domain, sector, employees_range, partner_id, created_by)
  values (trim(p_name), nullif(regexp_replace(coalesce(p_cnpj,''), '\D', '', 'g'), ''),
          v_domain, p_sector, p_employees_range, v_partner, v_uid)
  returning id into v_org;

  insert into public.memberships (org_id, user_id, role) values (v_org, v_uid, 'owner');

  insert into public.authorizations (org_id, kind, doc_version, accepted_by, ip)
  select v_org, k, p_terms_version, v_uid, public.request_ip()
  from unnest(array['termos_uso','aviso_privacidade','scan_externo']) as k;

  insert into public.assessments (org_id, kind, created_by) values (v_org, 'express', v_uid)
  returning id into v_asmt;

  if v_domain is not null then
    insert into public.jobs (org_id, assessment_id, kind) values (v_org, v_asmt, 'scan_externo');
  end if;

  perform public.log_event(v_org, 'org.create', v_org::text, jsonb_build_object('partner', p_partner_code));
  return v_org;
end $$;
