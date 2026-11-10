# HISTÓRICO — diário do projeto

Memória entre conversas. **Entrada nova sempre no topo.** Curto e objetivo.

## Modelo de entrada

```
## AAAA-MM-DD HH:MM — T0X <nome da tarefa>
- Feito: <o que ficou pronto, em 1–3 tópicos>
- Arquivos: <principais arquivos criados/alterados>
- Decisões: <se houver; detalhe em DECISOES.md>
- Testes: <o que foi testado e resultado>
- Próximo passo: <tarefa seguinte ou o que falta nesta>
- Bloqueios: <nenhum | o que depende do Pedro>
```

---

## 2026-11-10 (E3) — Cliente monitorado: relatório mensal e alerta só quando muda
- Feito: migração `20261110000200` (com "como desfazer"): `monitored_clients` (autorização declarada com quem, quando e versão do texto; `is_extra` acima do incluído, só registrado), `monitor_snapshots`, `monitor_alerts` (dedupe), `monitor_reports` (um por cliente e mês); novo tipo de job `monitor`; funções `enable_monitoring`, `disable_monitoring`, `stop_monitoring_by_link` (assinatura HMAC com segredo que fica no banco; apaga o e-mail do cliente; idempotente), `schedule_monitoring` (agendador no banco, com `pg_cron` quando existir e o loop do worker como reserva), `monitor_target`, `monitor_record_run` (atômica). Worker: `app/monitoring.py` (foto só com consultas públicas, hash do SPF e do DMARC para detectar "alterado", `detect_changes`, e-mails) e `_monitor` no runner. Web: página `/parar/[cliente]/[assinatura]` (GET só mostra o botão), cartão "Monitoramento mensal" na página do cliente com o aviso de extra.
- Regras provadas: teste grátis não monitora; sem autorização não liga; cliente que pediu para parar não é reativado pelo parceiro; limite incluído por plano e extra registrado; parceiro escolhe envio direto ou primeiro a ele; **sem mudança não há alerta** (só o relatório do mês); 1ª rodada é linha de base e não alerta; "sem dado" nunca é piora; problema já avisado não repete e problema resolvido que volta é novo; sem link de parar não sai e-mail ao cliente; nenhuma varredura de portas.
- **Verificado:** banco local **51 testes novos (M00 a M50)** + todos os anteriores, 0 falhas; **3 concorrências novas exatas**: 6 ligações com 1 vaga no incluído ficaram em **5 dentro do incluído** (10 ativos); 6 chamadas do agendador geraram **5 jobs para 5 clientes**; 6 rodadas simultâneas avisaram o problema para **1** sessão e criaram **1** relatório. Worker **303 testes** (258 + 31 de monitoramento + 14 do job). Web **343** (333 + 10), `typecheck`, `lint` e `build` (rota `/parar/[client]/[sig]`) sem erro.
- **NÃO verificado:** migração **não aplicada no remoto**; **nenhum e-mail real enviado** (Resend/`MAIL_FROM`/`APP_ORIGIN` não configurados; o worker foi provado com e-mail e consultas falsos); consulta DNS e TLS reais do monitoramento não rodaram nesta etapa; `pg_cron` (o ramo `cron.schedule` não roda no Postgres local); telas novas não vistas no navegador; o "parar" não foi clicado num e-mail de verdade.
- **Limites conhecidos:** o relatório mensal do monitorado é um **e-mail com a tabela das 6 checagens e o que mudou**, **não um PDF** (o PDF mensal existente é da empresa paga); no envio "primeiro ao parceiro" o parceiro encaminha ou muda para envio direto (não há botão "liberar este relatório"); o DKIM só vira "removido" quando antes estava em ordem e agora não achamos nenhum seletor comum (uma falha de DNS pode gerar um aviso falso, raro); se o worker cair depois de gravar no banco e antes de mandar o e-mail, aquele alerta não é reenviado.
- Próximo passo: E4.

## 2026-11-10 (E2) — Configuração, teste grátis por CNPJ raiz, limites no banco e análise de cliente
- Feito: migração `20261110000100` (com "como desfazer"): `business_config` e `plan_limits` semeadas de `config/negocio.json`; `configure_organization` (CNPJ com dígitos, razão social opcional, porte, setor); `trial_usage` (só raiz do CNPJ e contador, sem FK, sobrevive à exclusão da empresa); `portfolio_clients`, `client_analyses`, `single_purchases`, `analysis_links`, `partner_internal_sheets`; funções `register_client`, `generate_client_analysis`, `register_single_analysis`, `create/revoke_analysis_link`, `analysis_link_state`, `use_analysis_link` (só service role), `save_internal_sheet`, `request_client_report`, `staff_reset_trial`, `analysis_quota`. Web: `/painel/configuracao`, cartão de cota no painel do parceiro, `startClientDiagnostic` agora checa limites antes de criar o cliente e depois registra e gera a análise com a autorização do cliente. Decisões em D60.
- **Verificado:** banco local **91 testes novos (L01 a L88c)** + os 8 grupos anteriores, 0 falhas; **3 testes de concorrência novos, todos exatos**: teste grátis com 1 geração sobrando e 8 sessões liberou **1** (contador 3); limite mensal com 1 vaga e 6 clientes diferentes liberou **1** (3 contadas); carteira grátis com 1 vaga e 6 registros ficou com **3** clientes. Provado também: CNPJ inválido barrado; 4º cliente do grátis barrado; 4ª geração barrada; refazer conta como geração no grátis e **uma vez no mês** no pago; contador sobrevive à exclusão e vale para filial da mesma raiz; avulsa libera uma vez; reset só do staff, com motivo e auditoria; PRO sob consulta; mesmo domínio em duas carteiras sem vazamento; ficha interna ilegível para o cliente e para outro parceiro; token só com hash, vencido, revogado e de uso único. Web **333 testes** (313 + 20), `typecheck`, `lint` e `build` sem erro; worker 258.
- **NÃO verificado:** migração **não aplicada no remoto**; tipos em `database.types.ts` editados à mão; telas novas **não vistas no navegador**; o fluxo `startClientDiagnostic` foi provado com banco falso (mocks), não de ponta a ponta contra o Supabase.
- **NÃO construído / lacunas:** (1) **`create_organization` não foi alterada**: quem chamar esse RPC direto cria empresas-cliente e enfileira scans sem passar pelos limites (a tela barra antes). Precisa da sua decisão (D60). (2) Página em que o **cliente responde pelo link** (o banco e o token estão prontos). (3) **PDF do cliente com a marca do parceiro** (só `pdf_requested_at` é gravado; o worker não lê). (4) Compra avulsa e ficha interna têm função no banco, mas **sem tela**. (5) Confirmação de e-mail segue desligada (risco aceito, D59).
- Próximo passo: E3.

## 2026-11-09 (E1) — Perfis e páginas por destino
- Feito: `lib/profiles.ts` (4 perfis validados por Zod: textos, tutorial, atalhos, plano destacado; `resolveProfile` devolve `null` para qualquer valor inválido = versão atual); rotas `/para/[perfil]` (perfil inválido redireciona para `/`) e `/p/CODIGO` (cookie de 30 dias, igual ao `?p=`); `/comecar?perfil=` grava o perfil junto da empresa (`set_org_profile`, falha não bloqueia o diagnóstico); atalhos no painel (leitura que falha em silêncio se a coluna não existir); marca do parceiro só se `partner_brand_by_code` devolver (exige autorização registrada pela equipe). Migração `20261110000000_profiles` (com "como desfazer"). Sem mexer em middleware, autenticação, perguntas nem nota.
- **Verificado:** web **313 testes** (296 + 17 novos), `typecheck`, `lint` e `build` sem erro (rotas `/para/[perfil]` e `/p/[codigo]` no build); worker **258**; banco local **19 testes novos de perfil e marca (P01 a P19)** e todos os anteriores, 0 falhas, as 3 verificações de concorrência iguais. O teste de RLS mostrou que `UPDATE` em `partners` por usuário comum não dá erro (RLS filtra a linha), então acrescentei `revoke` na migração para o erro ser explícito.
- **NÃO verificado:** migração **não aplicada no remoto** (por regra); tipos do banco editados à mão em `database.types.ts` (regenerar depois da migração no remoto); páginas novas **não vistas no navegador** (só renderizadas em teste e compiladas no build); acessibilidade só pela heurística existente (`<main id="conteudo">`); textos dos 4 perfis são rascunho e **aguardam sua aprovação**.
- Decisão de implementação: o perfil viaja por `?perfil=` até o formulário em vez de cookie novo (evita mexer no middleware, que é parada obrigatória).
- Próximo passo: E2.

