-- Testes da migração 20261118000000_manual_snapshot: coletor sem instalação (resumo colado no navegador).
-- Roda depois do 14, no mesmo banco. O final deixa um cenário pronto para o teste de concorrência do run_local.sh.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

\set so '00000000-0000-0000-0000-0000000f0001'
\set sv '00000000-0000-0000-0000-0000000f0002'
\set st '00000000-0000-0000-0000-0000000f0003'
\set sx '00000000-0000-0000-0000-0000000f0004'
\set sg '00000000-0000-0000-0000-0000000f0005'
\set org '00000000-0000-0000-0000-0000000f00a1'
\set org2 '00000000-0000-0000-0000-0000000f00a2'
\set orgf '00000000-0000-0000-0000-0000000f00a3'
\set orgc '00000000-0000-0000-0000-0000000f00c1'
insert into auth.users(id,email) values (:'so','snap-dono@empresa.com.br'),(:'sv','snap-leitor@empresa.com.br'),(:'st','snap-ti@empresa.com.br'),(:'sx','snap-fora@outra.com.br'),(:'sg','snap-gratis@empresa.com.br');
insert into public.organizations(id,name,plan,created_by) values (:'org','Snap Pro','pro',:'so'),(:'org2','Snap Outra','pro',:'sx'),(:'orgf','Snap Gratis','express',:'sg'),(:'orgc','Snap Conc','pro',:'so');
insert into public.memberships(org_id,user_id,role) values (:'org',:'so','owner'),(:'org',:'sv','viewer'),(:'org',:'st','ti'),(:'org2',:'sx','owner'),(:'orgf',:'sg','owner'),(:'orgc',:'so','owner');
-- diagnóstico Express concluído, com respostas, nas empresas pro
insert into public.assessments(id,org_id,kind,status,created_by) values
  ('00000000-0000-0000-0000-0000000f00b1',:'org','express','concluido',:'so'),
  ('00000000-0000-0000-0000-0000000f00b2',:'orgc','express','concluido',:'so');
insert into public.answers(assessment_id,question_id,value,answered_by) values
  ('00000000-0000-0000-0000-0000000f00b1','C01','sim',:'so'),('00000000-0000-0000-0000-0000000f00b1','C03','nao',:'so'),
  ('00000000-0000-0000-0000-0000000f00b2','C01','sim',:'so');

\set ref 'e07a8fabfcf3f1639864377557ed36209f6eb0a7b0db5f6721beca684ec43c26'
\set good '{"machine":{"av_active":true,"av_age_days":0,"bitlocker":null,"is_laptop":true,"last_update_days":3,"os_supported":true,"user_is_local_admin":false}}'

-- ===== quem pode
select public.t_as(:'sv');
set role authenticated;
select public.t_fails('S01 leitor (viewer) não envia', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', :'good'));
reset role;
select public.t_as(:'sx');
set role authenticated;
select public.t_fails('S02 outra empresa não envia para esta', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', :'good'));
reset role;
select public.t_as(:'sg');
set role authenticated;
select public.t_fails('S03 plano grátis não usa o coletor', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'orgf', :'ref', :'good'));
reset role;
set role anon;
select public.t_fails('S04 anônimo não envia', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', :'good'));
reset role;

-- ===== envio válido
select public.t_as(:'so');
set role authenticated;
select public.t_passes('S05 dono envia o resumo', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now() - interval '1 minute',%L)$q$, :'org', :'ref', :'good'));
reset role;
select public.t_eq('S06 gravou como módulo windows, com o hash da máquina e sem nome', (select module || ':' || device_ref || ':' || collector_version from public.scan_results where org_id = :'org'), 'windows:' || :'ref' || ':1.0.0-clip');
select public.t_eq('S07 o SHA-256 é o do texto enviado', (select sha256 from public.scan_results where org_id = :'org'), encode(extensions.digest(:'good', 'sha256'), 'hex'));
select public.t_eq('S08 o resumo guardado é o que foi enviado', (select (summary = (:'good')::jsonb)::text from public.scan_results where org_id = :'org'), 'true');
select public.t_eq('S09 criou a avaliação "completo" com as respostas do Express e 1 job', (select count(*)::text from public.assessments a where a.org_id = :'org' and a.kind = 'completo' and a.status = 'processando') || ',' || (select count(*)::text from public.answers an join public.assessments a on a.id = an.assessment_id where a.org_id = :'org' and a.kind = 'completo') || ',' || (select count(*)::text from public.jobs where org_id = :'org' and kind = 'processar' and status = 'pendente'), '1,2,1');
select public.t_eq('S10 a auditoria registra o envio sem o nome da máquina', (select count(*)::text from public.audit_log where org_id = :'org' and action = 'snapshot.manual' and target = left(:'ref', 8)), '1');

