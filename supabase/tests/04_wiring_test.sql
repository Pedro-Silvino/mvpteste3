-- Testes da migração 20261031000000_cat_tprm_wiring.sql. Roda depois do 03_worm_vault_test.sql, no mesmo banco
-- (usa as empresas e usuários criados lá). Cada linha imprime "ok: ..." ou "FAIL: ...".
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

\set pro '11111111-1111-1111-1111-111111111111'
\set scale '22222222-2222-2222-2222-222222222222'
\set core '33333333-3333-3333-3333-333333333333'
\set u_pro '00000000-0000-0000-0000-000000000021'
\set u_scale '00000000-0000-0000-0000-000000000022'
\set u_viewer '00000000-0000-0000-0000-000000000023'

insert into public.assessments(org_id, kind, status) values (:'pro', 'express', 'concluido'), (:'scale', 'express', 'rascunho');

-- ===== jobs e scan_results
select public.t_passes('V01 job dossie aceito', format($q$insert into public.jobs(org_id, kind) values (%L, 'dossie')$q$, :'core'));
delete from public.jobs where org_id = :'core';
select public.t_fails('V02 job de tipo inventado recusado', format($q$insert into public.jobs(org_id, kind) values (%L, 'xpto')$q$, :'core'));
select public.t_passes('V03 módulo portas aceito', format($q$insert into public.scan_results(org_id, module, collector_version, summary, sha256, collected_at) values (%L, 'portas', 'asm-1.0', '{}'::jsonb, repeat('a',64), now())$q$, :'pro'));
select public.t_fails('V04 módulo inventado recusado', format($q$insert into public.scan_results(org_id, module, collector_version, summary, sha256, collected_at) values (%L, 'xpto', 'x', '{}'::jsonb, repeat('a',64), now())$q$, :'pro'));

-- ===== autorização de varredura ativa
set role authenticated;
set request.jwt.claim.sub = :'u_pro';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_passes('V05 dono assina a varredura ativa', format($q$select public.sign_active_scan(%L)$q$, :'pro'));
select public.t_passes('V06 assinar de novo não duplica nem erra', format($q$select public.sign_active_scan(%L)$q$, :'pro'));
select public.t_eq('V07 uma autorização ativa', (select count(*)::text from public.authorizations where org_id = :'pro' and kind = 'scan_ativo'), '1');
select public.t_fails('V08 não assina por outra empresa', format($q$select public.sign_active_scan(%L)$q$, :'scale'));
set request.jwt.claim.sub = :'u_viewer';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000023","is_anonymous":false}';
select public.t_fails('V09 viewer não assina', format($q$select public.sign_active_scan(%L)$q$, :'pro'));
set request.jwt.claim.sub = :'u_pro';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":true}';
select public.t_fails('V10 sessão anônima não assina', format($q$select public.sign_active_scan(%L)$q$, :'core'));
reset role;
select public.t_eq('V11 assinatura foi para o audit_log', (select count(*)::text from public.audit_log where action = 'scan_ativo.sign'), '1');