## 2026-11-09 (E0) — Biblioteca de referência: estrutura, testes e gerador com `cite()` (fontes oficiais pendentes)
- Feito: `docs/referencias/` (legal, frameworks, seguradoras privada e ignorada pelo Git, ameacas, mapeamentos, specs-documentos, INDEX, glossário, frases proibidas); `mapeamentos/base12-fontes.csv` (44 linhas: CIS IG1, LGPD e formulário de seguradora para os 12 controles); spec do Plano de incidente; `worker/app/references.py` (`cite`, que devolve "não está na biblioteca" sem fonte disponível ou com localizador inexistente); `scripts/ref_ingest.py` (PDF/HTML para texto com `=== PÁGINA N ===` e SHA-256); regra no CLAUDE.md §5; D59.
- **Verificado:** `pytest` do worker **258 passando** (239 + 19 novos em `tests/test_referencias.py`): todo controle da Base 12 tem fonte; CSV só com status honesto; toda frase `fonte: ...` precisa existir no texto da fonte; linha jurídica dos modelos sem fonte falha; frases proibidas; regra de "só identificadores" (provada com fixture); `cite` com fonte falsa.
- **NÃO verificado / pendente:** o download das fontes foi **negado** (curl bloqueado duas vezes), então **nenhuma fonte oficial está na pasta, nenhuma URL foi aberta e nenhum SHA-256 existe**. Todas as linhas do CSV estão `pendente_fonte`. Os identificadores do CIS foram escritos **de memória** (marcados para conferir; o 11.5 parece ser IG2). Prazos da Res. 15/2024 seguem só como informação do Pedro, fora dos documentos. A lista das 5 perguntas da seguradora também falta. Não rodei web nem banco nesta etapa (nada neles mudou).
- Arquivos: `docs/referencias/**`, `worker/app/references.py`, `worker/app/documents.py`, `worker/templates/docs/{plano_incidente,politica}.html`, `worker/tests/test_referencias.py`, `scripts/ref_ingest.py`, `CLAUDE.md`, `docs/{DECISOES,TAREFAS,HISTORICO}.md`.
- Próximo passo: E1. Pedro: colocar os arquivos listados no INDEX e rodar `ref_ingest.py`; depois trocar a situação para `disponivel` e o status do CSV para `confirmado`.

## 2026-11-09 (registro final) — Estado atual, decisões de produto D49+ e plano da próxima fase (só documentação)
- Feito: nenhum código, migração ou configuração foi alterado nesta entrada. Foram registrados em `docs/`: as decisões de produto tomadas fora do repositório (**D49 a D58**: perfis de destino, duas saídas da análise de cliente, limites por plano, teste grátis de 3 meses, cliente monitorado, preços e comissões do canal, biblioteca de referência, fontes, escopo do scan e perguntas da Kovr; a **D48 já existia** e trata dos preços dos planos), o plano `docs/PLANO-PROXIMA-FASE.md` (E0 a E5 e as 10 decisões que dependem do Pedro), as tarefas E0 a E5 no `TAREFAS.md` e o estado de cada otimização no `OTIMIZACOES.md`.
- **Verificado (medido nesta rodada):**
  - Web: 43 arquivos e **296 testes** passando; `typecheck` e `lint` sem avisos. Worker: **239 testes**.
  - Banco local: **308 testes SQL nomeados** (66 + 51 + 48 + 41 + 25 + 7 + 9 + 25 + 36) e **3 verificações de concorrência** (12 sessões x 40 jobs = 40 distintos; limite de 30 liberou exatamente 30 de 60; 6 sessões criaram 1 verificação mensal), **0 falhas**.
  - Git: branch `release/prova-cyber-v1`; **9 commits** da rodada de otimizações acima de `806acb1`, **nenhum enviado ao GitHub** (o último commit conhecido no remoto é de 26/10). Fora de commit, de propósito: `base12.json` (web, worker e docs), `questionnaire.ts` e seu teste, `base12-sync.test.ts`, `MAPEAMENTO-PROVA-CYBER.md`, a migração `20261027` e **17 pastas novas** de skills em `.claude/skills/` (antes eu escrevi 18: a conta incluía a `proxima-issue`, que já era do projeto).
  - **Teste ponta a ponta de 04/11** (navegador, 375 px, dados fictícios no `sentinela-mvp`, já apagados): passaram o cadastro anônimo, as 17 perguntas, o relatório executivo, o PDF grátis (~350 kB), a criação de conta, as 14 rotas do painel, o `/staff` devolvendo 404 para cliente, a troca de plano pela equipe (com `plan.set` na auditoria) e a abertura de 5 telas pagas; o scan público leu as 6 verificações com um domínio real. Carga de 10 a 200 conexões só no web e em `/health`: gargalo real no worker (~13 s por diagnóstico, ~270 por hora).
  - Otimizações de 09/11 (painel em paralelo, skip link e acessibilidade, fila paralela, IP atrás de proxies, limite e agendador no banco, Turnstile desligado, tela de geração animada, aba de planos com preço) commitadas **com teste primeiro**. As páginas públicas foram conferidas ao vivo (skip link em todas, sem scroll horizontal).
- **NÃO verificado (ainda não provado):**
  - **Migrações `20261109*` (5 arquivos) NÃO aplicadas no remoto**: nada que dependa delas foi provado lá, inclusive a contratação de ponta a ponta.
  - Coletor Windows com **envio real** e em **Windows 10** (só rodou `-DryRun` no Windows 11); coleta do **Maester** (M365) dentro do coletor.
  - **Dossiê de ciberseguro e PDF completo** com dados reais (o teste de 04/11 abriu as telas pagas, mas não gerou nem conferiu esses arquivos).
  - **SOS real**: WhatsApp da equipe e e-mail (provedor e número não configurados; o teste de 04/11 não disparou mensagem).
  - **Turnstile no navegador** e o captcha ligado no Supabase Auth.
  - **`pg_cron`**: o ramo `cron.schedule` não rodou (o Postgres local não tem a extensão).
  - **Ganho de vazão** com 2 ou 3 threads e Chromium de verdade (a lógica foi provada com bancos e PDFs falsos); `TRUSTED_PROXY_COUNT` com proxies reais; imagem Docker do worker (nunca construída).
  - A tela de geração animada e o foco dos diálogos no navegador logado e em celular real.
- Arquivos: `docs/{HISTORICO,DECISOES,TAREFAS,OTIMIZACOES,PLANO-PROXIMA-FASE}.md`.
- Decisões: D49 a D58. Pendências dentro delas: se o teste grátis renova a cada 3 meses (D52, configurável; padrão provisório de não renovar), mês calendário ou janela de 30 dias (D51), lista das 5 perguntas da Kovr (D58) e parecer sobre as regras da SUSEP (D54). As fontes da D56 foram informadas pelo Pedro e **não conferi o conteúdo oficial**.
- Testes: ver "Verificado" acima. Nenhum teste novo nesta entrada (só documentação).
- Próximo passo: o Pedro decide os itens da tabela de `PLANO-PROXIMA-FASE.md` (PDF por impressão, SOS curto, Turnstile, staging, onde rodar o worker, migrações, textos jurídicos, renovação do teste grátis, e-mail verificado, perguntas da Kovr); com o ok, aplicar as migrações `20261109*` uma por vez e então começar a **E0**.
- Bloqueios: ok do Pedro para aplicar migrações no remoto e para o push; textos jurídicos finais; confirmação de renovação do teste grátis; lista das 5 perguntas da Kovr.

