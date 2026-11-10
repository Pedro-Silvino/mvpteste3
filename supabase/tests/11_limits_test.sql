-- Testes da migração 20261110000100_limits_and_client_analysis (E2): configuração, teste grátis por CNPJ raiz,
-- limites por plano, carteira, análise de cliente, link com token, ficha interna e RLS entre carteiras.
-- Roda depois do 10, no mesmo banco. O final deixa 3 cenários prontos para os testes de concorrência do run_local.sh.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned

create or replace function public.t_as(u uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u::text, false),
         set_config('request.jwt.claims', json_build_object('sub', u, 'is_anonymous', false)::text, false) $$;

\set p1 '00000000-0000-0000-0000-000000000071'
\set p2 '00000000-0000-0000-0000-000000000072'
\set cu '00000000-0000-0000-0000-000000000073'
\set st '00000000-0000-0000-0000-000000000074'
\set an '00000000-0000-0000-0000-000000000075'
insert into auth.users(id,email) values (:'p1','p1@parceiro.com.br'),(:'p2','p2@parceiro.com.br'),(:'cu','cliente@empresa.com.br'),(:'st','staff2@datadops.com.br'),(:'an','anon2@local');
update public.profiles set is_staff = true where id = :'st';

-- ===== configuração padrão (semeada de config/negocio.json)
select public.t_eq('L01 trial: 3 gerações, 3 clientes', (select public.cfg('trial.generations')::text || ',' || public.cfg('trial.clients')::text), '3,3');
select public.t_eq('L02 limites: Simples 10/10 e Médio 50/50', (select string_agg(plan || ':' || analyses_per_month || '/' || clients, ',' order by plan) from public.plan_limits where plan in ('core','pro')), 'core:10/10,pro:50/50');
select public.t_eq('L03 preços avulsa R$ 59 e monitorado extra R$ 39', (select public.cfg('price.single_analysis_cents')::text || ',' || public.cfg('price.monitored_extra_cents')::text), '5900,3900');

-- ===== CNPJ e configuração
select public.is_valid_cnpj('11.222.333/0001-81')::text as v1, public.is_valid_cnpj('11222333000182')::text as v2, public.is_valid_cnpj('11111111111111')::text as v3, public.is_valid_cnpj('123')::text as v4 \gset
select public.t_eq('L04 CNPJ: valida os dígitos', :'v1' || ',' || :'v2' || ',' || :'v3' || ',' || :'v4', 'true,false,false,false');

