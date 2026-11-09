-- Testes da migração 20261109000400_subscribe_plan: preços no banco e contratação imediata (sem cobrança por enquanto).
-- Roda depois do 08, no mesmo banco.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000051','dono-a@empresa.com.br'),
 ('00000000-0000-0000-0000-000000000052','intruso@empresa.com.br'),
 ('00000000-0000-0000-0000-000000000053','anonimo@local'),
 ('00000000-0000-0000-0000-000000000054','dono-d@empresa.com.br'),
 ('00000000-0000-0000-0000-000000000055','dono-e@empresa.com.br');

-- ===== preços
select public.t_eq('U01 seis preços carregados', (select count(*)::text from public.plan_prices where active), '6');
select public.t_eq('U02 Simples mensal R$ 149', (select (price_cents)::text from public.plan_prices where plan='core' and tier='simples' and period='mensal'), '14900');
select public.t_eq('U03 Simples anual R$ 1.490 (2 meses grátis)', (select (price_cents)::text from public.plan_prices where plan='core' and tier='simples' and period='anual'), '149000');
select public.t_eq('U04 Médio P mensal R$ 390 e anual R$ 3.900', (select string_agg(price_cents::text, ',' order by period) from public.plan_prices where plan='pro' and tier='medio_p'), '390000,39000');
select public.t_eq('U05 Médio M mensal R$ 790 e anual R$ 7.900', (select string_agg(price_cents::text, ',' order by period) from public.plan_prices where plan='pro' and tier='medio_m'), '790000,79000');
select public.t_eq('U06 anual = 10 mensalidades em todos os planos', (select count(*)::text from public.plan_prices a join public.plan_prices m on m.plan=a.plan and m.tier=a.tier and m.period='mensal' where a.period='anual' and a.price_cents = m.price_cents * 10), '3');

-- ===== contratação (dono A: grátis -> Simples -> Médio M anual)
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000051';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000051","is_anonymous":false}';
select public.create_organization('a.com.br','','a.com.br',null,null,'','1.0') as org_a \gset
select public.t_eq('U07 autenticado lê os preços', (select count(*)::text from public.plan_prices), '6');
select public.t_eq('U08 contrata o Simples mensal', public.subscribe_plan(:'org_a','core','simples','mensal','1.0')->>'plan', 'core');
reset role;
select public.t_eq('U09 plano da empresa passou a Simples na hora', (select plan from public.organizations where id=:'org_a'), 'core');
select public.t_eq('U10 contratação gravada sem cobrança, com o preço do banco', (select billing_status || ':' || price_cents::text || ':' || terms_version from public.plan_subscriptions where org_id=:'org_a' order by created_at limit 1), 'sem_cobranca:14900:1.0');
select public.t_eq('U11 auditoria registra a contratação', (select count(*)::text from public.audit_log where org_id=:'org_a' and action='plan.subscribe'), '1');
select public.t_eq('U12 equipe recebe um aviso de contratação', (select count(*)::text from public.alerts where org_id=:'org_a' and message like 'Contratação:%'), '1');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000051';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000051","is_anonymous":false}';
select public.t_eq('U13 sobe para o Médio M anual', public.subscribe_plan(:'org_a','pro','medio_m','anual','1.0')->>'price_cents', '790000');
select public.t_fails('U14 contratar o mesmo plano de novo é recusado', format($q$select public.subscribe_plan(%L,'pro','medio_m','anual','1.0')$q$, :'org_a'));
select public.t_fails('U15 voltar para um plano menor não passa por aqui', format($q$select public.subscribe_plan(%L,'core','simples','mensal','1.0')$q$, :'org_a'));
select public.t_eq('U16 o dono vê as próprias contratações', (select count(*)::text from public.plan_subscriptions where org_id=:'org_a'), '2');
select public.t_fails('U17 ninguém grava contratação direto na tabela', format($q$insert into public.plan_subscriptions(org_id,plan,tier,period,price_cents,terms_version) values (%L,'pro','medio_p','mensal',1,'1.0')$q$, :'org_a'));
select public.t_fails('U18 ninguém muda preço', $$update public.plan_prices set price_cents = 1$$);
select public.t_fails('U19 o app não lê as chaves de configuração', $$select * from public.app_settings$$);
reset role;
select public.t_eq('U20 plano da empresa é Médio', (select plan from public.organizations where id=:'org_a'), 'pro');

