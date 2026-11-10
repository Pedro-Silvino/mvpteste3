-- Testes da migração 20261110000300_referrals (E4): extrato de indicações, comissão sobre serviços, sem apólice.
-- Roda depois do 12, no mesmo banco.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

\set pa '00000000-0000-0000-0000-000000000091'
\set pb '00000000-0000-0000-0000-000000000092'
\set sf '00000000-0000-0000-0000-000000000093'
\set nm '00000000-0000-0000-0000-000000000094'
insert into auth.users(id,email) values (:'pa','ref-a@parceiro.com.br'),(:'pb','ref-b@parceiro.com.br'),(:'sf','ref-staff@datadops.com.br'),(:'nm','ref-comum@empresa.com.br');
update public.profiles set is_staff = true where id = :'sf';

select public.t_as(:'pa');
set role authenticated;
select public.register_partner('Parceiro Ref A','corretor','') as code_a \gset
select public.create_organization('ind1.com.br','','ind1.com.br',null,null,:'code_a','1.0') as i1 \gset
select public.create_organization('ind2.com.br','','ind2.com.br',null,null,:'code_a','1.0') as i2 \gset
reset role;
select public.t_as(:'pb');
set role authenticated;
select public.register_partner('Parceiro Ref B','msp','') as code_b \gset
select public.create_organization('indb.com.br','','indb.com.br',null,null,:'code_b','1.0') as ib \gset
reset role;
select public.t_as(:'nm');
set role authenticated;
select public.create_organization('semparceiro.com.br','','semparceiro.com.br',null,null,'','1.0') as isp \gset
reset role;
select id as partner_a from public.partners where code = :'code_a' \gset

select public.t_eq('R01 comissão sobre serviços vem da configuração (20)', public.cfg('commission.services_pct')::text, '20');

-- ===== registro de serviços (só a equipe)
select public.t_as(:'pa');
set role authenticated;
select public.t_fails('R02 parceiro não registra serviço', format($q$select public.staff_register_service_order(%L,'Auditoria',10000,null)$q$, :'i1'));
select public.t_fails('R03 ninguém grava a tabela direto', format($q$insert into public.service_orders(org_id,partner_id,service,amount_cents) values (%L,%L,'x',1)$q$, :'i1', :'partner_a'));
reset role;
select public.t_as(:'sf');
set role authenticated;
select public.t_fails('R04 empresa sem parceiro não gera serviço comissionável', format($q$select public.staff_register_service_order(%L,'Auditoria',10000,null)$q$, :'isp'));
select public.t_fails('R05 valor zero ou negativo é recusado', format($q$select public.staff_register_service_order(%L,'Auditoria',0,null)$q$, :'i1'));
select public.t_fails('R06 nome do serviço é obrigatório', format($q$select public.staff_register_service_order(%L,' ',1000,null)$q$, :'i1'));
select public.staff_register_service_order(:'i1', 'Auditoria com profissional', 19990, 'primeira') as o1 \gset
select public.staff_register_service_order(:'i1', 'Teste de restauração', 333, null) as o2 \gset
select public.staff_register_service_order(:'i2', 'Plano de incidente revisado', 12345, null) as o3 \gset
select public.staff_register_service_order(:'i2', 'Serviço cancelado depois', 99900, null) as o4 \gset
select public.staff_cancel_service_order(:'o4');
reset role;
select public.t_eq('R07 registro e cancelamento vão para a auditoria', (select count(*)::text from public.audit_log where action in ('service.register','service.cancel') and target in (:'o1', :'o2', :'o3', :'o4')), '5');

-- ===== extrato do mês: centavo a centavo
select public.t_as(:'pa');
set role authenticated;
select public.partner_referral_statement(current_date) as st_a \gset
reset role;
select public.t_eq('R08 comissão por linha arredondada ao centavo (19990 -> 3998; 333 -> 67; 12345 -> 2469)', (select string_agg((x->>'commission_cents'), ',' order by (x->>'amount_cents')::int) from jsonb_array_elements(:'st_a'::jsonb->'services') x), '67,2469,3998');
select public.t_eq('R09 total dos serviços (32.668) e comissão (6.534) batem com a soma das linhas', (:'st_a'::jsonb->>'total_cents') || ',' || (:'st_a'::jsonb->>'commission_cents'), '32668,6534');
select public.t_eq('R10 serviço cancelado não entra', (select count(*)::text from jsonb_array_elements(:'st_a'::jsonb->'services') x where x->>'service' = 'Serviço cancelado depois'), '0');
select public.t_eq('R11 os 2 indicados aparecem', jsonb_array_length(:'st_a'::jsonb->'referred')::text, '2');
select public.t_eq('R12 o percentual usado vai no extrato', :'st_a'::jsonb->>'pct', '20');
select public.t_eq('R13 só campos sem dado pessoal (domínio, datas, plano, serviço, valores)', (select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(x) k from jsonb_array_elements((:'st_a'::jsonb->'services') || (:'st_a'::jsonb->'referred')) x) q), 'amount_cents,commission_cents,domain,on,plan,plan_on,referred_on,service');
select public.t_eq('R14 o extrato não fala de apólice nem de seguradora', (position('apolice' in lower(:'st_a')) + position('apólice' in lower(:'st_a')) + position('seguradora' in lower(:'st_a')))::text, '0');

-- plano contratado aparece como informação (sem comissão)
insert into public.plan_subscriptions(org_id, plan, tier, period, price_cents, terms_version, created_by) values (:'i1', 'core', 'simples', 'mensal', 14900, '1.0', :'pa');
select public.t_as(:'pa');
set role authenticated;
select public.partner_referral_statement(current_date) as st_a2 \gset
reset role;
select public.t_eq('R15 plano contratado aparece, sem comissão sobre ele', (select x->>'plan' from jsonb_array_elements(:'st_a2'::jsonb->'referred') x where x->>'domain' = 'ind1.com.br') || ',' || (:'st_a2'::jsonb->>'commission_cents'), 'core/simples,6534');

-- ===== quem vê o quê
select public.t_as(:'pb');
set role authenticated;
select public.partner_referral_statement(current_date) as st_b \gset
reset role;
select public.t_eq('R16 outro parceiro não vê os indicados nem os serviços do primeiro', jsonb_array_length(:'st_b'::jsonb->'referred')::text || ',' || jsonb_array_length(:'st_b'::jsonb->'services')::text, '1,0');
select public.t_as(:'nm');
set role authenticated;
select public.t_fails('R17 quem não é parceiro não tem extrato', $$select public.partner_referral_statement(current_date)$$);
select public.t_fails('R18 usuário comum não pede o extrato de um parceiro', format($q$select public.staff_referral_statement(%L, current_date)$q$, :'partner_a'));
select public.t_fails('R19 a função interna não é chamável', format($q$select public.referral_statement_rows(%L, current_date)$q$, :'partner_a'));
reset role;
select public.t_as(:'sf');
set role authenticated;
select public.t_eq('R20 a equipe lê o extrato de qualquer parceiro', (public.staff_referral_statement(:'partner_a', current_date))->>'commission_cents', '6534');
select public.t_eq('R21 outro mês vem sem serviços', jsonb_array_length((public.staff_referral_statement(:'partner_a', (current_date - interval '3 months')::date))->'services')::text, '0');
reset role;
