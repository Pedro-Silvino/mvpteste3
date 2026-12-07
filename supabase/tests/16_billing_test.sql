-- Testes da migração 20261124000000_billing: cobrança pelo Asaas (assinatura no cartão e Pix).
-- Roda depois do 15, no mesmo banco.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

\set bo '00000000-0000-0000-0000-0000000e0001'
\set bx '00000000-0000-0000-0000-0000000e0002'
\set org '00000000-0000-0000-0000-0000000e00a1'
\set org2 '00000000-0000-0000-0000-0000000e00a2'
\set p_card '00000000-0000-0000-0000-0000000e00b1'
\set p_pix '00000000-0000-0000-0000-0000000e00b2'
\set p_rep '00000000-0000-0000-0000-0000000e00b3'
\set p_lost '00000000-0000-0000-0000-0000000e00b4'
insert into auth.users(id,email) values (:'bo','bill-dono@empresa.com.br'),(:'bx','bill-outro@outra.com.br');
insert into public.organizations(id,name,plan,created_by) values (:'org','Bill Empresa','express',:'bo'),(:'org2','Bill Outra','express',:'bx');
insert into public.memberships(org_id,user_id,role) values (:'org',:'bo','owner'),(:'org2',:'bx','owner');
insert into public.billing_payments(id,org_id,kind,provider_ref,provider_subscription_id,amount_cents,plan,tier,period,terms_version,created_by) values
  (:'p_card',:'org','assinatura_cartao','pay_card_1','sub_1',14900,'core','simples','mensal','1.0',:'bo'),
  (:'p_pix', :'org','plano_anual_pix','pay_pix_1',null,390000,'pro','medio_p','anual','1.0',:'bo'),
  (:'p_rep', :'org','relatorio_avulso','pay_rep_1',null,3990,null,null,null,null,:'bo'),
  (:'p_lost',:'org2','relatorio_avulso',null,null,3990,null,null,null,null,:'bx');
insert into public.org_billing(org_id,provider_subscription_id) values (:'org','sub_1');

-- ===== o app não confirma pagamento nem grava cobrança
select public.t_as(:'bo');
set role authenticated;
select public.t_fails('B01 dono não confirma o próprio pagamento', $q$select public.apply_payment_paid('evt_x','pay_card_1',now())$q$);
select public.t_fails('B02 dono não grava cobrança direto', format($q$insert into public.billing_payments(org_id,kind,amount_cents,status) values (%L,'relatorio_avulso',1,'paga')$q$, :'org'));
select public.t_fails('B03 dono não grava desbloqueio direto', format($q$insert into public.report_unlocks(org_id,payment_id,expires_at) values (%L,%L,now() + interval '1 day')$q$, :'org', :'p_rep'));
select public.t_fails('B04 dono não apaga os eventos', $q$delete from public.billing_events$q$);
select public.t_eq('B05 dono vê as próprias cobranças', (select count(*)::text from public.billing_payments), '3');
reset role;
select public.t_as(:'bx');
set role authenticated;
select public.t_eq('B06 outra empresa só vê as dela', (select count(*)::text from public.billing_payments), '1');
reset role;
set role anon;
select public.t_fails('B07 anônimo não confirma pagamento', $q$select public.apply_payment_paid('evt_y','pay_card_1',now())$q$);
reset role;

-- ===== cartão: primeira mensalidade ativa o plano
set role service_role;
select public.t_eq('B08 primeira mensalidade paga ativa o plano', public.apply_payment_paid('evt_1','pay_card_1',now(),null,'sub_1',14900), 'paid');
reset role;
select public.t_eq('B09 a empresa foi para o plano Simples', (select plan from public.organizations where id = :'org'), 'core');
select public.t_eq('B10 a cobrança ficou paga', (select status from public.billing_payments where id = :'p_card'), 'paga');
select public.t_eq('B11 registrou a contratação paga', (select count(*)::text from public.plan_subscriptions where org_id = :'org' and billing_status = 'paga' and plan = 'core'), '1');
set role service_role;
select public.t_eq('B12 o mesmo evento repetido é ignorado', public.apply_payment_paid('evt_1','pay_card_1',now(),null,'sub_1',14900), 'duplicate');
select public.t_eq('B13 outro evento da cobrança já paga é ignorado', public.apply_payment_paid('evt_1b','pay_card_1',now(),null,'sub_1',14900), 'already');

-- mês seguinte: cobrança nova da mesma assinatura
select public.t_eq('B14 mensalidade do mês seguinte entra paga', public.apply_payment_paid('evt_2','pay_card_2',now(),:'p_card'::uuid,'sub_1',14900), 'paid');
select public.t_eq('B15 cobrança de assinatura desconhecida é recusada', public.apply_payment_paid('evt_3','pay_x',now(),null,'sub_nao_existe',14900), 'unknown');
select public.t_eq('B16 evento desconhecido pode ser reenviado', public.apply_payment_paid('evt_3','pay_x',now(),null,'sub_nao_existe',14900), 'unknown');
reset role;
select public.t_eq('B17 duas mensalidades pagas, uma contratação', (select count(*)::text from public.billing_payments where org_id = :'org' and status = 'paga' and kind = 'assinatura_cartao') || ',' || (select count(*)::text from public.plan_subscriptions where org_id = :'org' and plan = 'core'), '2,1');

