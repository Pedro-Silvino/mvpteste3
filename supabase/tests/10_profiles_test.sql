-- Testes da migração 20261110000000_profiles (E1): perfil junto da empresa e marca do parceiro com autorização.
-- Roda depois do 09, no mesmo banco.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000061','dono-p@empresa.com.br'),
 ('00000000-0000-0000-0000-000000000062','intruso-p@empresa.com.br'),
 ('00000000-0000-0000-0000-000000000063','staff-p@datadops.com.br'),
 ('00000000-0000-0000-0000-000000000064','corretor-p@seguros.com.br');
update public.profiles set is_staff = true where id = '00000000-0000-0000-0000-000000000063';

-- ===== perfil da empresa
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000061';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000061","is_anonymous":false}';
select public.create_organization('perfil.com.br','','perfil.com.br',null,null,'','1.0') as org_p \gset
select public.t_passes('P01 dono define o perfil da própria empresa', format($q$select public.set_org_profile(%L,'cliente-corretor')$q$, :'org_p'));
select public.t_fails('P02 perfil fora da lista é recusado', format($q$select public.set_org_profile(%L,'hacker')$q$, :'org_p'));
select public.t_fails('P03 ninguém grava o perfil direto na tabela', format($q$update public.organizations set profile = 'msp' where id = %L$q$, :'org_p'));
reset role;
select public.t_eq('P04 o perfil ficou guardado junto da empresa', (select profile from public.organizations where id = :'org_p'), 'cliente-corretor');
select public.t_eq('P05 auditoria registra a escolha', (select count(*)::text from public.audit_log where org_id = :'org_p' and action = 'org.profile'), '1');
select public.t_eq('P06 empresa nova nasce sem perfil (versão atual)', (select count(*)::text from public.organizations where profile is null and id <> :'org_p'), (select (count(*) - 1)::text from public.organizations));

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000062';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000062","is_anonymous":false}';
select public.t_fails('P07 quem não é dono não muda o perfil', format($q$select public.set_org_profile(%L,'msp')$q$, :'org_p'));
reset role;
select public.t_eq('P08 perfil continua o mesmo após a tentativa', (select profile from public.organizations where id = :'org_p'), 'cliente-corretor');

-- cartório é uma porta própria (provimento do CNJ); o dono pode escolhê-la e voltar
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000061';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000061","is_anonymous":false}';
select public.t_passes('P08b dono escolhe o perfil cartório', format($q$select public.set_org_profile(%L,'cartorio')$q$, :'org_p'));
reset role;
select public.t_eq('P08c perfil cartório ficou guardado', (select profile from public.organizations where id = :'org_p'), 'cartorio');
update public.organizations set profile = 'cliente-corretor' where id = :'org_p';

-- ===== frameworks da avaliação (LGPD sempre incluída)
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000061';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000061","is_anonymous":false}';
select public.t_passes('F01 dono marca os frameworks', format($q$select public.set_org_frameworks(%L, array['provimento_cnj'])$q$, :'org_p'));
select public.t_fails('F02 framework desconhecido é recusado', format($q$select public.set_org_frameworks(%L, array['lgpd','pci'])$q$, :'org_p'));
select public.t_fails('F03 ninguém grava os frameworks direto na tabela', format($q$update public.organizations set frameworks = array['lgpd'] where id = %L$q$, :'org_p'));
reset role;
select public.t_eq('F04 a LGPD entra sozinha e a ordem é a canônica', (select array_to_string(frameworks, ',') from public.organizations where id = :'org_p'), 'lgpd,provimento_cnj');
select public.t_eq('F05 auditoria registra a escolha', (select count(*)::text from public.audit_log where org_id = :'org_p' and action = 'org.frameworks'), '1');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000062';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000062","is_anonymous":false}';
select public.t_fails('F06 quem não é da empresa não muda os frameworks', format($q$select public.set_org_frameworks(%L, array['lgpd'])$q$, :'org_p'));
reset role;
select public.t_fails('F07 o banco recusa framework sem LGPD', format($q$update public.organizations set frameworks = array['ciberseguro'] where id = %L$q$, :'org_p'));

-- ===== marca do parceiro
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000064';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000064","is_anonymous":false}';
select public.register_partner('Corretora Marca','corretor','') as code_m \gset
select public.t_eq('P09 sem autorização não há marca', coalesce(public.partner_brand_by_code(:'code_m'), 'nenhuma'), 'nenhuma');
select public.t_fails('P10 o parceiro não se autoriza sozinho', format($q$select public.staff_set_partner_brand((select id from public.partners where code = %L),'Marca X',true)$q$, :'code_m'));
select public.t_fails('P11 o parceiro não grava a marca direto', format($q$update public.partners set brand_name='Marca X', brand_authorized_at=now() where code = %L$q$, :'code_m'));
reset role;
select id as partner_m from public.partners where code = :'code_m' \gset
select public.t_fails('P12 marca sem autorização é recusada pela tabela', format($q$update public.partners set brand_name = 'Marca Y' where id = %L$q$, :'partner_m'));

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000063';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000063","is_anonymous":false}';
select public.t_passes('P13 equipe registra a autorização da marca', format($q$select public.staff_set_partner_brand(%L,'Corretora Marca Ltda',true)$q$, :'partner_m'));
select public.t_fails('P14 autorizar exige nome da marca', format($q$select public.staff_set_partner_brand(%L,'  ',true)$q$, :'partner_m'));
reset role;
select public.t_eq('P15 marca aparece pelo código depois da autorização', public.partner_brand_by_code(:'code_m'), 'Corretora Marca Ltda');
select public.t_eq('P16 autorização fica com data e responsável', (select (brand_authorized_at is not null and brand_authorized_by = '00000000-0000-0000-0000-000000000063')::text from public.partners where id = :'partner_m'), 'true');
select public.t_eq('P17 auditoria registra a autorização', (select count(*)::text from public.audit_log where action = 'partner.brand' and target = :'partner_m'), '1');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000063';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000063","is_anonymous":false}';
select public.staff_set_partner_brand(:'partner_m', null, false);
reset role;
select public.t_eq('P18 retirar a autorização apaga a marca', coalesce(public.partner_brand_by_code(:'code_m'), 'nenhuma'), 'nenhuma');
select public.t_eq('P19 código inexistente não devolve marca', coalesce(public.partner_brand_by_code('nao-existe'), 'nenhuma'), 'nenhuma');