-- segundo envio: não duplica avaliação nem job pendente
select public.t_as(:'st');
set role authenticated;
select public.t_passes('S11 a TI também pode enviar', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', :'good'));
reset role;
select public.t_eq('S12 segundo envio não duplica avaliação nem job pendente', (select count(*)::text from public.assessments where org_id = :'org' and kind = 'completo') || ',' || (select count(*)::text from public.jobs where org_id = :'org' and kind = 'processar' and status = 'pendente'), '1,1');

-- ===== entradas inválidas (todas recusadas, nada gravado)
select public.t_as(:'so');
set role authenticated;
select public.t_fails('S13 campo extra na máquina (nome da máquina)', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', '{"machine":{"av_active":true,"av_age_days":0,"bitlocker":null,"is_laptop":true,"last_update_days":3,"os_supported":true,"user_is_local_admin":false,"hostname":"PC-DA-MARIA"}}'));
select public.t_fails('S14 campo extra no resumo', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', '{"machine":{"av_active":true,"av_age_days":0,"bitlocker":null,"is_laptop":true,"last_update_days":3,"os_supported":true,"user_is_local_admin":false},"users":["a@b.com"]}'));
select public.t_fails('S15 campo faltando', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', '{"machine":{"av_active":true}}'));
select public.t_fails('S16 booleano com texto', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', replace(:'good', '"av_active":true', '"av_active":"sim"')));
select public.t_fails('S17 dias negativos', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', replace(:'good', '"last_update_days":3', '"last_update_days":-1')));
select public.t_fails('S18 dias acima de 36500', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', replace(:'good', '"last_update_days":3', '"last_update_days":40000')));
select public.t_fails('S19 dias com fração', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', replace(:'good', '"last_update_days":3', '"last_update_days":1.5')));
select public.t_fails('S20 JSON que não é objeto', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', '[1,2]'));
select public.t_fails('S21 texto que não é JSON', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', 'isto não é json'));
select public.t_fails('S22 nome da máquina no lugar do hash', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip','PC-DA-MARIA',now(),%L)$q$, :'org', :'good'));
select public.t_fails('S23 versão com script', format($q$select public.submit_manual_snapshot(%L,'<script>x</script>',%L,now(),%L)$q$, :'org', :'ref', :'good'));
select public.t_fails('S23b versão sem o sufixo -clip (não dá para escapar do limite diário nem se passar pelo agente)', format($q$select public.submit_manual_snapshot(%L,'1.0.0',%L,now(),%L)$q$, :'org', :'ref', :'good'));
select public.t_fails('S24 evidência de mais de 24 horas', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now() - interval '25 hours',%L)$q$, :'org', :'ref', :'good'));
select public.t_fails('S25 evidência do futuro', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now() + interval '1 hour',%L)$q$, :'org', :'ref', :'good'));
select public.t_fails('S26 texto grande demais', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', repeat('x', 2500)));
select public.t_fails('S27 ninguém grava scan_results direto', format($q$insert into public.scan_results(org_id,module,collector_version,summary,sha256,collected_at) values (%L,'windows','x','{}'::jsonb,repeat('a',64),now())$q$, :'org'));
reset role;
select public.t_eq('S28 nenhuma entrada inválida gravou nada (continuam os 2 envios válidos)', (select count(*)::text from public.scan_results where org_id = :'org'), '2');

-- campos nulos são aceitos (o coletor manda "não informado")
select public.t_as(:'so');
set role authenticated;
select public.t_passes('S29 tudo nulo é válido (não informado)', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', '{"machine":{"av_active":null,"av_age_days":null,"bitlocker":null,"is_laptop":null,"last_update_days":null,"os_supported":null,"user_is_local_admin":null}}'));
reset role;

-- ===== limite de 30 por dia por empresa
insert into public.scan_results(org_id,module,collector_version,device_ref,summary,sha256,collected_at)
  select :'org', 'windows', '1.0.0-clip', :'ref', :'good'::jsonb, repeat('a', 64), now() from generate_series(1, 27);
select public.t_as(:'so');
set role authenticated;
select public.t_fails('S30 o envio 31 do dia é barrado', format($q$select public.submit_manual_snapshot(%L,'1.0.0-clip',%L,now(),%L)$q$, :'org', :'ref', :'good'));
reset role;

-- ===== isolamento: a empresa 2 continua sem nada
select public.t_eq('S31 a outra empresa não recebeu nada', (select count(*)::text from public.scan_results where org_id = :'org2'), '0');

-- cenário para a concorrência: empresa "Conc" (pro, Express concluído), 6 sessões enviando juntas
select public.t_eq('S32 cenário de concorrência pronto', (select count(*)::text from public.assessments where org_id = :'orgc'), '1');
