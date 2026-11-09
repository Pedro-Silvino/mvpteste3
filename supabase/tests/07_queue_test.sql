-- Testes das migrações 20261109000000_claim_next_job e 20261109000100_fk_indexes. Roda depois do 06, no mesmo banco.
-- A parte de concorrência (várias sessões ao mesmo tempo) está no run_local.sh.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

-- jobs pendentes deixados pelos testes anteriores sairiam na frente: este teste só olha os próprios
update public.jobs set status = 'ok' where status in ('pendente','rodando');
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000041','fila@empresa.com.br') on conflict do nothing;
insert into public.organizations(id,name,domain,created_by)
  values ('00000000-0000-0000-0000-0000000000f1','Fila Ltda','fila.com.br','00000000-0000-0000-0000-000000000041');
insert into public.jobs(org_id,kind) select '00000000-0000-0000-0000-0000000000f1','aviso' from generate_series(1,3);
insert into public.jobs(org_id,kind) values ('00000000-0000-0000-0000-0000000000f1','scan_externo');

set role service_role;
select public.t_eq('Q01 devolve um job e o marca como rodando', (select count(*)::text || ':' || max(status) || ':' || max(attempts)::text from public.claim_next_job(array['aviso'])), '1:rodando:1');
select public.t_eq('Q02 sem tipo na lista, nada é pego', (select count(*)::text from public.claim_next_job(array['dossie'])), '0');
select public.t_eq('Q03 pega só do tipo pedido', (select max(kind) from public.claim_next_job(array['scan_externo'])), 'scan_externo');
select count(*) from public.claim_next_job(array['aviso']);
select count(*) from public.claim_next_job(array['aviso']);
select public.t_eq('Q04 fila vazia devolve 0 linhas', (select count(*)::text from public.claim_next_job(array['aviso','scan_externo'])), '0');
reset role;
select public.t_eq('Q05 nenhum job ficou pendente e nenhum foi pego duas vezes', (select count(*)::text || ':' || max(attempts)::text from public.jobs where org_id='00000000-0000-0000-0000-0000000000f1'), '4:1');

-- mais antigo primeiro
update public.jobs set status='ok' where org_id='00000000-0000-0000-0000-0000000000f1';
insert into public.jobs(id,org_id,kind,created_at) values
  ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000f1','aviso', now()),
  ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000f1','aviso', now() - interval '1 hour');
set role service_role;
select public.t_eq('Q06 o job mais antigo sai primeiro', (select id::text from public.claim_next_job(array['aviso'])), '00000000-0000-0000-0000-0000000000a1');
reset role;

-- quem não é o worker não executa
set role anon;
select public.t_fails('Q07 anon não executa', $$select * from public.claim_next_job(array['aviso'])$$);
reset role;
set role authenticated;
select public.t_fails('Q08 usuário logado não executa', $$select * from public.claim_next_job(array['aviso'])$$);
reset role;

-- índices das chaves estrangeiras
select public.t_eq('Q09 índices das chaves estrangeiras criados', (
  select count(*)::text from pg_indexes where schemaname='public' and indexname in (
    'jobs_org_id_idx','jobs_assessment_id_idx','documents_org_id_idx','incidents_org_id_idx','agent_tokens_org_id_idx',
    'reports_assessment_id_idx','scan_results_assessment_id_idx','partner_shares_partner_id_idx',
    'control_results_control_id_idx','evidence_control_id_idx','alerts_control_id_idx')), '11');
