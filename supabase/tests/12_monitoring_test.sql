-- Testes da migração 20261110000200_monitoring (E3): cliente monitorado, relatório mensal e alerta só quando muda.
-- Roda depois do 11, no mesmo banco. O final deixa 3 cenários prontos para os testes de concorrência do run_local.sh.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

\set uo '00000000-0000-0000-0000-000000000081'
\set ux '00000000-0000-0000-0000-000000000082'
\set uc '00000000-0000-0000-0000-000000000083'
\set ur '00000000-0000-0000-0000-000000000084'
\set om '00000000-0000-0000-0000-00000000d001'
\set ox '00000000-0000-0000-0000-00000000d002'
\set orr '00000000-0000-0000-0000-00000000d003'
insert into auth.users(id,email) values (:'uo','mon-dono@parceiro.com.br'),(:'ux','mon-free@parceiro.com.br'),(:'uc','mon-cliente@empresa.com.br'),(:'ur','mon-outro@parceiro.com.br');
insert into public.organizations(id,name,plan,created_by,cnpj_root,configured_at) values
 (:'om','Monitor Dono','core',:'uo','41000001',now()),
 (:'ox','Monitor Gratis','express',:'ux','42000002',now()),
 (:'orr','Monitor Outro','core',:'ur','43000003',now());
insert into public.memberships(org_id,user_id,role) values (:'om',:'uo','owner'),(:'ox',:'ux','owner'),(:'orr',:'ur','owner');
-- clientes: 1..8 da carteira OM, 11 da OX (grátis), 21 da OR
insert into public.organizations(id,name,plan,created_by,domain)
 select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0'))::uuid, 'mcli-' || n, 'express', :'uo', 'mcli' || n || '.com.br' from unnest(array[1,2,3,4,5,6,7,8,11,21]) n;
insert into public.memberships(org_id,user_id,role)
 select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0'))::uuid,
        case when n <= 8 then :'uo'::uuid when n = 11 then :'ux'::uuid else :'ur'::uuid end, 'owner' from unnest(array[1,2,3,4,5,6,7,8,11,21]) n;