-- ===== recusas
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000051';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000051","is_anonymous":false}';
select public.create_organization('a2.com.br','','a2.com.br',null,null,'','1.0') as org_a2 \gset
select public.t_fails('U21 combinação inválida (Simples com tamanho Médio)', format($q$select public.subscribe_plan(%L,'core','medio_p','mensal','1.0')$q$, :'org_a2'));
select public.t_fails('U22 período inexistente', format($q$select public.subscribe_plan(%L,'core','simples','semestral','1.0')$q$, :'org_a2'));
select public.t_fails('U23 sem aceite dos termos', format($q$select public.subscribe_plan(%L,'core','simples','mensal','')$q$, :'org_a2'));
select public.t_fails('U24 plano que não é vendido (PRO)', format($q$select public.subscribe_plan(%L,'scale','simples','mensal','1.0')$q$, :'org_a2'));
reset role;
select public.t_eq('U25 recusas não mudaram a empresa', (select plan from public.organizations where id=:'org_a2'), 'express');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000052';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000052","is_anonymous":false}';
select public.t_fails('U26 quem não é dono da empresa não contrata', format($q$select public.subscribe_plan(%L,'core','simples','mensal','1.0')$q$, :'org_a2'));
select public.t_eq('U27 outro usuário não vê as contratações alheias', (select count(*)::text from public.plan_subscriptions), '0');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000053';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000053","is_anonymous":true}';
select public.create_organization('anon.com.br','','anon.com.br',null,null,'','1.0') as org_anon \gset
select public.t_fails('U28 sessão anônima não contrata (precisa de conta)', format($q$select public.subscribe_plan(%L,'core','simples','mensal','1.0')$q$, :'org_anon'));
reset role;

set role anon;
select public.t_fails('U29 anon não executa', $$select public.subscribe_plan('00000000-0000-0000-0000-000000000000','core','simples','mensal','1.0')$$);
select public.t_eq('U30 anon não lê preços', (select count(*)::text from public.plan_prices), '0');
reset role;

-- ===== salto direto do grátis ao Médio
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000055';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000055","is_anonymous":false}';
select public.create_organization('e.com.br','','e.com.br',null,null,'','1.0') as org_e \gset
select public.t_passes('U31 do grátis direto ao Médio P', format($q$select public.subscribe_plan(%L,'pro','medio_p','mensal','1.0')$q$, :'org_e'));
reset role;
select public.t_eq('U32 empresa E está no Médio', (select plan from public.organizations where id=:'org_e'), 'pro');

-- ===== pedido de proposta aberto é resolvido pela contratação
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000054';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000054","is_anonymous":false}';
select public.create_organization('d.com.br','','d.com.br',null,null,'','1.0') as org_d \gset
select public.request_plan(:'org_d','pro');
reset role;
select public.t_eq('U33 havia um pedido de proposta aberto', (select count(*)::text from public.alerts where org_id=:'org_d' and resolved_at is null and message like 'Pedido de proposta:%'), '1');

-- ===== com a cobrança exigida (futuro Asaas): contrata, mas o plano só muda depois de pago
update public.app_settings set value = 'true' where key = 'billing_required';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000054';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000054","is_anonymous":false}';
select public.t_eq('U34 com cobrança exigida, o status é aguardando pagamento', public.subscribe_plan(:'org_d','pro','medio_p','anual','1.0')->>'billing_status', 'aguardando_pagamento');
reset role;
select public.t_eq('U35 e o plano continua grátis até o pagamento', (select plan from public.organizations where id=:'org_d'), 'express');
select public.t_eq('U36 a contratação ficou registrada aguardando pagamento', (select billing_status from public.plan_subscriptions where org_id=:'org_d'), 'aguardando_pagamento');
update public.app_settings set value = 'false' where key = 'billing_required';