## 2026-11-09 (fim) — RESUMO PARA ABRIR OUTRO CHAT: onde estamos, o que ficou pendente e como retomar
- **Onde estamos:** MVP completo e homologado no ambiente de teste (`sentinela-mvp`). Nesta rodada: teste ponta a ponta e de capacidade (04/11), auditoria de front, banco, segurança e escala, e implementação das otimizações, da tela de geração animada e da aba de planos com preços e contratação imediata. **Nada está publicado, não há cobrança, nada foi enviado ao GitHub.**
- **Branch:** `release/prova-cyber-v1` (a base local é `master`; o CLAUDE.md fala em `main`). Commits da rodada, do mais novo ao mais antigo: `2eeb936` planos com preço e contratação, `adfed7f` tela de geração animada, `bc92aad` docs da auditoria, `bb9ac43` Turnstile e foco, `a6c5f17` limite e agendador no banco, `6b0d3cc` fila `claim_next_job` e índices, `dd8937f` fila paralela e IP atrás de proxies, `83fe959` painel em paralelo e acessibilidade.
- **Migrações no repositório e NÃO aplicadas no remoto** (aplicar só com o ok do Pedro, mostrando o SQL antes, e rodar `get_advisors` e regenerar `apps/web/lib/database.types.ts` depois): `20261109000000_claim_next_job`, `20261109000100_fk_indexes`, `20261109000200_rate_limit_and_monthly`, `20261109000300_schedule_cron` (só age se houver `pg_cron`), `20261109000400_subscribe_plan` (preços e contratação). **Nunca aplicar** `20261027000000_prova_cyber_commercial` (tem preço e usa o plano antigo). Sem a `...000400`, a aba de planos mostra "Proposta sob medida" (queda segura).
- **Sem commit, de propósito (são da Prova Cyber, não mexer nem commitar sem o Pedro pedir):** `apps/web/lib/base12.json`, `questionnaire.ts`, `questionnaire.test.ts`, `base12-sync.test.ts`, `docs/BASE12.json`, `worker/app/engine/base12.json`, `docs/MAPEAMENTO-PROVA-CYBER.md`, a migração `20261027`. **Ao commitar, sempre listar os arquivos um a um** (um `git add worker/app` já levou o `base12.json` por engano; foi desfeito com `reset --mixed`). Também sem commit: 18 pastas de skills de terceiros em `.claude/skills/` (revisar antes).
- **Como rodar tudo:** web `cd apps/web && pnpm exec vitest run` (296 testes), `pnpm typecheck`, `pnpm lint`, `pnpm build`; worker `cd worker && uv run pytest -q` (239); banco local `bash supabase/tests/run_local.sh` (Postgres 17 local em `C:\Program Files\PostgreSQL\17\bin`, sem Docker; inclui testes de concorrência; leva alguns minutos). Para subir o web de teste: `pnpm exec next start -p 3100` (a porta 3000 costuma estar com o servidor do Pedro; **não derrubar processos dele**). Nenhum servidor meu ficou rodando.
- **Armadilhas desta máquina:** (1) o sistema **bloqueia ler `worker/.env` e `apps/web/.env.local`** (nem para listar nomes): não tentar contornar; (2) heredoc com aspas misturadas quebra o Bash: gravar scripts com a ferramenta Write e executar; (3) `git bash` converte `/rota` em caminho do Windows: passar a rota sem a barra inicial; (4) Python do worker com `-I -X utf8` para acentos; (5) o Vitest 8 usa Oxc (`oxc: { jsx }` em `vitest.config.ts`) e tem o alias `@/`; (6) só o projeto Supabase `sentinela-mvp` (ref `gcysfzzpiwospnmwkcar`) pode ser usado.
- **Primeiro passo sugerido no próximo chat:** mostrar ao Pedro o SQL das 5 migrações `20261109*` e, com o ok, aplicá-las no `sentinela-mvp` (uma por vez), rodar `get_advisors`, regenerar os tipos e testar no navegador a **contratação** e a **tela de geração animada**. Em seguida seguir `docs/PENDENCIAS-LANCAMENTO.md` (27 itens, 10 bloqueiam o lançamento).
- **Decisões que dependem do Pedro (não decidir sozinho):** política comercial (cancelamento, reembolso, fidelidade, trial, preço do PRO e da auditoria); PDF por impressão do navegador sem hash (conflita com o CLAUDE.md §4.5); SOS só com aviso curto no WhatsApp (hoje vai a mensagem completa a gateway de terceiros); destino da Prova Cyber; textos jurídicos.
- **Contas e ações só do Pedro:** Cloudflare Turnstile + captcha no Supabase Auth (ordem em `DEPLOY.md`), "Leaked password protection", SMTP próprio, plano pago do Supabase, Asaas, Vercel e Railway/Fly, DNS de `app.datadops.com.br`, `STAFF_WHATSAPP_*`, apagar no painel do Storage os 8 PDFs órfãos do teste de 04/11 (~3 MB, não dá por SQL).
- Arquivos-chave para reler: `docs/PENDENCIAS-LANCAMENTO.md`, `docs/OTIMIZACOES.md` (estado de cada item), `docs/DECISOES.md` (D46 a D48), `docs/DEPLOY.md` (variáveis novas e ordem de ligação), `.env.example`.
- Testes: ver cada entrada abaixo. Bloqueios: ok do Pedro para aplicar migrações no remoto e para o push.

## 2026-11-09 (tarde) — Tela de geração animada, planos com preço e contratação imediata, pendências de lançamento
- Feito:
  - **Tela de geração do relatório** (`ProcessingScreen` + `ProcessingGate`): 4 fases e 13 verificações explicadas em linguagem simples (SPF, DKIM, DMARC, certificado, HTTPS, cabeçalhos, respostas, nota, riscos, PDF), barra que fica em 95% até o relatório existir, dicas rotativas e estado final "Relatório pronto". Dura cerca de 15 s; o painel só abre quando o relatório está pronto **e** a animação terminou (nunca corta no meio). Visita normal, com o relatório já pronto, não espera nada. Não afirma resultado de nenhuma verificação.
  - **Aba de planos:** preços na tela (Simples R$ 149, Médio P R$ 390, Médio M R$ 790; anual com 2 meses grátis; acima de 100 sob consulta), seletor mensal/anual e de tamanho da empresa, e **"Contratar agora"** com resumo e aceite dos termos no lugar de "pedido enviado". O preço vem do banco (`plan_prices`), nunca do navegador. Sem preço no banco, a tela cai para o fluxo de proposta.
  - **Banco:** migração `20261109000400_subscribe_plan` (`plan_prices`, `plan_subscriptions`, `app_settings`, `subscribe_plan`): só o dono com conta, ativa na hora como `sem_cobranca`; `billing_required = 'true'` deixa `aguardando_pagamento` para o futuro Asaas.
  - `docs/PENDENCIAS-LANCAMENTO.md` (27 itens: 10 bloqueiam, 10 importantes, 7 depois) e D48.
- Arquivos: `apps/web/app/_components/{processing-screen,processing-gate}.tsx`, `app/painel/{layout,plan-cards}.tsx`, `app/painel/planos/{page,actions}.ts(x)`, `lib/{processing,pricing,pricing-data}.ts`, `supabase/migrations/20261109000400_subscribe_plan.sql`, `supabase/tests/09_subscribe_test.sql`.
- Decisões: D48 (preços de hipótese; contratação sem cobrança por enquanto). A migração `20261027` tinha uma tabela `subscriptions`: a minha se chama `plan_subscriptions` para não colidir.
- Testes: web 296 (typecheck, lint e build ok); banco local com 36 testes novos (contratação) e os anteriores, todos verdes. NÃO verificado: a animação no navegador (só o primeiro quadro e a lógica de tempo são testados), a contratação de ponta a ponta (a migração não está aplicada no remoto).
- Próximo passo: Pedro aprova e aplica `20261109*` (SQL mostrado antes) e regenera os tipos; depois testar a contratação no navegador; decidir cancelamento, reembolso e texto jurídico; seguir a lista de pendências.
- Bloqueios: ok do Pedro para aplicar a migração no remoto; textos jurídicos da contratação.