select public.t_as(:'p1');
set role authenticated;
select public.register_partner('Parceiro Um','msp','') as code1 \gset
select public.create_organization('p1.com.br','','p1.com.br',null,null,'','1.0') as own1 \gset
select public.create_organization('cli1.com.br','','cli1.com.br',null,null,:'code1','1.0') as c1 \gset
select public.create_organization('cli2.com.br','','cli2.com.br',null,null,:'code1','1.0') as c2 \gset
select public.create_organization('cli3.com.br','','cli3.com.br',null,null,:'code1','1.0') as c3 \gset
select public.create_organization('cli4.com.br','','cli4.com.br',null,null,:'code1','1.0') as c4 \gset
select public.t_fails('L05 CNPJ inválido é recusado', format($q$select public.configure_organization(%L,'11222333000182','','11-50','servicos')$q$, :'own1'));
select public.t_fails('L06 porte inválido é recusado', format($q$select public.configure_organization(%L,'11222333000181','','1000','servicos')$q$, :'own1'));
select public.t_fails('L07 sem configuração a carteira fica bloqueada', format($q$select public.register_client(%L,%L)$q$, :'own1', :'c1'));
select public.t_fails('L08 sem configuração a análise fica bloqueada', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own1', :'c1'));
select public.t_passes('L09 configura com CNPJ válido, razão social opcional', format($q$select public.configure_organization(%L,'11.222.333/0001-81','','11-50','servicos')$q$, :'own1'));
reset role;
select public.t_eq('L10 raiz do CNPJ guardada e configuração marcada', (select cnpj || ',' || cnpj_root || ',' || (configured_at is not null)::text from public.organizations where id = :'own1'), '11222333000181,11222333,true');
select public.t_eq('L11 configuração vai para a auditoria só com a raiz', (select meta->>'cnpj_root' from public.audit_log where org_id = :'own1' and action = 'org.configure'), '11222333');
select public.t_as(:'cu');
set role authenticated;
select public.t_fails('L12 quem não é dono não configura', format($q$select public.configure_organization(%L,'11222333000181','','11-50','servicos')$q$, :'own1'));
reset role;

-- ===== carteira do grátis: 3 clientes
select public.t_as(:'p1');
set role authenticated;
select public.t_passes('L13 registra o cliente 1', format($q$select public.register_client(%L,%L)$q$, :'own1', :'c1'));
select public.t_passes('L14 registrar de novo o mesmo cliente é idempotente', format($q$select public.register_client(%L,%L)$q$, :'own1', :'c1'));
select public.register_client(:'own1', :'c2');
select public.register_client(:'own1', :'c3');
select public.t_fails('L15 o 4º cliente do grátis é barrado no banco', format($q$select public.register_client(%L,%L)$q$, :'own1', :'c4'));
select public.t_fails('L16 ninguém grava na carteira direto', format($q$insert into public.portfolio_clients(client_org, owner_org, created_by) values (%L,%L,%L)$q$, :'c4', :'own1', :'p1'));
select public.t_eq('L17 a cota mostra 3 de 3 clientes', public.analysis_quota(:'own1')->>'clients_used', '3');

-- ===== teste grátis: 3 gerações vitalícias por CNPJ raiz
select public.t_fails('L18 análise sem autorização do cliente é recusada', format($q$select public.generate_client_analysis(%L,%L,'parceiro',false,'v1')$q$, :'own1', :'c1'));
select public.t_fails('L19 cliente fora da carteira é recusado', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own1', :'c4'));
select public.t_eq('L20 1ª geração libera e sobram 2', public.generate_client_analysis(:'own1', :'c1', 'parceiro', true, 'v1')->>'remaining', '2');
select public.t_eq('L21 refazer o mesmo cliente conta como geração (sobra 1)', public.generate_client_analysis(:'own1', :'c1', 'link', true, 'v1')->>'remaining', '1');
select public.t_eq('L22 3ª geração libera e não sobra nenhuma', public.generate_client_analysis(:'own1', :'c2', 'parceiro', true, 'v1')->>'remaining', '0');
select public.t_fails('L23 a 4ª geração do grátis é barrada com a explicação', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own1', :'c3'));
select public.t_eq('L24 a cota do teste mostra 3 de 3', public.analysis_quota(:'own1')->>'used', '3');
reset role;
select public.t_eq('L25 cada geração está na auditoria', (select count(*)::text from public.audit_log where org_id = :'own1' and action = 'analysis.generate'), '3');
select public.t_eq('L26 a autorização do cliente fica registrada com a versão do texto', (select count(*)::text from public.audit_log where org_id = :'own1' and action = 'analysis.client_authorization' and meta->>'text_version' = 'v1'), '3');
select public.t_eq('L27 contador guarda só a raiz e o número', (select cnpj_root || ':' || generations_used from public.trial_usage), '11222333:3');

-- o contador sobrevive à exclusão da empresa e vale para outra empresa com a mesma raiz (filial)
delete from public.organizations where id = :'own1';
select public.t_eq('L28 contador sobrevive à exclusão da empresa', (select generations_used::text from public.trial_usage where cnpj_root = '11222333'), '3');
select public.t_as(:'p1');
set role authenticated;
select public.create_organization('p1-filial.com.br','','p1-filial.com.br',null,null,:'code1','1.0') as own1b \gset
select public.configure_organization(:'own1b','11222333000262','','11-50','servicos');
select public.create_organization('cli5.com.br','','cli5.com.br',null,null,:'code1','1.0') as c5 \gset
select public.register_client(:'own1b', :'c5');
select public.t_fails('L29 empresa nova com a mesma raiz NÃO recomeça o teste', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own1b', :'c5'));

-- ===== análise avulsa (só registro)
select public.register_single_analysis(:'own1b', :'c5') as sp1 \gset
reset role;
select public.t_eq('L30 avulsa registra R$ 59 sem cobrança', (select price_cents::text || ':' || status from public.single_purchases where id = :'sp1'), '5900:registrada');
select public.t_as(:'p1');
set role authenticated;
select public.t_eq('L31 a avulsa libera a geração quando o teste acabou', public.generate_client_analysis(:'own1b', :'c5', 'parceiro', true, 'v1')->>'source', 'avulsa');
select public.t_fails('L32 a avulsa vale uma vez só', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own1b', :'c5'));
reset role;
select public.t_eq('L33 a compra avulsa fica consumida', (select status from public.single_purchases where id = :'sp1'), 'consumida');

-- ===== reset pelo staff
select public.t_as(:'p1');
set role authenticated;
select public.t_fails('L34 parceiro não zera o próprio contador', $$select public.staff_reset_trial('11222333','pedido do cliente')$$);
reset role;
select public.t_as(:'st');
set role authenticated;
select public.t_fails('L35 reset exige motivo', $$select public.staff_reset_trial('11222333','ok')$$);
select public.t_fails('L36 raiz inexistente é recusada', $$select public.staff_reset_trial('99999999','motivo valido aqui')$$);
select public.t_passes('L37 staff zera o contador com motivo', $$select public.staff_reset_trial('11222333','cliente real perdeu o acesso ao e-mail')$$);
select public.t_eq('L38 equipe lê o contador', (select generations_used || ',' || reset_count from public.trial_usage where cnpj_root = '11222333'), '0,1');
reset role;
select public.t_eq('L39 o reset fica na auditoria com o motivo', (select meta->>'reason' from public.audit_log where action = 'trial.reset' and target = '11222333'), 'cliente real perdeu o acesso ao e-mail');
select public.t_as(:'p1');
set role authenticated;
select public.t_eq('L40 parceiro não lê o contador de ninguém', (select count(*)::text from public.trial_usage), '0');
select public.t_eq('L41 depois do reset a geração volta a liberar', public.generate_client_analysis(:'own1b', :'c5', 'parceiro', true, 'v1')->>'source', 'teste');
reset role;

-- ===== plano pago: limites vêm da tabela (aqui reduzidos para o teste e restaurados no fim)
update public.plan_limits set analyses_per_month = 2, clients = 3 where plan = 'core';
select public.t_as(:'p2');
set role authenticated;
select public.register_partner('Parceiro Dois','corretor','') as code2 \gset
select public.create_organization('p2.com.br','','p2.com.br',null,null,'','1.0') as own2 \gset
select public.configure_organization(:'own2','44555666000181','Parceiro Dois Ltda','11-50','financeiro');
select public.create_organization('dup.com.br','','dup.com.br',null,null,:'code2','1.0') as d2 \gset
select public.create_organization('pa.com.br','','pa.com.br',null,null,:'code2','1.0') as pa \gset
select public.create_organization('pb.com.br','','pb.com.br',null,null,:'code2','1.0') as pb \gset
select public.create_organization('pc.com.br','','pc.com.br',null,null,:'code2','1.0') as pc \gset
reset role;
update public.organizations set plan = 'core' where id = :'own2';
select public.t_as(:'p2');
set role authenticated;
select public.register_client(:'own2', :'d2');
select public.register_client(:'own2', :'pa');
select public.register_client(:'own2', :'pb');
select public.t_fails('L42 Simples: o cliente acima do limite é barrado', format($q$select public.register_client(%L,%L)$q$, :'own2', :'pc'));
select public.t_eq('L43 1ª análise do mês', public.generate_client_analysis(:'own2', :'pa', 'parceiro', true, 'v1')->>'counted', 'true');
select public.t_eq('L44 refazer o mesmo cliente no mês não consome outra', public.generate_client_analysis(:'own2', :'pa', 'parceiro', true, 'v1')->>'counted', 'false');
select public.t_eq('L45 depois de refazer ainda sobra 1', public.analysis_quota(:'own2')->>'remaining', '1');
select public.t_eq('L46 2ª análise (outro cliente)', public.generate_client_analysis(:'own2', :'pb', 'parceiro', true, 'v1')->>'remaining', '0');
select public.t_fails('L47 acima do limite do mês é barrado no banco', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own2', :'d2'));
select public.t_passes('L48 refazer cliente já contado ainda passa com a cota cheia', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own2', :'pb'));
reset role;
update public.plan_limits set analyses_per_month = 10, clients = 10 where plan = 'core';
select public.t_eq('L49 limites restaurados aos valores de config', (select analyses_per_month || '/' || clients from public.plan_limits where plan = 'core'), '10/10');
update public.organizations set plan = 'scale' where id = :'own2';
select public.t_as(:'p2');
set role authenticated;
select public.t_fails('L50 PRO é sob consulta: análise recusada', format($q$select public.generate_client_analysis(%L,%L,'parceiro',true,'v1')$q$, :'own2', :'pb'));
select public.t_eq('L51 a cota do PRO diz "consulta"', public.analysis_quota(:'own2')->>'kind', 'consult');
reset role;
update public.organizations set plan = 'core' where id = :'own2';

-- ===== mesmo domínio em duas carteiras, sem vazamento
select public.t_as(:'p1');
set role authenticated;
select public.create_organization('dup.com.br','','dup.com.br',null,null,:'code1','1.0') as d1 \gset
select public.register_client(:'own1b', :'d1');
select public.t_fails('L52 uma carteira não registra o cliente da outra', format($q$select public.register_client(%L,%L)$q$, :'own1b', :'d2'));
select public.t_eq('L53 parceiro 1 só vê a sua carteira', (select count(*)::text from public.portfolio_clients), '2');
select public.t_eq('L54 parceiro 1 não vê análise do parceiro 2', (select count(*)::text from public.client_analyses where owner_org = :'own2'), '0');
reset role;

-- ===== ficha interna: o cliente e o outro parceiro nunca leem
select public.t_as(:'p2');
set role authenticated;
select id as an1 from public.client_analyses where owner_org = :'own2' and client_org = :'pa' limit 1 \gset
select public.t_passes('L55 dono salva a ficha interna', format($q$select public.save_internal_sheet(%L,'Cliente sem backup testado','[{"controle":"C07","servico":"teste de restauracao"}]'::jsonb,45000)$q$, :'an1'));
select public.t_eq('L56 dono lê a própria ficha', (select est_monthly_cents::text from public.partner_internal_sheets where analysis_id = :'an1'), '45000');
select public.t_fails('L57 oportunidades precisam ser uma lista', format($q$select public.save_internal_sheet(%L,'x','{"a":1}'::jsonb,1)$q$, :'an1'));
reset role;
insert into public.memberships(org_id, user_id, role) values (:'pa', :'cu', 'owner');
select public.t_as(:'cu');
set role authenticated;
select public.t_eq('L58 o cliente (dono da própria empresa) NÃO lê a ficha interna', (select count(*)::text from public.partner_internal_sheets), '0');
select public.t_eq('L59 o cliente não lê as análises do parceiro', (select count(*)::text from public.client_analyses), '0');
select public.t_fails('L60 o cliente não salva ficha', format($q$select public.save_internal_sheet(%L,'invasao','[]'::jsonb,1)$q$, :'an1'));
reset role;
select public.t_as(:'p1');
set role authenticated;
select public.t_eq('L61 outro parceiro não lê a ficha', (select count(*)::text from public.partner_internal_sheets where analysis_id = :'an1'), '0');
reset role;

-- ===== PDF só quando o parceiro pedir
select public.t_eq('L62 nenhuma análise nasce com PDF pedido', (select count(*)::text from public.client_analyses where pdf_requested_at is not null), '0');
select public.t_as(:'p2');
set role authenticated;
select public.request_client_report(:'an1');
reset role;
select public.t_eq('L63 pedido de PDF fica registrado', (select (pdf_requested_at is not null)::text from public.client_analyses where id = :'an1'), 'true');
select public.t_eq('L64 pedido de PDF vai para a auditoria', (select count(*)::text from public.audit_log where action = 'analysis.pdf_request' and target = :'an1'::text), '1');

-- ===== link com token (modo link)
select public.t_as(:'p2');
set role authenticated;
select id as an_link from public.client_analyses where owner_org = :'own2' and client_org = :'pb' order by created_at limit 1 \gset
reset role;
update public.client_analyses set mode = 'link' where id = :'an_link';
select public.t_as(:'p2');
set role authenticated;
select public.create_analysis_link(:'an_link', 7) as tok \gset
select public.t_fails('L65 link só para análise em modo link', format($q$select public.create_analysis_link(%L, 7)$q$, :'an1'));
select public.t_fails('L66 validade fora de 1 a 30 dias é recusada', format($q$select public.create_analysis_link(%L, 90)$q$, :'an_link'));
reset role;
select public.t_eq('L67 só o hash do token fica guardado', (select count(*)::text from public.analysis_links where token_hash = :'tok'), '0');
select public.t_eq('L68 hash de 64 caracteres', (select length(token_hash)::text from public.analysis_links where analysis_id = :'an_link' limit 1), '64');
select public.t_eq('L69 link novo está ok', public.analysis_link_state(:'tok'), 'ok');
select public.t_eq('L70 token inventado é inválido', public.analysis_link_state('snt_al_inventado'), 'invalid');
select public.t_eq('L71 token nulo é inválido', public.analysis_link_state(null), 'invalid');
select public.t_as(:'cu');
set role authenticated;
select public.t_fails('L72 usuário comum não consome o link', format($q$select public.use_analysis_link(%L)$q$, :'tok'));
reset role;
set role anon;
select public.t_fails('L73 anônimo não consome o link', format($q$select public.use_analysis_link(%L)$q$, :'tok'));
select public.t_eq('L74 anônimo pode consultar o estado, sem ver dado', public.analysis_link_state(:'tok'), 'ok');
reset role;
-- vencido
update public.analysis_links set expires_at = now() - interval '1 minute' where analysis_id = :'an_link';
select public.t_eq('L75 link vencido não abre', public.analysis_link_state(:'tok'), 'expired');
set role service_role;
select public.t_fails('L76 consumir link vencido falha', format($q$select public.use_analysis_link(%L)$q$, :'tok'));
reset role;
update public.analysis_links set expires_at = now() + interval '7 days' where analysis_id = :'an_link';
-- revogado
select id as link_id from public.analysis_links where analysis_id = :'an_link' limit 1 \gset
select public.t_as(:'p1');
set role authenticated;
select public.t_fails('L77 outro parceiro não revoga o link', format($q$select public.revoke_analysis_link(%L)$q$, :'link_id'));
reset role;
select public.t_as(:'p2');
set role authenticated;
select public.revoke_analysis_link(:'link_id');
reset role;
select public.t_eq('L78 link revogado não abre', public.analysis_link_state(:'tok'), 'revoked');
set role service_role;
select public.t_fails('L79 consumir link revogado falha', format($q$select public.use_analysis_link(%L)$q$, :'tok'));
reset role;
-- uso único
select public.t_as(:'p2');
set role authenticated;
select public.create_analysis_link(:'an_link', 7) as tok2 \gset
reset role;
set role service_role;
select public.t_eq('L80 o servidor abre o link válido', (public.use_analysis_link(:'tok2'))->>'analysis_id', :'an_link');
select public.t_fails('L81 o mesmo link não abre duas vezes', format($q$select public.use_analysis_link(%L)$q$, :'tok2'));
reset role;
select public.t_eq('L82 estado "usado" depois do uso', public.analysis_link_state(:'tok2'), 'used');
select public.t_eq('L83 criação, revogação e uso do link vão para a auditoria', (select count(*)::text from public.audit_log where action in ('analysis.link_create','analysis.link_revoke','analysis.link_use')), '4');

-- ===== trancas diretas
select public.t_as(:'p2');
set role authenticated;
select public.t_fails('L84 ninguém grava análise direto', format($q$insert into public.client_analyses(owner_org,client_org,period,mode,source,counted,auth_text_version,created_by) values (%L,%L,current_date,'parceiro','plano',false,'v1',%L)$q$, :'own2', :'pa', :'p2'));
select public.t_fails('L85 ninguém muda limite', $$update public.plan_limits set analyses_per_month = 9999$$);
select public.t_fails('L86 ninguém muda a configuração de negócio', $$update public.business_config set value = 9999$$);
select public.t_fails('L87 ninguém lê o contador do teste (só a equipe)', $$insert into public.trial_usage(cnpj_root) values ('12345678')$$);
reset role;

-- ===== cenários para a concorrência (o run_local.sh dispara as sessões em paralelo)
-- A: teste grátis com 1 geração restante (2 de 3 usadas) e 8 clientes
-- B: Simples com limite do mês em 3, 2 já usadas, 6 clientes diferentes
-- C: carteira grátis com 2 de 3 clientes, 6 clientes para registrar
\set ca '00000000-0000-0000-0000-0000000000a0'
\set cb '00000000-0000-0000-0000-0000000000b0'
\set cc '00000000-0000-0000-0000-0000000000c0'
insert into auth.users(id,email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid, 'conc' || x || '@x.com.br' from unnest(array['a1','b1','c1']) x;
insert into public.organizations(id,name,plan,created_by,cnpj_root,configured_at) values
 ('00000000-0000-0000-0000-00000000ca01','Conc A','express','00000000-0000-0000-0000-0000000000a1','31000001',now()),
 ('00000000-0000-0000-0000-00000000cb02','Conc B','core','00000000-0000-0000-0000-0000000000b1','32000002',now()),
 ('00000000-0000-0000-0000-00000000cc03','Conc C','express','00000000-0000-0000-0000-0000000000c1','33000003',now());
insert into public.memberships(org_id,user_id,role) values
 ('00000000-0000-0000-0000-00000000ca01','00000000-0000-0000-0000-0000000000a1','owner'),
 ('00000000-0000-0000-0000-00000000cb02','00000000-0000-0000-0000-0000000000b1','owner'),
 ('00000000-0000-0000-0000-00000000cc03','00000000-0000-0000-0000-0000000000c1','owner');
-- clientes: A001..A008 (A), B001..B006 (B), C001..C008 (C)
insert into public.organizations(id,name,plan,created_by)
 select ('00000000-0000-0000-0001-' || lpad(to_hex(n), 12, '0'))::uuid, 'cli-' || n, 'express', '00000000-0000-0000-0000-0000000000a1' from generate_series(1,22) n;
insert into public.memberships(org_id,user_id,role)
 select ('00000000-0000-0000-0001-' || lpad(to_hex(n), 12, '0'))::uuid,
        case when n <= 8 then '00000000-0000-0000-0000-0000000000a1'::uuid when n <= 14 then '00000000-0000-0000-0000-0000000000b1'::uuid else '00000000-0000-0000-0000-0000000000c1'::uuid end, 'owner'
   from generate_series(1,22) n;
insert into public.portfolio_clients(client_org, owner_org, created_by)
 select ('00000000-0000-0000-0001-' || lpad(to_hex(n), 12, '0'))::uuid,
        case when n <= 8 then '00000000-0000-0000-0000-00000000ca01'::uuid when n <= 14 then '00000000-0000-0000-0000-00000000cb02'::uuid else '00000000-0000-0000-0000-00000000cc03'::uuid end,
        '00000000-0000-0000-0000-0000000000a1'
   from generate_series(1,16) n;   -- C tem 2 registrados (15 e 16); 17..22 ficam para registrar
insert into public.trial_usage(cnpj_root, generations_used) values ('31000001', 2);
insert into public.client_analyses(owner_org, client_org, period, mode, source, counted, auth_text_version, created_by)
 select '00000000-0000-0000-0000-00000000cb02', ('00000000-0000-0000-0001-' || lpad(to_hex(n), 12, '0'))::uuid,
        (date_trunc('month', now() at time zone 'America/Sao_Paulo'))::date, 'parceiro', 'plano', true, 'v1', '00000000-0000-0000-0000-0000000000b1'
   from generate_series(1,2) n;
update public.plan_limits set analyses_per_month = 3 where plan = 'core';
select public.t_eq('L88a usuários dos cenários criados', (select count(*)::text from auth.users where id::text like '00000000-0000-0000-0000-0000000000_1' and email like 'conc%'), '3');
select public.t_eq('L88b empresas dos cenários criadas', (select count(*)::text from public.organizations where name like 'Conc %' or name like 'cli-%'), '25');
select public.t_eq('L88c membros dos cenários criados', (select count(*)::text from public.memberships where org_id::text like '00000000-0000-0000-0001-%' or org_id::text in ('00000000-0000-0000-0000-00000000ca01','00000000-0000-0000-0000-00000000cb02','00000000-0000-0000-0000-00000000cc03')), '25');
select public.t_eq('L88 cenários de concorrência prontos', (select count(*)::text from public.portfolio_clients where owner_org in ('00000000-0000-0000-0000-00000000ca01','00000000-0000-0000-0000-00000000cb02','00000000-0000-0000-0000-00000000cc03')), '16');