-- ===== destinos de aviso
set role authenticated;
set request.jwt.claim.sub = :'u_pro';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.add_notification_target(:'pro', 'slack', 'https://hooks.slack.com/services/T000/B000/XXXXXXXX') as tid \gset
select public.t_eq('V12 slack válido cadastrado', (:'tid' ~ '^[0-9a-f-]{36}$')::text, 'true');
select public.t_passes('V13 teams válido', format($q$select public.add_notification_target(%L, 'teams', 'https://contoso.webhook.office.com/webhookb2/abc/IncomingWebhook/def')$q$, :'pro'));
select public.t_passes('V14 e-mail válido', format($q$select public.add_notification_target(%L, 'email', 'ti@empresa.com.br')$q$, :'pro'));
select public.t_fails('V15 http recusado', format($q$select public.add_notification_target(%L, 'slack', 'http://hooks.slack.com/services/T000/B000/XXXXXXXX')$q$, :'pro'));
select public.t_fails('V16 host falso recusado', format($q$select public.add_notification_target(%L, 'slack', 'https://hooks.slack.com.evil.example/services/T000/B000/XXXXXXXX')$q$, :'pro'));
select public.t_fails('V17 teams fora do domínio recusado', format($q$select public.add_notification_target(%L, 'teams', 'https://evil.example/webhookb2/abc/IncomingWebhook')$q$, :'pro'));
select public.t_fails('V18 e-mail inválido recusado', format($q$select public.add_notification_target(%L, 'email', 'sem-arroba')$q$, :'pro'));
select public.t_fails('V19 tipo inválido recusado', format($q$select public.add_notification_target(%L, 'sms', '11999999999')$q$, :'pro'));
select public.t_fails('V20 insert direto negado', format($q$insert into public.org_notification_targets(org_id, kind, value) values (%L, 'email', 'a@b.com')$q$, :'pro'));
select public.t_eq('V21 dono lê os próprios destinos', (select count(*)::text from public.org_notification_targets), '3');
select public.t_passes('V22 mais 2 cabem (limite de 5)', format($q$select public.add_notification_target(%L,'email','a@empresa.com.br'), public.add_notification_target(%L,'email','b@empresa.com.br')$q$, :'pro', :'pro'));
select public.t_fails('V23 sexto destino recusado', format($q$select public.add_notification_target(%L, 'email', 'c@empresa.com.br')$q$, :'pro'));
set request.jwt.claim.sub = :'u_viewer';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000023","is_anonymous":false}';
select public.t_eq('V24 viewer não lê destinos (URL é segredo)', (select count(*)::text from public.org_notification_targets), '0');
select public.t_fails('V25 viewer não remove', format($q$select public.remove_notification_target(%L)$q$, :'tid'));
set request.jwt.claim.sub = :'u_scale';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000022","is_anonymous":false}';
select public.t_eq('V26 outra empresa não vê destinos', (select count(*)::text from public.org_notification_targets), '0');
select public.t_fails('V27 outra empresa não remove', format($q$select public.remove_notification_target(%L)$q$, :'tid'));
set request.jwt.claim.sub = :'u_pro';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_passes('V28 dono remove', format($q$select public.remove_notification_target(%L)$q$, :'tid'));
reset role;
select public.t_eq('V29 log não guarda a URL', (select count(*)::text from public.audit_log where action like 'notification_target.%' and (target like '%hooks.slack%' or meta::text like '%hooks.slack%')), '0');

-- ===== dossiê
set role authenticated;
set request.jwt.claim.sub = :'u_pro';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_passes('V30 dono do plano com cofre pede o dossiê', format($q$select public.request_dossier(%L)$q$, :'pro'));
select public.t_passes('V31 pedir de novo não duplica', format($q$select public.request_dossier(%L)$q$, :'pro'));
reset role;
select public.t_eq('V32 um job de dossiê pendente', (select count(*)::text from public.jobs where org_id = :'pro' and kind = 'dossie'), '1');
select public.t_eq('V33 job ligado ao diagnóstico concluído', (select (assessment_id is not null)::text from public.jobs where org_id = :'pro' and kind = 'dossie'), 'true');
set role authenticated;
set request.jwt.claim.sub = :'u_viewer';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000023","is_anonymous":false}';
select public.t_fails('V34 viewer não pede', format($q$select public.request_dossier(%L)$q$, :'pro'));
set request.jwt.claim.sub = :'u_pro';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","is_anonymous":false}';
select public.t_fails('V35 plano core não tem dossiê', format($q$select public.request_dossier(%L)$q$, :'core'));
set request.jwt.claim.sub = :'u_scale';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000022","is_anonymous":false}';
select public.t_fails('V36 sem diagnóstico concluído não pede', format($q$select public.request_dossier(%L)$q$, :'scale'));
reset role;

-- ===== fornecedor com CNPJ e e-mail
set role authenticated;
set request.jwt.claim.sub = :'u_scale';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000022","is_anonymous":false}';
select public.add_vendor(:'scale', 'Gráfica Beta Ltda', 'beta.com.br', 'media', '12.345.678/0001-90', 'contato@beta.com.br') as vid \gset
select public.t_eq('V37 CNPJ vira só dígitos', (select cnpj from public.vendor_organizations where id = :'vid'), '12345678000190');
select public.t_eq('V38 e-mail guardado em minúsculas', (select contact_email from public.vendor_organizations where id = :'vid'), 'contato@beta.com.br');
select public.t_fails('V39 CNPJ com tamanho errado', format($q$select public.add_vendor(%L,'Gama','gama.com.br','baixa','123','a@b.com')$q$, :'scale'));
select public.t_fails('V40 e-mail inválido', format($q$select public.add_vendor(%L,'Delta','delta.com.br','baixa',null,'sem-arroba')$q$, :'scale'));
select public.t_passes('V41 chamada de 4 argumentos continua valendo', format($q$select public.add_vendor(%L,'Epsilon','epsilon.com.br','baixa')$q$, :'scale'));
reset role;