## 2026-11-09 — Auditoria e otimizações de escala (código e migrações prontos; nada aplicado no remoto, nada enviado ao GitHub)
- Feito:
  - **Auditoria** (`docs/OTIMIZACOES.md`) com front, acessibilidade, banco, segurança do diff e escala; 18 skills de terceiros instaladas em `.claude/skills/` depois de leitura (Impeccable **não** instalado: hooks baixam e executam binário; Superpowers só as skills de processo, sem o hook de sessão). Pastas sem commit.
  - **Painel:** `getPainel` em paralelo (`resolveOrg`), `app/loading.tsx` na raiz, skip link, alvos de toque, movimento reduzido, textos >= 12 px, contador do SOS com `role="status"`, foco preso no tutorial e no SOS.
  - **Worker:** `WORKER_CONCURRENCY`, `PDF_CONCURRENCY`, claim por RPC (`WORKER_CLAIM_RPC`), limite de envios no banco (`RATE_LIMIT_BACKEND=db`, chave com hash), `SCHEDULER_IN_WORKER=0`, `TRUSTED_PROXY_COUNT`.
  - **Turnstile** nos 4 pontos de entrada do Auth, desligado até `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
- Arquivos: `apps/web/{app,lib}` (`org.ts`, `painel-data.ts`, `turnstile.ts`, `focus-trap.ts`, widgets e formulários), `worker/app/{runner,report,db,ingest,main,tprm/api}.py`, `supabase/migrations/20261109000000..300` e `supabase/tests/07,08`, `.env.example`, `docs/{DEPLOY,DECISOES,OTIMIZACOES}.md`, `docs/propostas/e2e_fluxo_completo.py`.
- Decisões: D46 e D47. Descartados de propósito: limite por IP em `partner_name_by_code` (IP único do servidor do Next); PDF por impressão (conflito com o hash do §4.5) e SOS curto (decisão de produto) aguardam o Pedro.
- Testes: web 236 (typecheck, lint e build ok); worker 239; banco local 66 + 51 + 48 + 41 + 25 + 7 + 9 + 25, com concorrência real (12 sessões x 40 jobs = 40 distintos; limite 30 liberou exatamente 30; 6 sessões criaram 1 verificação mensal). Ao vivo (páginas públicas, 375 px e desktop): skip link em todas, sem scroll horizontal. NÃO verificado: widget do Turnstile no navegador, `cron.schedule` (Postgres local não tem `pg_cron`), foco dos diálogos no navegador logado, ganho real de vazão (precisa de staging).
- Próximo passo: Pedro decide F1 (PDF por impressão) e E2 (SOS curto); aplicar as 4 migrações `20261109*` (mostrar o SQL antes) e só então ligar `WORKER_CLAIM_RPC=1`, `RATE_LIMIT_BACKEND=db`, `SCHEDULER_IN_WORKER=0`; criar o site Turnstile e ligar o captcha no Auth (ordem em `DEPLOY.md`); ligar "Leaked password protection"; Docker ou projeto de staging para o E2E e a carga de verdade.
- Bloqueios: ok do Pedro para aplicar migrações no remoto e para o push; mudanças da Prova Cyber (`base12`, `questionnaire`, migração `20261027`) continuam sem commit, de propósito; branch base local é `master` (CLAUDE.md fala em `main`).

## 2026-11-04 (noite) — Teste ponta a ponta e de capacidade (dados fictícios no `sentinela-mvp`, já apagados)
- Feito: fluxo completo no navegador (Playwright do worker, 375 px) contra o remoto com dados fictícios `e2e+...@example.com`: cadastro anônimo (1 a 4 s), 17 perguntas (10 a 19 s), relatório executivo, PDF grátis (~350 kB), conta, 14 rotas do painel, `/staff` devolve 404 para cliente, pedido de plano, staff troca o plano (grava `plan.set` na auditoria) e 5 telas pagas abrem (Riscos, Coletor, Evidências, Dossiê, Documentos). Scan público lê SPF, DMARC, DKIM, certificado e cabeçalhos com domínio real.
- Capacidade (carga em escada 10 a 200 conexões, só web e `/health`, sem tocar no Supabase, no mesmo notebook, então pessimista para o web): erro de 0 a 0,8%; p95 de ~0,7 s com 25 conexões e ~8 s com 200. **Gargalo real: o worker, uma fila serial de ~13 s por diagnóstico (~270/hora); com 200 pessoas juntas a última esperaria ~40 min.**
- Achados: nota 100 "Madura" quando o domínio não resolve (checagem pública "ainda não concluída"), risco de texto jurídico; limite por IP quebra atrás de 2 proxies; SOS manda respostas a gateway de terceiros. Todos viraram itens do `OTIMIZACOES.md`.
- Limpeza: 5 empresas e 5 usuários de teste apagados (conferido); 8 PDFs ficaram órfãos no Storage (o Supabase não deixa apagar por SQL). O usuário de staff de teste também foi removido.
- Testes: nada mudou no código; web 192, worker 210 na época. Próximo passo: auditoria e otimizações (entrada seguinte, acima).

## 2026-11-04 — Homologação guiada: tutorial, perfil, parceiros, relatório executivo, SOS e menu (migrações aplicadas no `sentinela-mvp`)
- Feito:
  - **Painel:** botão Sair e menu de perfil (☰); menu agrupado, com Principal sempre aberto e os outros em acordeão; SOS fixo; tutorial de primeiro acesso com destaque no item, clique para avançar e cartão sempre dentro da tela; aviso de demora quando o relatório trava.
  - **Home:** duas portas (empresa e corretor/MSP). **Parceiros:** entram ativos no cadastro (D41, sem aprovação manual); começam pelo diagnóstico da própria empresa; grupo "Meus clientes" no menu; fazem a parte do cliente em `/corretor/cliente/novo` (empresa nasce na carteira, cookie `snt_org`, barra "Você está atuando como…"); link de indicação segue o endereço em uso (`lib/app-url.ts`).
  - **Relatório executivo** em tela cheia (`/executivo`), aberto uma vez após o diagnóstico: riscos, checagem externa explicada (fizemos / encontramos / significa) e pontos a ajustar por área. "Atenção" = exposição média ou alta; checagem pública de **0 a 10** (portal e PDFs).
  - **SOS:** não é suporte; popup com contador de 5 s e 4 serviços (incidente, treinamento, auditoria, consultoria), tipos com ícones, poucos toques; o worker manda a mensagem completa ao WhatsApp da equipe (`STAFF_WHATSAPP_*`, callmebot ou Z-API) e o e-mail curto.
- Banco (aplicado no remoto pelo MCP ou SQL Editor): `20261022 features`, `20261026 partners`, `20261030 cat_tprm_core`, `20261031 cat_tprm_wiring`, `20261101 launch_plans` (via `supabase/lancamento-consolidado.sql`), `20261102 partners_auto_active`, `20261103 partner_client_orgs`, `20261104 sos_incident_payload`. NÃO aplicar `20261027 prova_cyber_commercial`. Tipos regenerados.
- Decisões: D41 a D45.
- Testes: banco local 66 + 51 + 48 + 41 + 25 + 7; web 192 (lint, typecheck, build ok); worker 210. NÃO verificado: telas no navegador logado, WhatsApp real (falta provedor e número), PDFs com dados reais.
- Próximo passo: Pedro homologa no navegador (cadastro, diagnóstico, relatório executivo, funil, corretor com cliente, SOS); configurar `STAFF_WHATSAPP_*`; ligar "Leaked password protection" e SMTP próprio no Supabase Auth; depois push ao GitHub (ainda não feito para `5c8c378` em diante).
- Bloqueios: ok do Pedro para o push; textos jurídicos; histórico remoto: `request_plan` e `partners_auto_active` ficaram com versão diferente da dos arquivos (alinhar com UPDATE em `supabase_migrations.schema_migrations`); tela para cadastrar destinos Slack/Teams e agendador de `/tprm/reassess` seguem pendentes.

## 2026-11-03 (noite) — Migrações de lançamento aplicadas no `sentinela-mvp`; pronto para homologação
- Feito: Pedro rodou `supabase/lancamento-consolidado.sql` no SQL Editor (features, partners, cat_tprm_core, cat_tprm_wiring, launch_plans; `request_plan` já tinha sido aplicada antes por mim). `list_migrations` confere; 25 tabelas com RLS; 12 controles carregados; `get_advisors` sem erro (só avisos esperados: funções públicas do fornecedor e do consentimento, RLS com sessão anônima do diagnóstico). Tipos regenerados em `apps/web/lib/database.types.ts`.
- Testes: banco local 66 + 51 + 48 + 41 + 25; web 132, lint, typecheck e build ok; worker 200.
- Pendências: (1) alinhar versão da `request_plan` no histórico remoto (`update supabase_migrations.schema_migrations set version='20261021120000' where version='20261103153744'`); (2) ligar "Leaked password protection" no painel Auth; (3) `20261027` (Prova Cyber) NÃO aplicar; (4) tela de destinos Slack/Teams, agendador `/tprm/reassess`, variáveis do deploy, textos jurídicos; (5) push ao GitHub aguardando ok.
- Próximo passo: Pedro homologa no navegador (cadastro, diagnóstico, funil, parceiro em análise → aprovar em `/staff`, plano Médio).

## 2026-11-03 — Versão de lançamento: planos Simples/Médio, funil e parceiros (branch `release/prova-cyber-v1`, nada aplicado no remoto)
- Feito: planos novos (D40) no banco e na tela; acesso por plano decidido no banco, inclusive o PDF completo no Storage; funil "auditoria com profissional" ou "plataforma guiada" em `/painel/planos`; parceiro nasce em análise e a equipe aprova; painel do parceiro virou "Meus clientes" (ordem por atenção, filtro por prontidão) e o console MSP duplicado saiu; menu mostra Dossiê só no Médio e esconde Cofre, Questionários e Fornecedores (PRO futuro); dossiê passou a usar as evidências que o cliente envia; verificação de portas só no Médio.
- Arquivos: `supabase/migrations/20261101000000_launch_plans.sql` (NÃO aplicada), `supabase/tests/05_launch_test.sql`, `apps/web/lib/plans.ts`, `apps/web/app/painel/{plan-cards,sidebar-nav,page}.tsx`, `apps/web/app/corretor/**`, `worker/app/reports/cyber_insurance.py`.
- Decisões: D40.
- Testes: banco local 66 + 51 + 48 + 41 + 25; web 132, lint, typecheck e build ok; worker 200. NÃO verificado: telas no navegador e fluxo no Supabase real.
- Próximo passo: Pedro dá o ok e aplicamos as migrações na ordem de `docs/DEPLOY.md` §0, `get_advisors`, `supabase gen types`, e o teste integrado (cadastro, diagnóstico, funil, parceiro, Médio).
- Bloqueios: ok do Pedro nas migrações; textos jurídicos (termos, privacidade, consentimento) com o advogado; `RESEND_API_KEY`/`STAFF_ALERT_EMAIL` para o aviso à equipe.

## 2026-10-31 — CAT-TPRM amarração: runner, fornecedores, dossiê e autorização de portas (branch `release/prova-cyber-v1`, nada aplicado no remoto)
- Feito: **runner** — depois do scan público (e do mensal) roda a verificação de portas SÓ se houver `scan_ativo` assinada nos últimos 12 meses; porta aberta vira alerta crítico no painel e aviso imediato (Slack, Teams, e-mail do dono); SPF/DMARC avisam só se pioraram (primeira coleta não conta); falha disso nunca derruba o job. **Job `dossie`** (gera o PDF, grava em `reports` com o SHA-256 do arquivo). **Painel:** `/painel/fornecedores` (razão social, CNPJ, e-mail, site, dependência; gerar convite com link mostrado uma vez; nota da cadeia), `/painel/dossie` (botão, andamento, download por URL assinada), cartão de autorização de portas em `/painel/empresa`. **Banco:** nova migração `20261031000000_cat_tprm_wiring.sql`. `.env.example` já documenta `NEXT_PUBLIC_WORKER_URL`, `APP_ORIGIN` e `TPRM_CRON_TOKEN`.
- Arquivos: `supabase/migrations/20261031000000_cat_tprm_wiring.sql` (NÃO aplicada), `supabase/tests/04_wiring_test.sql`, `worker/app/{runner,db}.py`, `worker/tests/test_runner_wiring.py`, `apps/web/app/painel/{fornecedores,dossie}/*`, `apps/web/app/painel/empresa/{scan-actions.ts,scan-authorization.tsx,page.tsx}`, `apps/web/lib/vendor.ts`.
- Decisões: D39.
- Testes: worker pytest 200/200; web Vitest 131/131, lint, typecheck e build ok; banco local 66 + 47 + 48 + 41 (o teste achou outro regex acima de 255 no destino do Teams, corrigido). NÃO verificado: telas no navegador, runner contra o Supabase real, envio real a Slack/Teams.
- Próximo passo: homologar os fluxos localmente e, com o ok do Pedro, aplicar as migrações NESTA ordem: 20261027 (Prova Cyber), 20261030 (cofre/TPRM), 20261031 (amarração); depois `get_advisors` e `supabase gen types` (hoje as telas novas usam cliente sem tipos).
- Bloqueios: ok do Pedro nas migrações. Faltam: tela para cadastrar destinos de aviso (Slack/Teams/e-mail extra; hoje só pela função `add_notification_target`) e agendador chamando `/tprm/reassess`.

## 2026-10-30 — CAT-TPRM ciclo 5: dossiê de ciberseguro e console MSP (branch `release/prova-cyber-v1`)
- Feito: `worker/app/reports/cyber_insurance.py` + `templates/dossie_ciberseguro.html` (PDF de 2 páginas com os 4 temas da seguradora: MFA, backup e restauração, continuidade, atualizações; cada tema com situação dos controles e até 3 evidências do cofre com data e SHA-256; selo Autoavaliado, ou Verificado só se pedido; rodapé legal e código de autenticidade SHA-256); console MSP em `/corretor/msp` (resumo da carteira, filtro por prontidão, ordem por atenção, "Monitorar" abre os 12 controles da subconta) e `/painel/msp` que encaminha para ele.
- Arquivos: `worker/app/reports/cyber_insurance.py`, `worker/templates/dossie_ciberseguro.html`, `worker/tests/test_cyber_insurance.py`, `apps/web/lib/msp.ts` (+ teste), `apps/web/app/corretor/(painel)/msp/page.tsx`, `apps/web/app/painel/msp/page.tsx`, link no painel do corretor.
- Decisões: D38.
- Testes (validação final): worker pytest 192/192; web Vitest 126/126, typecheck, lint e build ok; banco local 66 + 47 + 48. Dossiê conferido por captura no pior caso (4 temas com 3 evidências): cabe em 2 páginas. NÃO verificado: telas no navegador logado, geração do dossiê com dados do banco real.
- Próximo passo: ligar o dossiê ao produto (job `dossie` no worker, botão no painel, gravar em `reports` com `pdf_sha256`), telas da contratante para fornecedores, agendador de `/tprm/reassess`, aplicar migrações (ok do Pedro) e gerar tipos.
- Bloqueios: ok do Pedro nas migrações (cofre/TPRM e Prova Cyber); o texto da catálogo `X02` em `docs/BASE12.json` ainda diz "p=none = parcial" e o código agora trata como falha (D35).

## 2026-10-30 — CAT-TPRM ciclo 4: portal do fornecedor e Score TPRM (branch `release/prova-cyber-v1`)
- Feito: `/fornecedor/[token]` (sem login, não indexada, sem referrer; 12 perguntas com opção de anexar prova; envio por função do banco que aceita o token uma vez; tela final com convite para o diagnóstico gratuito); worker `app/tprm/` com Score TPRM (60% respostas + 40% checagem externa do domínio; "sim" sem prova vale 70%; homologado ≥ 70 sem falha nos 6 controles essenciais, reprovado < 50), Score da cadeia (média por criticidade), `POST /tprm/vendor/{token}/evidence` (tipo real, SHA-256, limite de 10 MB, 20 arquivos, 404 igual para token inválido/expirado/revogado/usado) e `POST /tprm/reassess` (reavaliação dos homologados a cada 90 dias, aviso se perder a homologação; protegido por `TPRM_CRON_TOKEN`, desligado se vazio).
- Arquivos: `worker/app/tprm/{scoring,service,api}.py`, `worker/app/{db,main}.py`, `worker/tests/test_tprm.py`, `apps/web/lib/vendor.ts` (+ teste), `apps/web/app/fornecedor/[token]/*`, `.env.example`.
- Decisões: D37.
- Testes: worker pytest 181/181 (20 novos); web Vitest 119/119, lint, typecheck e build ok. NÃO verificado: fluxo no navegador e contra o Supabase real (migração do ciclo 1 não aplicada).
- Próximo passo: ciclo 5 (dossiê de ciberseguro e console MSP). Faltam telas da empresa contratante para cadastrar fornecedor e gerar convite (as funções `add_vendor` e `create_vendor_assessment` já existem no banco) e um agendador chamando `/tprm/reassess`.
- Bloqueios: ok do Pedro na migração; definir `NEXT_PUBLIC_WORKER_URL`, `APP_ORIGIN` e `TPRM_CRON_TOKEN` no deploy.

## 2026-10-30 — CAT-TPRM ciclo 3: API do cofre, leitor de questionários e respostas assistidas (branch `release/prova-cyber-v1`)
- Feito: `POST/GET /api/vault` (o navegador envia o arquivo ao bucket privado e calcula o SHA-256; o servidor baixa, confere o tipo real e recalcula o hash, e recusa com 422 se não bater; só então chama `vault_register`); `POST /api/questionnaires/parse` (JSON ou CSV, com limites); `lib/questionnaire-matcher.ts` (regras fixas por palavra-chave, evidência mais nova da categoria, trilha com id e SHA-256, aviso de evidência com mais de 1 ano); telas `/painel/cofre` e `/painel/questionarios` (aprovar em 1 clique e baixar CSV das respostas aprovadas, com proteção contra fórmula de planilha).
- Arquivos: `apps/web/lib/{vault,questionnaire-parser,questionnaire-matcher}.ts` (+ testes), `apps/web/app/api/{vault,questionnaires/parse}/route.ts`, `apps/web/app/painel/{cofre,questionarios}/*`, `sidebar-nav.tsx`.
- Decisões: D36.
- Testes: web Vitest 113/113 (27 novos), lint, typecheck e build ok. NÃO verificado: telas no navegador e fluxo contra o Supabase real (a migração do ciclo 1 não está aplicada; as rotas usam cliente sem tipos até rodar `supabase gen types`).
- Próximo passo: ciclo 4 (portal do fornecedor e Score TPRM).
- Bloqueios: ok do Pedro na migração do ciclo 1 para o cofre funcionar de verdade.

## 2026-10-30 — CAT-TPRM ciclo 2: ASM de portas, conector M365 sem agente e webhooks (branch `release/prova-cyber-v1`)
- Feito: `scans/asm.py` (TCP connect em 3389/22/445, sem enviar dado, timeout 3 s, só IP público, exige `scan_ativo`); DMARC estrito (só `p=reject`/`p=quarantine`; `p=none` agora é falha; lê a tag inteira, então `sp=reject` não engana); `connectors/m365.py` (Graph: MFA de admins e licenças de segurança, só contagens, paginação presa ao host da Graph, token nunca em erro); `notifications/webhooks.py` (Slack, Teams e e-mail; destinos validados; não repete aviso de SPF/DMARC que já estava em falha).
- Arquivos: `worker/app/{scans/asm.py,connectors/m365.py,notifications/webhooks.py}`, `worker/app/scans/external.py`, `worker/tests/{test_asm_ports,test_m365_connector,test_webhooks}.py`.
- Decisões: D35.
- Testes: `uv run pytest` 161/161 (27 novos). Nada testado contra Graph ou webhooks reais.
- Próximo passo: ciclo 3 (web). Ligar o ASM ao runner (checar `authorizations` `scan_ativo` no banco) e o `webhooks.dispatch` à verificação mensal ficou para quando houver tela de autorização e de destinos de aviso.
- Bloqueios: nenhum novo.

## 2026-10-30 — CAT-TPRM ciclo 1: cofre WORM e esquema TPRM (branch `release/prova-cyber-v1`, nada aplicado no remoto)
- Feito: tiers `core`/`pro`/`scale` aceitos junto dos planos antigos; cofre `evidence_vault` imutável (gatilho barra UPDATE/DELETE/TRUNCATE) com `vault_register`; tabelas `vendor_organizations`, `vendor_assessments`, `vendor_evidence_links` com RLS; funções do fornecedor por token (`add_vendor`, `create_vendor_assessment`, `vendor_get_assessment`, `vendor_submit_assessment`).
- Arquivos: `supabase/migrations/20261030000000_cat_tprm_core.sql` (NÃO aplicada), `supabase/tests/03_worm_vault_test.sql`, `supabase/tests/run_local.sh`, `EXECUTION_STATE.md`.
- Decisões: D33, D34.
- Testes: banco local, 48 verificações novas ok; 01, 02 e corretores seguem verdes. O teste pegou um bug: regex com repetição {1,300} (limite do Postgres é 255), já corrigido.
- Próximo passo: ciclo 2 (worker). Antes de aplicar no remoto: Pedro lê o SQL e dá o ok; depois `get_advisors` e `supabase gen types`.
- Bloqueios: ok do Pedro na migração; mapeamento comercial dos planos (D33). O ASM de portas só roda com autorização assinada (CLAUDE.md §4.10), não livre como o pedido original sugeria.

## 2026-10-26 — Programa de corretores e prontidão para ciberseguro (branch `audit/melhorias-2026-10-21`, nada aplicado no remoto)
- Feito: corretor se cadastra (2 passos), recebe link de indicação e vê os clientes indicados com etapa, nota, prontidão para o seguro e provas; detalhe por cliente com os 12 controles e a lista de provas. Cliente autoriza (ou não) o corretor a ver o resultado, no cadastro ou em Empresa, e pode retirar. Evidência liberada para cliente indicado mesmo no grátis. Cartão de prontidão na Visão geral do cliente. `/staff` lista e ativa/desativa corretoras. Página pública `/corretores`.
- Arquivos: `supabase/migrations/20261026000000_partners.sql` (NÃO aplicada), `supabase/tests/03_partners_test.sql`, `apps/web/lib/{readiness,partner-data,partner-session}.ts`, `apps/web/lib/validation/partner.ts`, `apps/web/app/corretor/**`, `apps/web/app/corretores/page.tsx`, `apps/web/app/painel/{readiness-card.tsx,empresa/partner-share.tsx}`.
- Decisões: D30, D31, D32.
- Testes: web Vitest 84/84, lint, typecheck e build ok; worker 134/134; banco local 66 + 47 (isolamento entre corretoras, consentimento, revogação, desativação). Capturas de `/corretores` e `/corretor/cadastro` em `docs/audit/screenshots/`. NÃO verificado: painel logado no navegador e fluxo no Supabase real (migração pendente).
- Próximo passo: Pedro aprova as 3 migrações (request_plan, features, partners) → aplicar, `get_advisors`, `supabase gen types`, roteiro `docs/DEPLOY.md` §4 incluindo o fluxo do corretor. Revisar a lista de controles essenciais (D32) e os textos de consentimento com o advogado.
- Bloqueios: ok nas migrações; textos jurídicos (termos, privacidade, consentimento de compartilhamento); confirmação de e-mail ligada no Supabase (o cadastro do corretor já trata os dois casos).

## 2026-10-26 — Auditoria completa e fechamento do MVP (branch `audit/melhorias-2026-10-21`, nada aplicado no remoto, nada publicado)
- Feito: auditoria de segurança, produto, UI/UX e código (37 achados, 29 corrigidos, 5 recomendações, 3 paradas). Destaques: scan que falhava travava o questionário; CTA da home ia para o login; SSRF por redirecionamento no scan; `/ingest` sem limite de corpo; 8 vulnerabilidades de dependência (agora 0); contraste AA; evidência com hash só do worker; botão "Tentar de novo"; SOS com limite e e-mail para a equipe.
- Arquivos: `docs/audit/{01-contexto,02-achados,03-relatorio-final}.md`, `worker/app/{runner,ingest,db,evidence}.py`, `worker/app/scans/external.py`, `supabase/migrations/20261022000000_features.sql` (NÃO aplicada), `apps/web/app/globals.css` e telas do painel.
- Decisões: D27, D28, D29.
- Testes: web Vitest 67/67, lint, typecheck e build ok após instalação limpa; worker pytest 134/134; banco local 66/66; `pnpm audit --prod` 0. NÃO verificado: telas logadas no navegador, imagem Docker, banco real.
- Próximo passo: Pedro lê e aprova as 2 migrações → aplicar, `get_advisors`, `supabase gen types`, roteiro `docs/DEPLOY.md` §4. Depois: merge da branch e deploy (quando o Pedro pedir).
- Bloqueios: ok nas migrações; termos/privacidade (advogado); preços; chave do Resend e `STAFF_ALERT_EMAIL`; DNS; confirmação de e-mail + captcha no painel do Supabase.

## 2026-10-22 — Funcionalidades restantes construídas (nada aplicado no remoto, nada publicado)
- Feito: dados da empresa (`/painel/empresa`); área `/staff`; SOS; documentos (worker gera 3 modelos em PDF; painel pede, baixa e aprova); evidências (upload direto, verificação e SHA-256 no servidor); coletor Windows + `POST /ingest` + tela `/painel/agente`; diagnóstico completo (respostas + coletor, divergência); verificação mensal (agendador, comparação, alertas, relatório de 1 página, e-mail Resend opcional); worker recupera job travado e marca diagnóstico como erro; painel mostra alertas e histórico de relatórios; cabeçalhos de segurança; Dockerfile do worker; `docs/DEPLOY.md` e `docs/SEGURANCA.md`.
- Arquivos principais: `supabase/migrations/20261021120000_request_plan.sql` e `20261022000000_features.sql` (NÃO aplicadas), `supabase/tests/02_features_test.sql`, `agent/*`, `worker/app/{ingest,monthly,mailer,documents}.py`, `worker/app/engine/{mapping,diff}.py`, `worker/templates/{docs/*,relatorio_*}.html`, `apps/web/app/{painel,staff}/*`.
- Decisões: D24, D25, D26.
- Testes: web Vitest 63/63 (13 arquivos), lint e typecheck ok; worker pytest 111/111; banco local: 01_rls (T1–T16) + 02_features 50 verificações, sem FAIL. Coletor executado em -DryRun na máquina do Pedro. NÃO verificado: nada disso contra o Supabase real (migrações pendentes), visual no navegador, build de produção, imagem Docker, envio real do coletor, e-mail Resend.
- Próximo passo: Pedro aprova as 2 migrações (resumo na conversa) → aplicar, `get_advisors`, `supabase gen types`, reprocessar o diagnóstico de teste, ativar plano de teste e passar pelo roteiro de `docs/DEPLOY.md` §4. Depois: ajustes finais.
- Bloqueios: ok do Pedro nas migrações; preços (T17/Asaas); textos jurídicos e modelos finais; chave do Resend; DNS.

## 2026-10-21 — Painel completo com menu lateral; fluxo vai direto para ele (D23)
- Feito: `/painel` com layout próprio (barra lateral escura no desktop, abas roláveis no celular) e 6 telas: Visão geral (4 indicadores, riscos, próximos passos), Riscos (tipos de ataque; lacunas com "como resolver" só em plano pago), Relatório (anel da nota, download, o que cada formato traz), Planos (4 planos, pedido), Documentos (kits, orientações, coletor), Respostas. Questionário, criar conta, redefinir senha e cadastro agora terminam em `/painel`.
- Arquivos: `apps/web/app/painel/*`, `apps/web/lib/painel-data.ts`, `apps/web/app/_components/threat-section.tsx`, `apps/web/app/resultado/*`.
- Decisões: D23.
- Testes: Vitest 45/45, lint e typecheck ok. NÃO verificado: visual no navegador (sem sessão para abrir o painel aqui) e build de produção (não rodei para não atrapalhar o pnpm dev).
- Próximo passo: Pedro olha o painel e aponta ajustes; aprovar a migração `request_plan` e o reprocessamento do diagnóstico de teste.
- Bloqueios: ok do Pedro (migração e reprocessamento).

## 2026-10-21 — Riscos no resultado, scan validado e mais rápido (D21, D22)
- Feito: `/resultado`, `/painel` e PDF grátis (agora 2 páginas) mostram tipos de ataque, exposição, prejuízo possível e oportunidades. Tela de espera animada (`ProcessingScreen`) e atualização a cada 1,5 s. Prova de que o scan roda: data e hora, domínio e o que foi verificado. Worker: Chromium aquecido e reaproveitado (PDF de 2 s para 0,6 s), fila consultada a cada 1 s, PDF grátis publicado antes do completo (etapas idempotentes).
- Validação do scan: jobs e `scan_results` reais no banco (prohd.com.br 22 s e datadops.com.br 38 s no worker, nota externa 86 e 58); comparado com `Resolve-DnsName`, `curl` e leitura do certificado: SPF, DMARC, HSTS e validade do certificado batem. Achou um erro: datadops.com.br responde 403 ao cliente Python e o scan dava falha; corrigido (D22). Tempo do scan: 36 s caiu para 3 s (DKIM em série era quase tudo).
- Arquivos: `docs/BASE12.json` (v1.1.0) e cópias, `worker/app/{scans/external,engine/scoring,report,runner,db,main}.py`, `worker/templates/*`, `apps/web/lib/{threats,assessment-data}.ts`, `apps/web/app/_components/*`, `apps/web/app/{resultado,painel}/page.tsx`.
- Decisões: D21, D22.
- Testes: worker pytest 53/53; web Vitest 45/45, lint e typecheck ok. Páginas do PDF conferidas por captura. Não testado no navegador contra o banco.
- Próximo passo: Pedro aprova a migração `request_plan` e o reprocessamento do diagnóstico de teste (ver mensagem). Depois disso: T07 fechada, tela de dados da empresa, recuperação de job travado.
- Bloqueios: ok do Pedro.

## 2026-10-21 — Painel freemium com 4 planos; lacunas só nos planos pagos (D20)
- Feito: `/resultado` sem lacunas (nota, faixa, contagem, nota externa, baixar PDF, "Abrir meu painel"). `/painel`: relatório guardado + download, respostas, 4 planos (Grátis, Essencial, Dossiê Prova, 360, sem preço), pedido de plano; plano pago mostra lacunas com "como resolver", kits de documentos e coletor (cartões "em preparação": só descrição, o conteúdo vem na T14/T09–T12). Worker gera 2 PDFs (grátis 1 página, completo 3). Download escolhe o PDF pelo plano. Consultas "mais recente" agora amarradas à empresa do usuário (`lib/org.ts`), para não vazar entre empresas quando houver staff.
- Arquivos: `worker/templates/{_base,_hero,_score,relatorio_gratuito,relatorio_completo}.html`, `worker/app/{report,runner}.py`, `apps/web/app/{painel,resultado,diagnostico}/*`, `apps/web/lib/{plans,org,result}.ts`, `supabase/migrations/20261021120000_request_plan.sql` (NÃO aplicada).
- Decisões: D20 (substitui D19).
- Testes: worker pytest 42/42 (PDF grátis não contém nome de controle nem passo a passo; completo tem; 1 e 3 páginas); web Vitest 38/38, lint e typecheck ok. Páginas do PDF conferidas por captura. Não testado no navegador contra o banco.
- Próximo passo: Pedro aprova a migração; aplicar, rodar advisors, `supabase gen types`. Para ver o novo formato nos relatórios já existentes é preciso reprocessar (novo job `processar`). Para testar plano pago: a equipe muda `organizations.plan` (SQL aprovado).
- Bloqueios: ok do Pedro (migração e reprocessamento).

## 2026-10-21 — Ajustes pós-teste: precisão do scan, relatório sem tutoriais, oferta (D19)
- Feito: scan externo mais preciso (domínio sem MX = SPF/DMARC/DKIM "sem dado" em vez de falha; usa `www.` se o domínio puro não tem site; data da coleta no resumo). PDF e `/resultado` mostram nota, contagem por situação, 3 principais riscos e o que cada checagem externa significa, **sem passo a passo**; convite para entrar no Sentinela. Oferta "Quero receber a proposta" (anônimo é levado a `/conta`). Download com nome do arquivo (domínio + data), feedback de "preparando" e mensagem de erro.
- Arquivos: `worker/app/{report,runner}.py`, `worker/app/scans/external.py`, `worker/templates/relatorio_express.html`, `apps/web/app/resultado/*`, `apps/web/lib/result.ts`, `supabase/migrations/20261021120000_request_plan.sql` (NÃO aplicada).
- Decisões: D19.
- Testes: worker pytest 40/40; web Vitest 34/34, lint e typecheck ok. PDF conferido por captura (2 páginas, sem corte). Scan real já tinha sido confirmado no banco (external_score 58).
- Próximo passo: Pedro aprova a migração `request_plan`; depois aplicar, rodar advisors e `supabase gen types`. Relatórios gerados antes desta mudança continuam no formato antigo (precisam de novo job `processar` para regerar).
- Bloqueios: ok do Pedro no SQL.

## 2026-10-19 23:00 — T06 motor de nota + T07 relatório Express (em andamento)
- Feito: `worker/app/engine/scoring.py` (respostas → `control_results` → nota, faixa, 3 maiores lacunas; "não sei" = sem_dado = 0). Template `worker/templates/relatorio_express.html` (2 páginas A4, identidade DataDops, selo Autoavaliado, rodapé legal) + `app/report.py` (Jinja com autoescape → Playwright PDF). Job `processar`: calcula, gera PDF, sobe em `reports/{org}/{assessment}/express.pdf`, grava SHA-256 em `reports`, grava `control_results` e marca o assessment `concluido`. Web: `/resultado` (nota, faixa, lacunas, atualiza sozinho enquanto processa) e `/resultado/pdf` (URL assinada de 5 min). Também corrigido: salvar resposta (sem upsert) e questionário avançando na hora.
- Arquivos: `worker/app/{engine/scoring.py,engine/base12.json,report.py,runner.py,db.py}`, `worker/templates/relatorio_express.html`, `apps/web/app/resultado/*`, `apps/web/lib/result.ts`. Deps: playwright 1.49.1 (+ `playwright install chromium`), jinja2 3.1.5.
- Decisões: nenhuma nova. Cópia do catálogo no worker tem teste de igualdade com docs/BASE12.json.
- Testes: worker pytest 32/32 (nota: tudo sim=100, tudo não=0, não sei=0, pesos, faixas; PDF de 2 páginas; rodapé legal; sem termos proibidos; escape de HTML); web Vitest 33/33, lint e typecheck ok. Visual do PDF conferido por captura (não sobrepõe o rodapé). Não testado contra o Supabase real.
- Próximo passo: Pedro roda o worker com `worker/.env` e abre `/resultado`. Deploy do worker precisa de Chromium no container (`playwright install --with-deps chromium`), ver T08.
- Bloqueios: botão "Quero contratar" (alerta para staff) exige migração; divergência scan x resposta só entra com o agente (T12).

## 2026-10-19 21:00 — T03 enxuta + T04 questionário + T05 scan externo
- Feito: `/comecar` só com domínio + aceite (nome provisório = domínio; CNPJ/setor/porte ficam para depois; colunas já aceitam nulo, sem migração). `/diagnostico` = 16 perguntas (4 de cadastro + 12 controles), uma por tela, Voltar, "Não sei", salva a cada resposta e retoma de onde parou; ao fim chama `submit_assessment` e vai para `/resultado` (placeholder até T06/T07). Worker: scan externo X01–X06 (timeout 10 s, recusa IP privado), loop de jobs com 3 tentativas, acesso ao Supabase via PostgREST com service role; o loop sobe junto com o FastAPI se as variáveis existirem.
- Arquivos: `apps/web/lib/{questionnaire.ts,base12.json}`, `apps/web/app/{diagnostico,resultado,comecar}/*`, `worker/app/{main,db,runner}.py`, `worker/app/scans/external.py`, `worker/tests/*`. Deps: dnspython 2.7.0; httpx 0.27.2 (de dev para runtime).
- Decisões: D18 (cadastro enxuto). `apps/web/lib/base12.json` é cópia de `docs/BASE12.json`; teste falha se divergirem.
- Testes: web Vitest 30/30, lint/typecheck/build ok; worker pytest 15/15; scan real em google.com e datadops.com.br funcionou (X03 sem_dado e X05 falha em ambos são esperados, não há bug).
- Próximo passo: Pedro cria `worker/.env` (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY), roda `cd worker; uv run uvicorn app.main:app` e testa o fluxo. Depois T06 (motor de nota; o job `processar` ainda não é consumido).
- Bloqueios: chave service role (só Pedro tem). Job que ficar em "rodando" por queda do worker ainda não é recuperado.

## 2026-10-19 18:00 — T03 ajustada (D16: diagnóstico antes do cadastro)
- Feito: `/comecar` público (sessão anônima criada ao enviar o formulário); `/conta` converte em e-mail + senha (2 passos: e-mail, depois senha); `/entrar` por senha; `/esqueci-senha` + `/auth/callback` + `/redefinir-senha`; OTP removido.
- Testes: Vitest 25/25 (novo `lib/validation/auth.test.ts`); lint/typecheck/build ok de pasta limpa; smoke: `/diagnostico` e `/conta` sem sessão → `/comecar`, `/comecar` abre sem login, callback com `next=//evil.com` não vaza.
- Painel do Supabase (só o Pedro): Authentication → Sign In/Providers: ligar **Allow anonymous sign-ins** e **Allow manual linking**; no provedor Email: manter senha, desligar **Confirm email**, mínimo de senha 8; URL Configuration: adicionar `http://localhost:3000/auth/callback` em Redirect URLs.
- Ponto não verificado: com Confirm email desligado o `updateUser({email})` deve valer na hora, mas a doc do Supabase só descreve a conversão com verificação — testar `/conta` de verdade.
- Riscos aceitos: D17.

## 2026-10-19 14:00 — T03 Login e cadastro da empresa (em andamento)
- Feito: `/entrar` (e-mail + código OTP de 6 dígitos), `/comecar` (Zod, máscara e dígito de CNPJ, setor, faixa, aceite único cobrindo termos + privacidade + scan externo) via server action → `create_organization`; middleware (sessão, rotas protegidas, cookie `?p=` 30 dias httpOnly); layout com Archivo/Hanken e cores da marca; home; placeholders `/diagnostico`, `/termos`, `/privacidade`.
- Arquivos: `apps/web/middleware.ts`, `apps/web/lib/{cnpj,partner,safe-redirect,request}.ts`, `apps/web/lib/validation/organization.ts`, `apps/web/lib/supabase/*`, `apps/web/app/{entrar,comecar,diagnostico,termos,privacidade}/*`.
- Decisões: D13 (rate limit), D14 (CNPJ numérico), D15 (IP do aceite). Deps: @supabase/supabase-js 2.118.0, @supabase/ssr 0.12.7, zod 4.6.7.
- Testes: Vitest 19/19 (CNPJ, parceiro, open redirect, schema, IP, mensagens de erro); lint/typecheck/build ok a partir de `.next` limpo; smoke local: `/comecar` e `/diagnostico` → 307 `/entrar?next=`, cookie `snt_partner` gravado e `?p=<script>` ignorado. Regras de banco do aceite (parceiro, 3 aceites, job, B não vê A) cobertas pelo teste de RLS T1–T3/T8.
- Próximo passo: Pedro cria `apps/web/.env.local` e ajusta o template de e-mail OTP; testar ponta a ponta; virar staff. Em paralelo: T04.
- Bloqueios: `.env.local` (só Pedro tem as chaves); template "Magic Link" do Supabase precisa conter `{{ .Token }}` para enviar o código.

## 2026-10-16 10:40 — T02 Supabase
- Feito: `sentinela-mvp` (gcysfzzpiwospnmwkcar) com 2 migrações aplicadas e alinhadas; 17 tabelas com RLS; advisors sem ERROR (9 WARN intencionais, D12). Base do web consertada: ESLint via FlatCompat, scripts `typecheck`/`test` (vitest 4.1.11).
- Arquivos: `supabase/tests/run_local.sh` (novo), `apps/web/eslint.config.mjs`, `apps/web/package.json`, `.claude/agents/validador.md`, `CLAUDE.md`, `docs/DECISOES.md`.
- Decisões: D12. Teste de RLS roda no PostgreSQL 17 local, sem Docker: `bash supabase/tests/run_local.sh`.
- Testes: RLS 16/16 ok (todas as linhas "deve FALHAR" barradas; `update assessments set score` dá UPDATE 0). `pnpm lint`/`typecheck`/`build` ok; `pnpm test` falha com "No test files found" até a T03 (esperado). Worker: 1 passed.
- Próximo passo: T03 Login e cadastro (inclui virar staff após o 1º login do Pedro).
- Bloqueios: nenhum. Pendente do Pedro: remover a frase do Supabase em `autoMode.environment` (~/.claude/settings.json).

## 2026-09-24 17:15 — T01 Repositório e ferramentas
- Feito: `git init` + primeiro commit; monorepo pnpm (`apps/web` Next.js 15.5.26 + TS + Tailwind); `worker/` com uv + FastAPI (Python 3.12.14); Dependabot (npm, uv, github-actions).
- Arquivos: `pnpm-workspace.yaml`, `package.json` (raiz), `apps/web/*`, `worker/pyproject.toml`, `worker/app/main.py`, `worker/tests/test_health.py`, `.github/dependabot.yml`.
- Decisões: create-next-app instalou Next 16 por padrão; travado em 15.5.26 conforme stack do CLAUDE.md §2. Removidos AGENTS.md/CLAUDE.md que o Next 16 gera automaticamente (não fazem parte da convenção do projeto).
- Testes: `pnpm dev` sobe e `/` responde 200; `uv run pytest` no worker passa 1 teste (`/health`).
- Próximo passo: T02 Supabase (criar projeto `sentinela-mvp`, mostrar SQL da migração, aplicar após "ok", rodar advisors).
- Bloqueios: nenhum.

## 2026-09-24 16:40 — T00 Kit inicial (criado no chat do claude.ai)
- Feito: CLAUDE.md, PRODUTO.md, BASE12.json, TAREFAS.md, DECISOES.md, comandos /inicio /fim /tarefa, migração inicial do Supabase.
- Arquivos: `CLAUDE.md`, `docs/*`, `supabase/migrations/20260924000000_init.sql` (hoje `20260925142248_init.sql`, alinhada ao histórico do remoto), `supabase/tests/*`, `.claude/commands/*`, `.env.example`.
- Decisões: D01 a D10 (ver DECISOES.md).
- Testes: migração aplicada num Postgres 16 local com stubs de auth/storage; 16 testes de RLS passaram (usuário B não vê dados de A; anônimo bloqueado; cliente não altera plano nem nota; hash do token invisível; cliente não sobe relatório falso).
- Próximo passo: T01 Repositório e ferramentas.
- Bloqueios: nenhum.
