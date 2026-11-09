-- Testes da migração 20261109000200_rate_limit_and_monthly: limite de envios no banco e agendador mensal.
-- Roda depois do 07, no mesmo banco. A parte de concorrência (várias sessões) está no run_local.sh.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

-- ===== limite de envios (janela fixa)
set role service_role;
select public.t_eq('R01 as 10 primeiras chamadas passam', (select count(*) filter (where ok)::text from (select public.rate_limit_hit('t:a', 10, 3600) as ok from generate_series(1, 10)) s), '10');
select public.t_eq('R02 a 11ª é barrada', public.rate_limit_hit('t:a', 10, 3600)::text, 'false');
select public.t_eq('R03 outra chave não é afetada', public.rate_limit_hit('t:b', 10, 3600)::text, 'true');
select public.t_eq('R04 blocked: chave cheia', public.rate_limit_blocked('t:a', 10, 3600)::text, 'true');
select public.t_eq('R05 blocked: chave com folga', public.rate_limit_blocked('t:b', 10, 3600)::text, 'false');
select public.t_eq('R06 blocked não conta evento', public.rate_limit_blocked('t:c', 1, 3600)::text || public.rate_limit_hit('t:c', 1, 3600)::text, 'falsetrue');

-- janela de 2 s: alinha no começo da janela para o teste não depender do relógio
select pg_sleep(2 - mod(extract(epoch from clock_timestamp())::numeric, 2));
select public.rate_limit_hit('t:w', 1, 2);
select public.t_eq('R07 janela cheia barra', public.rate_limit_hit('t:w', 1, 2)::text, 'false');
select pg_sleep(2.1);
select public.t_eq('R08 janela nova libera', public.rate_limit_hit('t:w', 1, 2)::text, 'true');
select public.t_fails('R09 limite inválido é recusado', $$select public.rate_limit_hit('t:x', 0, 3600)$$);
select public.t_fails('R10 chave vazia é recusada', $$select public.rate_limit_hit('', 5, 3600)$$);
reset role;

set role anon;
select public.t_fails('R11 anon não chama rate_limit_hit', $$select public.rate_limit_hit('t:z', 5, 60)$$);
select public.t_fails('R12 anon não lê rate_events', $$select * from public.rate_events$$);
reset role;
set role authenticated;
select public.t_fails('R13 usuário logado não chama rate_limit_blocked', $$select public.rate_limit_blocked('t:z', 5, 60)$$);
select public.t_fails('R14 usuário logado não lê rate_events', $$select * from public.rate_events$$);
reset role;
select public.t_eq('R15 rate_events com RLS ligado e sem policies', (select c.relrowsecurity::text || ':' || (select count(*) from pg_policies p where p.tablename = 'rate_events')::text from pg_class c where c.relname = 'rate_events' and c.relnamespace = 'public'::regnamespace), 'true:0');
select public.t_eq('R16 limpeza apaga janelas antigas', (with old as (insert into public.rate_events(key, window_start, n) values ('t:old', now() - interval '3 days', 1) returning 1), d as (select public.rate_events_cleanup(2) as n from old) select (select count(*) from public.rate_events where key = 't:old')::text), '0');

-- ===== agendador mensal
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000041','fila@empresa.com.br') on conflict do nothing;
insert into public.organizations(id,name,domain,created_by,plan) values
  ('00000000-0000-0000-0000-0000000000b1','Gratis Ltda','gratis.com.br','00000000-0000-0000-0000-000000000041','express'),
  ('00000000-0000-0000-0000-0000000000b2','Vencida Ltda','vencida.com.br','00000000-0000-0000-0000-000000000041','core'),
  ('00000000-0000-0000-0000-0000000000b3','Recente Ltda','recente.com.br','00000000-0000-0000-0000-000000000041','core'),
  ('00000000-0000-0000-0000-0000000000b4','Ocupada Ltda','ocupada.com.br','00000000-0000-0000-0000-000000000041','core'),
  ('00000000-0000-0000-0000-0000000000b5','SemDiagnostico Ltda','semdiag.com.br','00000000-0000-0000-0000-000000000041','pro');
insert into public.assessments(id,org_id,kind,status,created_by,created_at) values
  ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','express','concluido','00000000-0000-0000-0000-000000000041', now() - interval '40 days'),
  ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000b2','express','concluido','00000000-0000-0000-0000-000000000041', now() - interval '40 days'),
  ('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000b3','express','concluido','00000000-0000-0000-0000-000000000041', now() - interval '5 days'),
  ('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-0000000000b4','express','processando','00000000-0000-0000-0000-000000000041', now() - interval '40 days');
insert into public.answers(assessment_id,question_id,value,answered_by) values
  ('00000000-0000-0000-0000-0000000000c2','C01','sim','00000000-0000-0000-0000-000000000041'),
  ('00000000-0000-0000-0000-0000000000c2','C02','nao','00000000-0000-0000-0000-000000000041');

set role service_role;
select public.schedule_monthly();
reset role;
select public.t_eq('S01 plano grátis não ganha verificação mensal', (select count(*)::text from public.assessments where org_id = '00000000-0000-0000-0000-0000000000b1' and kind = 'mensal'), '0');
select public.t_eq('S02 plano pago com diagnóstico de 40 dias ganha uma', (select count(*)::text from public.assessments where org_id = '00000000-0000-0000-0000-0000000000b2' and kind = 'mensal' and status = 'processando'), '1');
select public.t_eq('S03 as respostas foram copiadas', (select count(*)::text from public.answers a join public.assessments s on s.id = a.assessment_id where s.org_id = '00000000-0000-0000-0000-0000000000b2' and s.kind = 'mensal'), '2');
select public.t_eq('S04 um job mensal foi criado para o novo diagnóstico', (select count(*)::text from public.jobs j join public.assessments s on s.id = j.assessment_id where j.kind = 'mensal' and s.org_id = '00000000-0000-0000-0000-0000000000b2'), '1');
select public.t_eq('S05 diagnóstico recente (5 dias) não repete', (select count(*)::text from public.assessments where org_id = '00000000-0000-0000-0000-0000000000b3' and kind = 'mensal'), '0');
select public.t_eq('S06 diagnóstico em andamento não duplica', (select count(*)::text from public.assessments where org_id = '00000000-0000-0000-0000-0000000000b4' and kind = 'mensal'), '0');
select public.t_eq('S07 empresa sem diagnóstico não é agendada', (select count(*)::text from public.assessments where org_id = '00000000-0000-0000-0000-0000000000b5'), '0');

set role service_role;
select public.schedule_monthly();
select public.schedule_monthly();
reset role;
select public.t_eq('S08 chamar de novo não cria outro (idempotente)', (select count(*)::text from public.assessments where org_id = '00000000-0000-0000-0000-0000000000b2' and kind = 'mensal'), '1');

set role anon;
select public.t_fails('S09 anon não agenda', $$select public.schedule_monthly()$$);
reset role;
set role authenticated;
select public.t_fails('S10 usuário logado não agenda', $$select public.schedule_monthly()$$);
reset role;

-- empresa vencida que fica à espera da parte de concorrência do run_local.sh
insert into public.organizations(id,name,domain,created_by,plan) values
  ('00000000-0000-0000-0000-0000000000b6','Concorrente Ltda','concorrente.com.br','00000000-0000-0000-0000-000000000041','core');
insert into public.assessments(id,org_id,kind,status,created_by,created_at) values
  ('00000000-0000-0000-0000-0000000000c6','00000000-0000-0000-0000-0000000000b6','express','concluido','00000000-0000-0000-0000-000000000041', now() - interval '40 days');
