-- Testes da migração 20261101000000_launch_plans.sql (planos, funil, aprovação de parceiro, PDF completo).
-- Roda depois do 04_wiring_test.sql, no mesmo banco. Usa as empresas e usuários criados no 03_worm_vault_test.sql:
--   1111 = scale (dono u_pro), 2222 = scale (dono u_scale), 3333 = core (dono u_pro)
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

\set scale1 '11111111-1111-1111-1111-111111111111'
\set core '33333333-3333-3333-3333-333333333333'
\set u_owner '00000000-0000-0000-0000-000000000021'
\set u_staff '00000000-0000-0000-0000-000000000024'

insert into public.organizations(id, name, plan, created_by) values
 ('44444444-4444-4444-4444-444444444444', 'Empresa Pro', 'pro', '00000000-0000-0000-0000-000000000021'),
 ('55555555-5555-5555-5555-555555555555', 'Empresa Gratis', 'express', '00000000-0000-0000-0000-000000000021');
insert into public.memberships(org_id, user_id, role) values
 ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000021', 'owner'),
 ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000021', 'owner');
insert into public.assessments(org_id, kind, status) values ('44444444-4444-4444-4444-444444444444', 'express', 'concluido');
\set pro '44444444-4444-4444-4444-444444444444'
\set free '55555555-5555-5555-5555-555555555555'

-- ===== Quem acessa o quê
select public.t_eq('L01 pro tem o processo guiado', (select public.org_is_pro(:'pro')::text), 'true');
select public.t_eq('L02 scale também', (select public.org_is_pro(:'scale1')::text), 'true');
select public.t_eq('L03 core (Simples) não', (select public.org_is_pro(:'core')::text), 'false');
select public.t_eq('L04 grátis não', (select public.org_is_pro(:'free')::text), 'false');
select public.t_eq('L05 cofre só no PRO futuro (scale)', (select public.org_can_use_vault(:'pro')::text || ':' || public.org_can_use_vault(:'scale1')::text), 'false:true');
select public.t_eq('L06 fornecedores só no PRO futuro (scale)', (select public.org_can_use_tprm(:'pro')::text || ':' || public.org_can_use_tprm(:'scale1')::text), 'false:true');
select public.t_eq('L07 evidência: pro sim, core e grátis não', (select public.org_can_collect_evidence(:'pro')::text || ':' || public.org_can_collect_evidence(:'core')::text || ':' || public.org_can_collect_evidence(:'free')::text), 'true:false:false');
select public.t_fails('L08 nomes antigos recusados na constraint', $q$update public.organizations set plan = '360' where id = '55555555-5555-5555-5555-555555555555'$q$);

-- ===== Funil: pedido de proposta
set role authenticated;
set request.jwt.claim.sub = :'u_owner';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_passes('L10 pede o plano Simples', format($q$select public.request_plan(%L, 'core')$q$, :'free'));
select public.t_passes('L11 troca para auditoria com profissional', format($q$select public.request_plan(%L, 'auditoria')$q$, :'free'));
select public.t_fails('L12 não pede o PRO futuro', format($q$select public.request_plan(%L, 'scale')$q$, :'free'));
select public.t_fails('L13 não pede nome antigo', format($q$select public.request_plan(%L, 'essencial')$q$, :'free'));
reset role;
select public.t_eq('L14 um pedido aberto, agora auditoria', (select count(*)::text || ':' || max(message) from public.alerts where org_id = :'free' and message like 'Pedido de proposta:%'), '1:Pedido de proposta: auditoria com profissional');

-- ===== Equipe ativa o plano
set role authenticated;
set request.jwt.claim.sub = :'u_staff';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000024","is_anonymous":false}';
select public.t_passes('L15 staff ativa o Simples', format($q$select public.staff_set_plan(%L, 'core')$q$, :'free'));
select public.t_fails('L16 staff não usa nome antigo', format($q$select public.staff_set_plan(%L, 'dossie')$q$, :'free'));
reset role;
select public.t_eq('L17 pedido resolvido ao ativar', (select count(*)::text from public.alerts where org_id = :'free' and resolved_at is null and message like 'Pedido de proposta:%'), '0');

-- ===== Verificação de portas: só o plano Médio em diante assina
set role authenticated;
set request.jwt.claim.sub = :'u_owner';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_fails('L18 Simples não assina a varredura de portas', format($q$select public.sign_active_scan(%L)$q$, :'core'));
select public.t_passes('L19 Médio assina a varredura de portas', format($q$select public.sign_active_scan(%L)$q$, :'pro'));
reset role;

-- ===== Documentos e dossiê: Médio em diante
set role authenticated;
set request.jwt.claim.sub = :'u_owner';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_fails('L20 Simples não pede documento', format($q$select public.request_document(%L, 'politica', '{}'::jsonb)$q$, :'free'));
select public.t_passes('L21 Médio pede documento', format($q$select public.request_document(%L, 'politica', '{}'::jsonb)$q$, :'pro'));
select public.t_fails('L22 Simples não pede dossiê', format($q$select public.request_dossier(%L)$q$, :'free'));
select public.t_passes('L23 Médio pede dossiê', format($q$select public.request_dossier(%L)$q$, :'pro'));
reset role;

-- ===== PDF completo no Storage: só Médio em diante (o resumo grátis e o mensal ficam livres)
insert into storage.objects(bucket_id, name) values
 ('reports', '55555555-5555-5555-5555-555555555555/a1/express.pdf'),
 ('reports', '55555555-5555-5555-5555-555555555555/a1/mensal.pdf'),
 ('reports', '55555555-5555-5555-5555-555555555555/a1/express-completo.pdf'),
 ('reports', '55555555-5555-5555-5555-555555555555/dossie/x.pdf'),
 ('reports', '44444444-4444-4444-4444-444444444444/a1/express-completo.pdf');
set role authenticated;
set request.jwt.claim.sub = :'u_owner';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_eq('L30 Simples lê só express e mensal', (select count(*)::text from storage.objects where name like '55555555-5555-5555-5555-555555555555/%'), '2');
select public.t_eq('L31 Médio lê o completo', (select count(*)::text from storage.objects where name like '44444444-4444-4444-4444-444444444444/%'), '1');
set request.jwt.claim.sub = :'u_staff';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000024","is_anonymous":false}';
select public.t_eq('L32 staff lê tudo', (select count(*)::text from storage.objects where name ~ '^(44444444|55555555)'), '5');
reset role;