insert into public.portfolio_clients(client_org, owner_org, created_by)
 select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0'))::uuid,
        case when n <= 8 then :'om'::uuid when n = 11 then :'ox'::uuid else :'orr'::uuid end,
        case when n <= 8 then :'uo'::uuid when n = 11 then :'ux'::uuid else :'ur'::uuid end from unnest(array[1,2,3,4,5,6,7,8,11,21]) n;
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c1 from (values (1)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c2 from (values (2)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c3 from (values (3)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c4 from (values (4)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c5 from (values (5)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c6 from (values (6)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c7 from (values (7)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c11 from (values (11)) v(n) \gset
select ('00000000-0000-0000-0002-' || lpad(to_hex(n), 12, '0')) as c21 from (values (21)) v(n) \gset

select public.t_eq('M00 limite incluído: Simples 5 e Médio 25', (select string_agg(plan || ':' || monitored_included, ',' order by plan) from public.plan_limits where plan in ('core','pro')), 'core:5,pro:25');

-- ===== regras para ligar
select public.t_as(:'ux');
set role authenticated;
select public.t_fails('M01 o teste grátis não monitora', format($q$select public.enable_monitoring(%L,%L,'a@b.com.br',true,'v1','parceiro')$q$, :'ox', :'c11'));
reset role;
select public.t_as(:'uo');
set role authenticated;
select public.t_fails('M02 sem autorização do cliente não liga', format($q$select public.enable_monitoring(%L,%L,'a@b.com.br',false,'v1','parceiro')$q$, :'om', :'c1'));
select public.t_fails('M03 sem versão do texto de autorização não liga', format($q$select public.enable_monitoring(%L,%L,'a@b.com.br',true,' ','parceiro')$q$, :'om', :'c1'));
select public.t_fails('M04 e-mail inválido é recusado', format($q$select public.enable_monitoring(%L,%L,'sem-arroba',true,'v1','parceiro')$q$, :'om', :'c1'));
select public.t_fails('M05 envio direto exige e-mail do cliente', format($q$select public.enable_monitoring(%L,%L,'',true,'v1','direto')$q$, :'om', :'c1'));
select public.t_fails('M06 cliente fora da carteira não liga', format($q$select public.enable_monitoring(%L,%L,'a@b.com.br',true,'v1','parceiro')$q$, :'om', :'c21'));
reset role;
select public.t_as(:'ur');
set role authenticated;
select public.t_fails('M07 outro parceiro não liga cliente alheio', format($q$select public.enable_monitoring(%L,%L,'a@b.com.br',true,'v1','parceiro')$q$, :'om', :'c1'));
reset role;

-- ===== incluído no plano (5) e extra registrado
select public.t_as(:'uo');
set role authenticated;
select public.t_eq('M08 1º cliente monitorado não é extra', public.enable_monitoring(:'om', :'c1', 'cliente1@empresa.com.br', true, 'v1', 'direto')->>'extra', 'false');
select public.enable_monitoring(:'om', :'c2', '', true, 'v1', 'parceiro');
select public.enable_monitoring(:'om', :'c3', '', true, 'v1', 'parceiro');
select public.enable_monitoring(:'om', :'c4', '', true, 'v1', 'parceiro');
select public.t_eq('M09 o 5º ainda está dentro do incluído', public.enable_monitoring(:'om', :'c5', '', true, 'v1', 'parceiro')->>'extra', 'false');
select public.t_eq('M10 o 6º passa do incluído e fica registrado como extra', public.enable_monitoring(:'om', :'c6', '', true, 'v1', 'parceiro')->>'extra', 'true');
select public.t_eq('M11 ligar de novo é idempotente e mantém a marca de extra', public.enable_monitoring(:'om', :'c6', 'novo@empresa.com.br', true, 'v1', 'direto')->>'extra', 'true');
select public.t_eq('M12 o dono vê os 6 monitorados', (select count(*)::text from public.monitored_clients), '6');
reset role;
select public.t_eq('M13 só 1 extra registrado', (select count(*)::text from public.monitored_clients where owner_org = :'om' and is_extra), '1');
select public.t_eq('M14 autorização registrada: quem, quando e versão do texto', (select (authorized_by = :'uo' and authorized_at is not null and auth_text_version = 'v1')::text from public.monitored_clients where client_org = :'c1'), 'true');
select public.t_eq('M15 a ligação vai para a auditoria com a marca de extra', (select count(*)::text from public.audit_log where action = 'monitor.enable' and org_id = :'om' and meta->>'extra' = 'true'), '1');
select public.t_eq('M16 modo padrão é "primeiro ao parceiro"', (select report_mode from public.monitored_clients where client_org = :'c2'), 'parceiro');

select public.t_as(:'ur');
set role authenticated;
select public.t_eq('M17 outro parceiro não vê os monitorados', (select count(*)::text from public.monitored_clients where owner_org = :'om'), '0');
reset role;
insert into public.memberships(org_id,user_id,role) values (:'c1', :'uc', 'owner');
select public.t_as(:'uc');
set role authenticated;
select public.t_eq('M18 o próprio cliente não lê a tabela de monitoramento nem os relatórios', (select (select count(*) from public.monitored_clients) + (select count(*) from public.monitor_reports) + (select count(*) from public.monitor_snapshots) + (select count(*) from public.monitor_alerts))::text, '0');
select public.t_fails('M19 ninguém grava monitoramento direto', format($q$update public.monitored_clients set status = 'ativo', contact_email = 'x@y.com' where client_org = %L$q$, :'c1'));
reset role;

-- ===== pausar e agendar
select public.t_as(:'uo');
set role authenticated;
select public.disable_monitoring(:'om', :'c3');
reset role;
select public.t_eq('M20 pausar muda o estado', (select status from public.monitored_clients where client_org = :'c3'), 'pausado');
insert into public.monitored_clients(client_org, owner_org, status, authorized_by, authorized_at, auth_text_version)
 values (:'c11', :'ox', 'ativo', :'ux', now(), 'v1');   -- dono no grátis (simula quem voltou ao teste)
set role service_role;
select public.schedule_monitoring(30) as sched1 \gset
select public.schedule_monitoring(30) as sched2 \gset
reset role;
select public.t_eq('M21 agenda os ativos (c1, c2, c4, c5, c6) e não duplica', :'sched1' || ',' || :'sched2', '5,0');
select public.t_eq('M22 pausado e dono do grátis não são agendados', (select count(*)::text from public.jobs where kind = 'monitor' and org_id in (:'c3', :'c11')), '0');
select public.t_eq('M23 o job usa o tipo monitor e aponta para o cliente', (select count(*)::text from public.jobs where kind = 'monitor' and org_id = :'c1' and payload->>'owner_org' = :'om'), '1');
reset role;
select public.t_as(:'uo');
set role authenticated;
select public.t_fails('M24 só o servidor agenda', $$select public.schedule_monitoring(30)$$);
reset role;

-- ===== o cliente para de receber (link assinado)
set role service_role;
select public.monitor_stop_signature(:'c1') as sig1 \gset
select public.monitor_target(:'c1')->>'contact_email' as mail1 \gset
reset role;
select public.t_eq('M25 o servidor lê o e-mail e a assinatura do link', :'mail1' || ',' || (length(:'sig1') = 64)::text, 'cliente1@empresa.com.br,true');
set role anon;
select public.t_eq('M26 assinatura errada não para nada', public.stop_monitoring_by_link(:'c1', 'assinatura-falsa'), 'invalid');
select public.t_eq('M27 assinatura nula não para nada', coalesce(public.stop_monitoring_by_link(:'c1', null), 'invalid'), 'invalid');
select public.t_fails('M28 anônimo não lê o alvo do monitoramento', format($q$select public.monitor_target(%L)$q$, :'c1'));
select public.t_fails('M29 anônimo não pede a assinatura', format($q$select public.monitor_stop_signature(%L)$q$, :'c1'));
reset role;
select public.t_eq('M30 continua ativo depois das tentativas inválidas', (select status from public.monitored_clients where client_org = :'c1'), 'ativo');
set role anon;
select public.t_eq('M31 link válido para o monitoramento', public.stop_monitoring_by_link(:'c1', :'sig1'), 'stopped');
select public.t_eq('M32 o link vale de novo sem erro (idempotente)', public.stop_monitoring_by_link(:'c1', :'sig1'), 'stopped');
reset role;
select public.t_eq('M33 parado e com o e-mail do cliente apagado', (select status || ':' || coalesce(contact_email, 'sem-email') from public.monitored_clients where client_org = :'c1'), 'parado:sem-email');
select public.t_eq('M34 parar fica na auditoria uma vez só', (select count(*)::text from public.audit_log where action = 'monitor.stop' and org_id = :'c1'), '1');
select public.t_as(:'uo');
set role authenticated;
select public.t_fails('M35 o parceiro não reativa quem pediu para parar', format($q$select public.enable_monitoring(%L,%L,'x@y.com.br',true,'v2','direto')$q$, :'om', :'c1'));
reset role;
update public.monitored_clients set last_scheduled_at = now() - interval '40 days' where client_org <> :'c1';
update public.jobs set status = 'ok' where kind = 'monitor';
set role service_role;
select public.schedule_monitoring(30) as sched3 \gset
reset role;
select public.t_eq('M36 depois do intervalo agenda de novo e pula quem parou', :'sched3', '4');

-- ===== rodada: só avisa o que é novo; um relatório por mês
set role service_role;
select public.monitor_record_run(:'c2', '{"checks":{"X01":"ok"}}'::jsonb, array[]::text[], '{"n":1}'::jsonb) as r1 \gset
reset role;
select public.t_eq('M37 1ª rodada é a linha de base: sem alerta e com relatório', (:'r1'::jsonb->>'first_run') || ',' || jsonb_array_length(:'r1'::jsonb->'new')::text || ',' || ((:'r1'::jsonb->>'report_id') is not null)::text, 'true,0,true');
set role service_role;
select public.monitor_record_run(:'c2', '{"checks":{"X01":"falha"}}'::jsonb, array['spf_removed','cert_expiring'], '{"n":2}'::jsonb) as r2 \gset
select public.monitor_record_run(:'c2', '{"checks":{"X01":"falha"}}'::jsonb, array['spf_removed','cert_expiring'], '{"n":3}'::jsonb) as r3 \gset
reset role;
select public.t_eq('M38 problemas novos voltam para avisar', (select string_agg(x, ',' order by x) from jsonb_array_elements_text(:'r2'::jsonb->'new') x), 'cert_expiring,spf_removed');
select public.t_eq('M39 o mesmo problema não é avisado de novo', jsonb_array_length(:'r3'::jsonb->'new')::text, '0');
select public.t_eq('M40 só um relatório por cliente e mês', (select count(*)::text from public.monitor_reports where client_org = :'c2'), '1');
select public.t_eq('M41 o relatório repetido do mês não manda e-mail (report_id nulo)', ((:'r3'::jsonb->>'report_id') is null)::text, 'true');
set role service_role;
select public.monitor_record_run(:'c2', '{}'::jsonb, array['cert_expiring'], '{}'::jsonb) as r4 \gset
select public.monitor_record_run(:'c2', '{}'::jsonb, array['cert_expiring','spf_removed'], '{}'::jsonb) as r5 \gset
reset role;
select public.t_eq('M42 problema resolvido sai da lista', (select count(*)::text from public.monitor_alerts where client_org = :'c2' and fingerprint = 'cert_expiring'), '1');
select public.t_eq('M43 problema que volta depois de resolvido é novo de novo', (select string_agg(x, ',') from jsonb_array_elements_text(:'r5'::jsonb->'new') x), 'spf_removed');
select public.t_eq('M44 foto da checagem guardada', (select (snapshot is not null)::text from public.monitor_snapshots where client_org = :'c2'), 'true');
set role service_role;
select public.t_eq('M45 cliente parado não é monitorado (rodada ignorada)', (public.monitor_record_run(:'c1', '{}'::jsonb, array['x'], '{}'::jsonb))->>'skipped', 'true');
select public.t_eq('M46 cliente pausado também não', (public.monitor_record_run(:'c3', '{}'::jsonb, array['x'], '{}'::jsonb))->>'skipped', 'true');
reset role;
select public.t_as(:'ur');
set role authenticated;
select public.t_eq('M47 outro parceiro não lê foto nem alertas', (select (select count(*) from public.monitor_snapshots) + (select count(*) from public.monitor_alerts))::text, '0');
select public.t_fails('M48 usuário comum não registra rodada', format($q$select public.monitor_record_run(%L, '{}'::jsonb, array['x'], '{}'::jsonb)$q$, :'c2'));
reset role;
select public.t_as(:'uo');
set role authenticated;
select public.t_eq('M49 o dono lê o relatório do mês', (select count(*)::text from public.monitor_reports where client_org = :'c2'), '1');
reset role;

-- ===== cenários para a concorrência
-- A: 4 clientes ativos no Simples (incluído 5) e 6 candidatos para ligar ao mesmo tempo
-- B: 4 clientes ativos nunca agendados e 6 chamadas simultâneas do agendador
-- C: 1 cliente ativo e 6 rodadas simultâneas com o mesmo problema
\set oa '00000000-0000-0000-0000-00000000d0a1'
\set ob '00000000-0000-0000-0000-00000000d0b1'
\set ua '00000000-0000-0000-0000-0000000000a9'
insert into auth.users(id,email) values (:'ua','mon-conc@parceiro.com.br');
insert into public.organizations(id,name,plan,created_by,cnpj_root,configured_at) values
 (:'oa','Monitor Conc A','core',:'ua','44000004',now()),
 (:'ob','Monitor Conc B','core',:'ua','45000005',now());
insert into public.memberships(org_id,user_id,role) values (:'oa',:'ua','owner'),(:'ob',:'ua','owner');
insert into public.organizations(id,name,plan,created_by,domain)
 select ('00000000-0000-0000-0003-' || lpad(to_hex(n), 12, '0'))::uuid, 'ccli-' || n, 'express', :'ua', 'ccli' || n || '.com.br' from generate_series(1,15) n;
insert into public.memberships(org_id,user_id,role)
 select ('00000000-0000-0000-0003-' || lpad(to_hex(n), 12, '0'))::uuid, :'ua', 'owner' from generate_series(1,15) n;
insert into public.portfolio_clients(client_org, owner_org, created_by)
 select ('00000000-0000-0000-0003-' || lpad(to_hex(n), 12, '0'))::uuid, case when n <= 10 then :'oa'::uuid else :'ob'::uuid end, :'ua' from generate_series(1,15) n;
-- A: clientes 1..4 já ativos (is_extra false); 5..10 serão ligados em paralelo
insert into public.monitored_clients(client_org, owner_org, status, authorized_by, authorized_at, auth_text_version)
 select ('00000000-0000-0000-0003-' || lpad(to_hex(n), 12, '0'))::uuid, :'oa', 'ativo', :'ua', now(), 'v1' from generate_series(1,4) n;
-- B: clientes 11..14 ativos e nunca agendados; C: cliente 15 ativo
insert into public.monitored_clients(client_org, owner_org, status, authorized_by, authorized_at, auth_text_version)
 select ('00000000-0000-0000-0003-' || lpad(to_hex(n), 12, '0'))::uuid, :'ob', 'ativo', :'ua', now(), 'v1' from generate_series(11,15) n;
select public.t_eq('M50 cenários de concorrência prontos', (select count(*)::text from public.monitored_clients where owner_org in (:'oa', :'ob')), '9');