-- ===== Pix anual: sobe para o Médio e ganha validade de 365 dias
set role service_role;
select public.t_eq('B18 Pix anual confirmado', public.apply_payment_paid('evt_pix','pay_pix_1',now(),:'p_pix'::uuid,null,390000), 'paid');
reset role;
select public.t_eq('B19 a empresa foi para o Médio', (select plan from public.organizations where id = :'org'), 'pro');
select public.t_eq('B20 validade de 365 dias', (select (plan_expires_at between now() + interval '364 days' and now() + interval '366 days')::text from public.org_billing where org_id = :'org'), 'true');

-- ===== relatório avulso
set role service_role;
select public.t_eq('B21 Pix do relatório avulso confirmado', public.apply_payment_paid('evt_rep','pay_rep_1',now(),:'p_rep'::uuid,null,3990), 'paid');
-- a cobrança que ficou sem o id do Asaas (falha entre criar e gravar) é achada pela nossa referência
select public.t_eq('B22 achada pela nossa referência quando o id do Asaas não foi gravado', public.apply_payment_paid('evt_lost','pay_lost',now(),:'p_lost'::uuid,null,3990), 'paid');
reset role;
select public.t_eq('B23 liberou o relatório por 30 dias', (select (expires_at between now() + interval '29 days' and now() + interval '31 days')::text from public.report_unlocks where payment_id = :'p_rep'), 'true');
select public.t_eq('B24 o relatório avulso não muda o plano', (select plan from public.organizations where id = :'org2'), 'express');

-- ===== falha: o plano continua, a contratação fica atrasada
insert into public.billing_payments(org_id,kind,provider_ref,provider_subscription_id,amount_cents,plan,tier,period) values (:'org','assinatura_cartao','pay_fail','sub_1',14900,'core','simples','mensal');
set role service_role;
select public.t_eq('B25 cobrança vencida', public.apply_payment_failed('evt_f1','pay_fail'), 'failed');
select public.t_eq('B26 falha repetida é ignorada', public.apply_payment_failed('evt_f1','pay_fail'), 'duplicate');
reset role;
select public.t_eq('B27 o plano continua', (select plan from public.organizations where id = :'org'), 'pro');

-- ===== cancelamento do cartão com Pix anual válido mantém o plano; vencido o Pix, volta ao grátis
set role service_role;
select public.t_eq('B28 cancelamento processado', public.apply_subscription_canceled('evt_c1','sub_1'), 'canceled');
reset role;
select public.t_eq('B29 com Pix anual válido, o plano é mantido', (select plan from public.organizations where id = :'org'), 'pro');
update public.org_billing set plan_expires_at = now() - interval '1 day' where org_id = :'org';
set role service_role;
select public.t_eq('B30 vencimento devolve uma empresa ao grátis', public.billing_expire_plans()::text, '1');
reset role;
select public.t_eq('B31 a empresa voltou ao grátis', (select plan from public.organizations where id = :'org'), 'express');

-- ===== assinatura abandonada (nunca paga) cancelada não derruba um plano dado pela equipe
update public.organizations set plan = 'pro' where id = :'org2';
insert into public.org_billing(org_id,provider_subscription_id) values (:'org2','sub_abandonada');
set role service_role;
select public.t_eq('B32 cancelamento de assinatura nunca paga', public.apply_subscription_canceled('evt_c2','sub_abandonada'), 'canceled');
reset role;
select public.t_eq('B33 o plano dado pela equipe continua', (select plan from public.organizations where id = :'org2'), 'pro');

-- ===== valor diferente do cobrado: nada é liberado
update public.organizations set plan = 'express' where id = :'org';
insert into public.billing_payments(org_id,kind,provider_ref,provider_subscription_id,amount_cents,plan,tier,period) values (:'org','assinatura_cartao','pay_diff','sub_9',14900,'core','simples','mensal');
set role service_role;
select public.t_eq('B34 valor diferente é recusado', public.apply_payment_paid('evt_m1','pay_diff',now(),null,'sub_9',100), 'amount_mismatch');
reset role;
select public.t_eq('B35 nada foi liberado', (select status from public.billing_payments where provider_ref = 'pay_diff') || ',' || (select plan from public.organizations where id = :'org'), 'pendente,express');
select public.t_eq('B36 a auditoria registra pagamentos', (select (count(*) >= 4)::text from public.audit_log where org_id = :'org' and action like 'payment.%'), 'true');
