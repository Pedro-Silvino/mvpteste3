-- Testes da migração 20261103000000_partner_client_orgs.sql: o corretor roda o diagnóstico em nome de vários clientes.
-- Roda depois do 05_launch_test.sql, no mesmo banco.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000031','corretor-cli@seguros.com.br'),
 ('00000000-0000-0000-0000-000000000032','dono-comum@empresa.com.br');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000031';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","is_anonymous":false}';
select public.register_partner('Corretora Cliente','corretor','') as code_c \gset

select public.create_organization('c1.com.br','','c1.com.br',null,null,:'code_c','1.0') as org_c1 \gset
select public.create_organization('c2.com.br','','c2.com.br',null,null,:'code_c','1.0');
select public.create_organization('c3.com.br','','c3.com.br',null,null,:'code_c','1.0');
select public.t_passes('C01 corretor cria o 4º cliente (empresa comum para no 4º)', format($q$select public.create_organization('c4.com.br','','c4.com.br',null,null,%L,'1.0')$q$, :'code_c'));
select public.t_passes('C02 corretor cria o 5º cliente', format($q$select public.create_organization('c5.com.br','','c5.com.br',null,null,%L,'1.0')$q$, :'code_c'));
select public.t_passes('C03 corretor autoriza o compartilhamento do cliente que criou', format($q$select public.grant_partner_share(%L)$q$, :'org_c1'));
reset role;

select public.t_eq('C04 clientes do corretor ficam ligados a ele', (select count(*)::text from public.organizations o join public.partners p on p.id = o.partner_id where p.code = :'code_c'), '5');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000032';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000032","is_anonymous":false}';
select public.create_organization('d1.com.br','','d1.com.br',null,null,'','1.0');
select public.create_organization('d2.com.br','','d2.com.br',null,null,'','1.0');
select public.create_organization('d3.com.br','','d3.com.br',null,null,'','1.0');
select public.t_fails('C05 empresa comum continua limitada a 3', $q$select public.create_organization('d4.com.br','','d4.com.br',null,null,'','1.0')$q$);
reset role;

-- ===== SOS: o job de aviso leva o id do incidente (o worker monta a mensagem completa a partir dele)
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000031';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","is_anonymous":false}';
select public.open_incident(:'org_c1', 'Tipo: arquivos criptografados. Quando: agora.') as inc \gset
reset role;
select public.t_eq('C06 job de aviso leva o id do incidente', (select payload ->> 'incident_id' from public.jobs where kind = 'aviso' and org_id = :'org_c1' order by created_at desc limit 1), :'inc');
select public.t_eq('C07 job de aviso continua levando o número do chamado', (select payload ->> 'chamado' from public.jobs where kind = 'aviso' and org_id = :'org_c1' order by created_at desc limit 1), left(:'inc', 8));
