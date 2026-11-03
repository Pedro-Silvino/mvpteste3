-- Parceiro (corretor/MSP) entra ativo no cadastro: o link de indicação e o painel valem na hora, sem fila de aprovação.
-- A equipe continua podendo suspender e reativar em /staff (staff_set_partner_active). Substitui a parte "em análise" da launch_plans.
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
  values (v_code, trim(p_name), p_kind, v_susep, v_uid, true)
  returning id into v_partner;
  insert into public.partner_members (partner_id, user_id, role) values (v_partner, v_uid, 'owner');
  perform public.log_event(null, 'partner.register', v_partner::text, jsonb_build_object('kind', p_kind));
  return v_code;
end $$;

-- Quem se cadastrou enquanto a aprovação existia fica ativo também (a equipe pode suspender depois).
update public.partners set active = true where active = false;
