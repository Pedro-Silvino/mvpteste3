-- E1 (D49, D59): perfil de destino guardado junto da empresa e marca do parceiro com autorização registrada.
-- Não muda nenhuma função nem política existente; só acrescenta colunas e funções novas.
--
-- COMO DESFAZER (rodar na ordem):
--   drop function public.partner_brand_by_code(text);
--   drop function public.staff_set_partner_brand(uuid, text, boolean);
--   drop function public.set_org_profile(uuid, text);
--   grant insert, update, delete on public.partners to authenticated;  -- só se existia antes (a RLS continua barrando)
--   alter table public.partners drop column brand_authorized_by, drop column brand_authorized_at, drop column brand_name;
--   alter table public.organizations drop column profile;

alter table public.organizations
  add column profile text check (profile in ('empresa', 'cliente-corretor', 'corretor', 'msp'));

alter table public.partners
  add column brand_name          text check (char_length(brand_name) between 2 and 80),
  add column brand_authorized_at timestamptz,
  add column brand_authorized_by uuid references auth.users(id);

-- Segunda trava: o app nunca grava em partners (a RLS já barrava; o revoke faz o erro ser explícito).
revoke insert, update, delete, truncate on public.partners from anon, authenticated;

-- A marca só existe se houver autorização registrada.
alter table public.partners
  add constraint partners_brand_needs_authorization
  check (brand_name is null or brand_authorized_at is not null);

-- Dono da empresa define o perfil (empresa direta, cliente de corretor, corretor, MSP).
create or replace function public.set_org_profile(p_org uuid, p_profile text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_org, array['owner']) then raise exception 'forbidden'; end if;
  if p_profile not in ('empresa', 'cliente-corretor', 'corretor', 'msp') then raise exception 'invalid_profile'; end if;
  update public.organizations set profile = p_profile where id = p_org;
  perform public.log_event(p_org, 'org.profile', p_org::text, jsonb_build_object('profile', p_profile));
end $$;
revoke all on function public.set_org_profile(uuid, text) from public, anon;
grant execute on function public.set_org_profile(uuid, text) to authenticated;

-- Equipe registra (ou retira) a autorização de uso da marca do parceiro.
create or replace function public.staff_set_partner_brand(p_partner uuid, p_brand text, p_authorized boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  if p_authorized then
    if coalesce(trim(p_brand), '') = '' then raise exception 'brand_required'; end if;
    update public.partners
       set brand_name = trim(p_brand), brand_authorized_at = now(), brand_authorized_by = (select auth.uid())
     where id = p_partner;
  else
    update public.partners
       set brand_name = null, brand_authorized_at = null, brand_authorized_by = null
     where id = p_partner;
  end if;
  if not found then raise exception 'not_found'; end if;
  perform public.log_event(null, 'partner.brand', p_partner::text, jsonb_build_object('authorized', p_authorized));
end $$;
revoke all on function public.staff_set_partner_brand(uuid, text, boolean) from public, anon;
grant execute on function public.staff_set_partner_brand(uuid, text, boolean) to authenticated;

-- Marca pelo código do link (antes do login). Devolve só o nome, e só com autorização registrada.
create or replace function public.partner_brand_by_code(p_code text)
returns text language sql stable security definer set search_path = '' as $$
  select p.brand_name from public.partners p
   where p.code = lower(trim(coalesce(p_code, ''))) and p.active and p.brand_authorized_at is not null;
$$;
revoke all on function public.partner_brand_by_code(text) from public;
grant execute on function public.partner_brand_by_code(text) to anon, authenticated;
