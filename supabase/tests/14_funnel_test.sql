-- Testes da migração 20261110000400_funnel (E5): medição por origem, sem dado pessoal, uma vez por degrau.
-- Roda depois do 13, no mesmo banco.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

\set fu '00000000-0000-0000-0000-00000000e501'
\set fv '00000000-0000-0000-0000-00000000e502'
\set fs '00000000-0000-0000-0000-00000000e503'
\set fp '00000000-0000-0000-0000-00000000e504'
insert into auth.users(id,email) values (:'fu','funil-a@empresa.com.br'),(:'fv','funil-b@empresa.com.br'),(:'fs','funil-staff@datadops.com.br'),(:'fp','funil-parceiro@seguros.com.br');
update public.profiles set is_staff = true where id = :'fs';

-- parceiro para a origem
select public.t_as(:'fp');
set role authenticated;
select public.register_partner('Parceiro Funil','corretor','') as code_f \gset
reset role;

-- empresa A: direta, sem perfil. Empresa B: veio do parceiro, perfil cliente-corretor.
select public.t_as(:'fu');
set role authenticated;
select public.create_organization('funil-a.com.br','','funil-a.com.br',null,null,'','1.0') as oa \gset
reset role;
select public.t_as(:'fv');
set role authenticated;
select public.create_organization('funil-b.com.br','','funil-b.com.br',null,null,:'code_f','1.0') as ob \gset
select public.set_org_profile(:'ob', 'cliente-corretor');
reset role;

select public.t_eq('F01 criar a empresa registra "iniciou"', (select count(*)::text from public.funnel_events where org_id in (:'oa', :'ob') and event = 'iniciou'), '2');

-- terminou o diagnóstico (uma vez só)
update public.assessments set status = 'concluido', completed_at = now() where org_id = :'ob' and kind = 'express';
update public.assessments set status = 'processando' where org_id = :'ob' and kind = 'express';
update public.assessments set status = 'concluido' where org_id = :'ob' and kind = 'express';
select public.t_eq('F02 terminar o diagnóstico conta uma vez, mesmo concluindo de novo', (select count(*)::text from public.funnel_events where org_id = :'ob' and event = 'terminou'), '1');
select public.t_eq('F03 diagnóstico mensal não conta como "terminou"', (select count(*)::text from public.funnel_events where org_id = :'oa' and event = 'terminou'), '0');

-- configurou
select public.t_as(:'fv');
set role authenticated;
select public.configure_organization(:'ob', '77888999000181', '', '11-50', 'servicos');
select public.configure_organization(:'ob', '77888999000181', 'Razão', '11-50', 'servicos');
reset role;
select public.t_eq('F04 configurar o CNPJ conta uma vez, mesmo reconfigurando', (select count(*)::text from public.funnel_events where org_id = :'ob' and event = 'configurou'), '1');

-- pediu plano: contratação e pedido de proposta
select public.t_as(:'fv');
set role authenticated;
select public.subscribe_plan(:'ob', 'core', 'simples', 'mensal', '1.0');
reset role;
insert into public.alerts(org_id, severity, message) values (:'oa', 'info', 'Pedido de proposta: plano pro');
insert into public.alerts(org_id, severity, message) values (:'oa', 'info', 'Pedido de proposta: auditoria');
insert into public.alerts(org_id, severity, message) values (:'oa', 'info', 'Outro aviso qualquer');
select public.t_eq('F05 contratar plano registra "pediu_plano"', (select count(*)::text from public.funnel_events where org_id = :'ob' and event = 'pediu_plano'), '1');
select public.t_eq('F06 pedido de proposta conta uma vez e outro alerta não conta', (select count(*)::text from public.funnel_events where org_id = :'oa' and event = 'pediu_plano'), '1');

-- gerou análise (organização dona da análise)
insert into public.client_analyses(owner_org, client_org, period, mode, source, counted, auth_text_version, created_by)
  values (:'ob', :'oa', current_date, 'parceiro', 'plano', true, 'v1', :'fv'), (:'ob', :'oa', current_date, 'parceiro', 'plano', false, 'v1', :'fv');
select public.t_eq('F07 gerar análise conta uma vez por empresa dona', (select count(*)::text from public.funnel_events where org_id = :'ob' and event = 'gerou_analise'), '1');

-- painel da equipe
select public.t_as(:'fs');
set role authenticated;
select public.staff_funnel(current_date, current_date) as fun \gset
reset role;
select public.t_eq('F08 parceiro + perfil aparecem como uma origem', (select (x->>'iniciou') || ',' || (x->>'terminou') || ',' || (x->>'configurou') || ',' || (x->>'gerou_analise') || ',' || (x->>'pediu_plano') from jsonb_array_elements(:'fun'::jsonb) x where x->>'origem' = :'code_f' and x->>'perfil' = 'cliente-corretor'), '1,1,1,1,1');
select public.t_eq('F09 sem parceiro conta como "direto" e sem perfil como "sem-perfil"', (select count(*)::text from jsonb_array_elements(:'fun'::jsonb) x where x->>'origem' = 'direto' and x->>'perfil' = 'sem-perfil' and (x->>'iniciou')::int >= 1 and (x->>'pediu_plano')::int >= 1), '1');
select public.t_eq('F10 período sem eventos vem vazio', (public.staff_funnel('2000-01-01', '2000-01-02'))::text, '[]');

-- quem pode ler
select public.t_as(:'fv');
set role authenticated;
select public.t_fails('F11 usuário comum não lê o funil', format($q$select public.staff_funnel(current_date, current_date)$q$));
select public.t_eq('F12 usuário comum não lê a tabela de eventos', (select count(*)::text from public.funnel_events), '0');
select public.t_fails('F13 ninguém grava evento direto', format($q$insert into public.funnel_events(org_id,event) values (%L,'terminou')$q$, :'oa'));
select public.t_fails('F14 a função de registro não é chamável', format($q$select public.funnel_record(%L,'terminou')$q$, :'oa'));
reset role;

-- sem dado pessoal
select public.t_eq('F15 a tabela só guarda degrau, empresa e data (nenhum e-mail, IP ou nome)', (select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'funnel_events'), 'event,id,occurred_at,org_id');
select public.t_eq('F16 o painel não devolve identificador de empresa nem de pessoa', (select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(x) k from jsonb_array_elements(:'fun'::jsonb) x) q), 'configurou,gerou_analise,iniciou,origem,pediu_plano,perfil,terminou');

-- excluir a empresa apaga os eventos dela
delete from public.organizations where id = :'oa';
select public.t_eq('F17 excluir a empresa apaga os eventos dela', (select count(*)::text from public.funnel_events where org_id = :'oa'), '0');
select public.t_eq('F18 a base de comparação trouxe as empresas antigas como "iniciou"', (select (count(*) > 10)::text from public.funnel_events where event = 'iniciou'), 'true');
