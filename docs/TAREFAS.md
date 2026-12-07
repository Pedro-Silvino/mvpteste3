# TAREFAS — Sentinela MVP

Regra: uma tarefa por vez, na ordem. Cada tarefa só está pronta quando cumpre **todos** os critérios de aceite, tem teste e foi registrada no HISTORICO.

Legenda: `[ ]` a fazer · `[~]` em andamento · `[x]` feito · `[!]` bloqueado (motivo ao lado)

---

## SPRINT DE LANÇAMENTO (montada em 07/12/2026) — vale na frente do resto do arquivo

**Meta:** empresa se cadastra, faz o diagnóstico, baixa o relatório e paga (Pix ou cartão), no domínio de produção.
**Congelado:** nada de funcionalidade nova até o lançamento. Quem faz: **[P]** Pedro · **[C]** Claude.

### Dia 0 — pedir já (têm fila de terceiros)
- [ ] **L01 [P]** Conta Asaas: sandbox e abertura da conta de produção (há análise de documentos).
- [ ] **L02 [P]** Escolher o domínio do portal e do worker; ter acesso ao DNS.
- [ ] **L03 [P]** Enviar ao advogado: Termos, Privacidade (citar Asaas e a guarda de 90 dias), contratação, cancelamento e reembolso, DPA.
- [ ] **L04 [P]** Criar conta no Resend e verificar o domínio de envio.
- [ ] **L05 [P]** Confirmar preços, R$ 39,90 do avulso e os 90 dias de guarda.
- [ ] **L06 [P]** Escolher onde roda o worker (Railway ou Fly), com 2 GB.

### Dia 1 — Banco
- [ ] **L07 [P]** Reconectar o Supabase (a ferramenta teve a senha recusada).
- [ ] **L08 [C]** Listar o que já está aplicado no `sentinela-mvp`. *Aceite:* lista conferida, ref `gcysfzzpiwospnmwkcar`.
- [ ] **L09 [C+P]** Aplicar as pendentes uma a uma, SQL mostrado e "ok" antes. **Sem** `db push`; **nunca** a `20261027`. *Aceite:* `get_advisors` sem alerta de segurança novo; tipos regenerados; testes passando.

### Dia 2 — Ajustes de código antes de publicar
- [ ] **L10 [C]** Tirar da porta MSP o que não existe (link para o cliente responder, ficha interna). *Aceite:* nenhum texto promete tela inexistente.
- [ ] **L11 [C]** Botão "Pedir cancelamento" da assinatura (gera alerta para a equipe).
- [ ] **L12 [C]** Percorrer no navegador todas as portas e o painel, no computador e a 375 px; corrigir o que quebrar. *Aceite:* prints dos fluxos.
- [ ] **L13 [C]** Auditoria de segurança do que mudou desde `304ccf5` (cobrança, service role no web, RLS). *Aceite:* sem achado crítico ou alto.
- [ ] **L14 [C]** Atualizar `DEPLOY.md` (está desatualizado: lista de migrações, service role no web, Asaas).
- [ ] **L15 [C]** `build` do web e testes web, worker e banco passando.

### Dia 3 — Publicar
- [ ] **L16 [P]** Pedir `push` e deploy (só com o seu comando).
- [ ] **L17 [C+P]** Worker no ar (imagem Docker nunca foi testada: reservar tempo). *Aceite:* `/health` ok e um PDF gerado.
- [ ] **L18 [C+P]** Portal na Vercel (`gru1`) e DNS. *Aceite:* HTTPS no domínio.
- [ ] **L19 [P]** Supabase Auth: login anônimo, URLs de retorno, proteção de senha vazada e Turnstile.
- [ ] **L20 [P]** Variáveis do Resend e e-mail de SOS.

### Dia 4 — Cobrança e teste de ponta a ponta
- [ ] **L21 [P]** Chaves do sandbox e webhook do Asaas apontando para produção.
- [ ] **L22 [C+P]** `billing_required = 'true'`. *Aceite:* não dá para ativar plano sem pagar.
- [ ] **L23 [C+P]** Pagar no sandbox: Pix anual, relatório avulso, cartão mensal, cobrança vencida e cancelamento. *Aceite:* plano muda sozinho nos cinco casos.
- [ ] **L24 [P]** Roteiro com empresa de teste: cadastro, diagnóstico, relatório, plano, documentos, evidência, coletor, SOS, celular. Coletor em Windows 10.

### Dia 5 — Lançar
- [ ] **L25 [P]** Textos jurídicos aprovados publicados (**sem isso não lança**).
- [ ] **L26 [P+C]** Chaves de produção do Asaas e **uma compra real de valor baixo**, depois estornada.
- [ ] **L27 [C]** Conferir logs (sem segredo nem dado pessoal), `get_advisors`, backup do banco e como voltar atrás.
- [ ] **L28 [P]** Liberar para 3 a 5 empresas convidadas por uma semana, antes de divulgar.

### Fica para depois do lançamento
Página do cliente por link e PDF com a marca do corretor · análise avulsa e ficha interna · rotina que apaga dados após 90 dias (fazer **antes** de a primeira conta completar 90 dias) · selo "Verificado" · página por controle · cancelamento automático · fontes oficiais da biblioteca e perguntas reais das seguradoras · PDF com a identidade nova · hash do nome da máquina com sal.

---

## Semana 1 — Diagnóstico Express vendável

- [x] **T01 Repositório e ferramentas**
  - Git, `.gitignore`, pnpm workspace, `apps/web` (Next.js 15 + TS + Tailwind), `worker/` (uv + FastAPI), Supabase CLI.
  - Aceite: `pnpm dev` abre a página inicial; `uv run pytest` passa com 1 teste vazio; Dependabot configurado.

- [x] **T02 Supabase**
  - Criar projeto `sentinela-mvp` (sa-east-1). Linkar CLI. Mostrar a migração inicial ao Pedro, aplicar após o "ok".
  - Rodar advisors de segurança e corrigir o que aparecer.
  - Pedro vira staff → movido para a T03 (depende do primeiro login).
  - Aceite: 17 tabelas com RLS ligado; advisors sem erro crítico; `supabase/tests/01_rls_test.sql` passa num Postgres local (instruções no arquivo).

- [~] **T03 Login e cadastro da empresa** — (D18: /comecar agora pede só domínio + termos) código e testes prontos (fluxo D16: diagnóstico anônimo → `/conta` com e-mail e senha); falta teste ponta a ponta (Pedro: ajustes no painel do Supabase, ver HISTORICO)
  - ~~`/entrar` com código OTP~~ → D16: `/entrar` com e-mail + senha; `/conta` salva o diagnóstico; `/esqueci-senha`.
  - `/comecar`: formulário (nome, CNPJ, domínio, setor, faixa de funcionários) + checkbox de termos + captura de `?p=CODIGO` (cookie de 30 dias). Chama `create_organization`.
  - Validação com Zod. Máscara de CNPJ.
  - Depois do primeiro login do Pedro: `update profiles set is_staff = true where id = '<id do Pedro>';` (SQL aprovado pelo Pedro).
  - Aceite: empresa criada, parceiro gravado, 3 aceites gravados, job `scan_externo` criado. Usuário B não vê a empresa de A.

- [~] **T04 Questionário Base 12** — código e testes prontos; falta Pedro testar no celular (375 px) e ponta a ponta
  - `/diagnostico`: 4 perguntas de cadastro extra + 12 perguntas, uma por tela, barra de progresso, botão "Não sei", pode voltar.
  - Perguntas vêm de `docs/BASE12.json` (copiar para `apps/web/lib/base12.json` via script, fonte única continua em `docs/`).
  - Ao fim chama `submit_assessment`.
  - Aceite: funciona no celular (375 px); respostas salvas a cada tela (sair e voltar não perde).

- [x] **T05 Worker + scan externo** — verificado no banco real em 2026-10-21 (scan_results gravado, external_score = 58)
  - FastAPI com loop que pega `jobs` pendentes (`for update skip locked`), máx. 3 tentativas.
  - `app/scans/external.py`: checagens X01–X06 do BASE12.json. Só consultas públicas. Timeout de 10 s por checagem.
  - Grava `scan_results` (module `externo`, summary, sha256 do JSON canônico) e `assessments.external_score`.
  - Aceite: testes com domínios reais conhecidos (ex.: um com DMARC reject e um sem DMARC); nenhuma varredura de porta.

- [x] **T06 Motor de nota**
  - `app/engine/scoring.py` e `mapping.py`: respostas + scans → `control_results` (scan manda mais; divergência marcada) → `score`.
  - Aceite: pytest cobre: tudo sim = 100; tudo não = 0; "não sei" = 0 e `sem_dado`; divergência detectada; pesos do JSON.

- [~] **T07 Relatório Express em PDF** — D20: PDF grátis (1 página, sem lacunas) e PDF completo (3 páginas, lacunas + como resolver); painel `/painel` com planos. Falta: Pedro aprovar a migração `20261021120000_request_plan.sql` e ver o fluxo no navegador.
  - `worker/templates/relatorio_express.html` com a identidade DataDops (CLAUDE.md §6). Playwright → PDF.
  - Salva em `reports/{org_id}/{assessment_id}/express.pdf`, grava sha256 em `reports`.
  - `/resultado`: nota, faixa, 3 maiores lacunas, botão baixar (URL assinada 5 min), botão "Quero contratar" (cria alerta para staff).
  - Aceite: PDF de 2 páginas, rodapé legal presente, abre no celular. Pedro aprova o visual.

- [~] **T08 Deploy da semana 1** — artefatos prontos (`worker/Dockerfile`, cabeçalhos de segurança, `docs/DEPLOY.md`); nada foi publicado e a imagem do worker não foi testada (sem Docker na máquina). Falta: Pedro pedir o deploy e apontar o DNS.
  - Web na Vercel, worker no Railway (ou Fly.io). Variáveis de ambiente configuradas. Domínio `app.datadops.com.br` (Pedro aponta o DNS).
  - Aceite: fluxo completo em produção com uma empresa de teste; logs sem segredo exposto.

## Semana 2 — Agente e diagnóstico completo

- [~] **T09 Tela do agente e ingestão** — código e testes prontos (`/painel/agente`, `POST /ingest` com validação rígida, limite de 10/h, token revogado recusado). Falta testar com o banco real depois da migração.
  - `/agente`: gerar token (`create_agent_token`, mostrado uma vez), revogar, instruções para a TI.
  - Worker: `POST /ingest` com header `Authorization: Bearer snt_...` → valida hash, validade, revogação; limite de tamanho (256 KB) e de frequência (10/h por token); grava `scan_results`; atualiza `last_used_at`.
  - Aceite: token revogado é recusado; payload com lista de e-mails é rejeitado pelo validador.

- [~] **T10 Agente Windows (coletor)** — `agent/sentinela-agent.ps1` roda sem admin e o `-DryRun` foi executado na máquina do Pedro; contrato com o worker coberto por teste; hash publicado no painel. Falta: envio real com um token e teste em Windows 10 (só rodou no 11).
  - `agent/sentinela-agent.ps1`: coleta C04, C05, C08, C09 (admin local), C10 sem nomes de usuário; hostname vira SHA-256; salva JSON completo numa pasta local escolhida pelo cliente; envia só o resumo + hash.
  - Script assinado ou com hash publicado no portal. README para a TI em linguagem simples.
  - Aceite: roda sem admin (o que não der, marca `sem_dado`); roda em Windows 10 e 11.

- [~] **T11 Importação Maester (M365)** — o worker já aceita e mapeia o resumo do M365 (C03 e C09, sem nomes). A coleta com o Maester ainda não está no coletor: a TI roda o Maester e fala com a equipe.
  - Agente roda Maester (se a TI marcar M365) e extrai só: % usuários com MFA, admins com MFA, nº de admins globais.
  - Aceite: resumo sem nomes; mapeado para C03 e C09.

- [~] **T12 Diagnóstico completo** — o worker junta respostas + coletor (scan manda mais, divergência marcada), gera o PDF completo e o painel mostra fonte e divergência. Falta teste com dados reais e a tabela "relação com o questionário da seguradora" (BASE12 tem os números, ainda não entrou no PDF).
  - Ao receber dados do agente, worker cria avaliação `completo` (copia respostas da última Express), recalcula e gera PDF completo (PRODUTO.md §8).
  - `/painel` e `/controle/[id]` mostram status, fonte, data e hash curto.
  - Aceite: divergência aparece no relatório; tabela "relação com questionário da seguradora" usa só os números das perguntas.

## Semana 3 — Correção e contratação

- [~] **T13 Checklist e fichas** — `/painel/riscos` lista as lacunas com a ficha "como resolver" (planos pagos). Falta a visão com os 12 controles juntos e a página `/controle/[id]`.
- [~] **T14 Documentos** — worker gera Política, Plano de incidente e Designação (modelos-base marcados [REVISÃO JURÍDICA]); painel pede, baixa e aprova. Falta: migração aplicada e os textos finais do Pedro/advogado.
- [~] **T15 Upload de evidência** — `/painel/evidencias`: envio direto ao bucket; o **worker** confere tipo real, tamanho e calcula o SHA-256 (D27), mostra "em verificação"/"recusado". Só plano pago (barrado no banco). Falta: migração aplicada e rotina para apagar arquivos órfãos.
- [~] **T16 Staff** — `/staff` (alertas, empresas) e `/staff/org/[id]` (ativar plano, revisar controle, resolver alerta). Falta: o selo "Verificado" (hoje a revisão só muda o status do controle) e migração aplicada.
- [!] **T17 Contratação** — depende de preços (Pedro). Até lá: "Quero este plano" gera pedido para a equipe, que ativa o plano em `/staff`. Depois: Asaas.

## Semana 4 — Permanência

- [~] **T18 Execução mensal** — agendador no worker cria a verificação mensal (30 dias) para planos pagos. A tarefa agendada do Windows no coletor ainda não existe.
- [~] **T19 Comparação e alertas** — `diff.py` compara com o mês anterior (só piora comprovada), cria alertas e e-mail via Resend (desligado sem chave). Falta teste com o banco real.
- [~] **T20 Relatório mensal** — PDF de 1 página pronto e testado; aparece no histórico de relatórios do painel.
- [~] **T21 SOS** — `/painel/sos` abre incidente (até 3/h), gera alerta crítico, manda e-mail para `STAFF_ALERT_EMAIL` (D29) e mostra os primeiros passos e o plano de incidente aprovado. Falta: migração aplicada e chave do Resend.
- [~] **T22 Revisão de segurança final** — rodada 1 em `docs/SEGURANCA.md`; rodada 2 (auditoria completa, 37 achados, 29 corrigidos) em `docs/audit/`. Falta repetir depois do deploy (advisors, ambiente real).
- [~] **T23 Programa de corretores** — cadastro (`/corretores`, `/corretor/cadastro`, `/corretor/novo`), painel `/corretor` e detalhe do cliente, consentimento no `/comecar` e em `/painel/empresa`, prontidão para ciberseguro no painel do cliente e do corretor, `/staff` ativa/desativa corretora (D30–D32). Migração local `20261026000000_partners.sql` (NÃO aplicada). Falta: migração aplicada, teste ponta a ponta no Supabase real, e-mail de confirmação ligado.

---

## Pendências do Pedro (não bloqueiam a semana 1)
- [ ] Textos finais: termos de uso, aviso de privacidade, rodapé legal (advogado).
- [ ] Modelos de documentos (Política, Plano de incidente, Designação).
- [ ] Preços dos planos.
- [ ] Logo em SVG.
- [ ] DNS de `app.datadops.com.br`.

---

## Lançamento comercial (pós-MVP)
> A lista completa, com prioridade, dono e esforço, está em `docs/PENDENCIAS-LANCAMENTO.md` (27 itens). Estado de cada otimização: `docs/OTIMIZACOES.md`.
- [ ] Aplicar as migrações `20261109*` no remoto (com o ok do Pedro) e regenerar os tipos.
- [ ] Política comercial e texto jurídico da contratação (cancelamento, reembolso, fidelidade).
- [ ] Cobrança (Asaas): assinatura, webhook, atraso e suspensão, split de corretores.
- [ ] Exclusão e exportação de dados do titular (LGPD).
- [ ] Monitoramento e alertas; CI com testes web, worker e banco.
- [ ] Staging (Docker ou projeto Supabase) para o E2E e a carga de verdade; primeiro deploy.

---

## Próxima fase: canal e crescimento (E0 a E5)
> Plano completo em `docs/PLANO-PROXIMA-FASE.md`; decisões D49 a D58 em `docs/DECISOES.md`. Cada tarefa só está pronta com teste, registro no HISTORICO e, se tiver migração, o "ok" do Pedro antes de aplicar.

- [~] **E0 Biblioteca de referência** (D55, D56) — estrutura, teste de citação, `cite()` e spec do Plano de incidente prontos; **faltam os arquivos oficiais** (download negado nesta sessão): ver INDEX.md
  - `docs/referencias/` com INDEX, uma pasta por fonte, licença por fonte e `mapeamento.csv`; gerador de documentos sem fonte escreve "não está na biblioteca".
  - Ordem: Plano de incidente, Política, Designação. Termos, Privacidade e DPA só no pago, após revisão jurídica.
  - Aceite: pytest confere que cada linha do CSV aponta para arquivo e localizador existentes, que nenhuma citação dos modelos fica sem fonte e que nada marcado "só identificadores" traz texto copiado.
  - `[!]` depende do Pedro: autorizar a coleta dos textos oficiais e enviar a lista das 5 perguntas da Kovr.
- [~] **E1 Perfis e páginas por destino** (D49) — pronto e testado; falta o Pedro aprovar os textos e aplicar a migração `20261110000000` no remoto
  - Arquivo de perfis (empresa direta, cliente de corretor, corretor, MSP) validado por Zod; página e textos por destino; padrão seguro = versão atual.
  - Aceite: perfil inválido devolve a página de hoje; perguntas e nota idênticas em todos os perfis; sem palavra proibida (§5); heurística de acessibilidade verde.
  - `[!]` depende do Pedro: aprovar os textos de cada destino.
- [~] **E2 Limites e análise de cliente** (D50, D51, D52, D59, D60) — banco e telas de configuração e limites prontos e testados; faltam a página do link do cliente, o PDF com marca e fechar `create_organization` (ver D60)
  - Limites por plano no banco (Grátis 1/1; Simples 10 por mês e 10; Médio 50 e 50; PRO sob consulta), contagem idempotente por cliente e mês; análise preenchida pelo parceiro ou por link; relatório do cliente (marca do parceiro) e ficha interna; teste grátis de 3 meses preso a CNPJ + e-mail verificado, com prazo e renovação configuráveis.
  - Aceite: testes SQL de limite, idempotência, concorrência e RLS (cliente nunca lê a ficha interna); token de link só com hash, com validade e revogação.
  - `[!]` depende do Pedro: aprovar o SQL; confirmar se o teste grátis renova; ligar confirmação de e-mail e coletar CNPJ (mexe em autenticação); mês calendário ou 30 dias.
- [~] **E3 Cliente monitorado e relatório mensal** (D53) — banco, worker e telas prontos e testados; falta e-mail transacional configurado, texto da autorização revisado pelo jurídico e aplicar a migração `20261110000200`
  - Cota Simples 5 e Médio 25 (extra R$ 39 só registrado); relatório mensal automático; alerta só quando algo muda; autorização do cliente registrada; e-mail com opção de parar; teste grátis não vira monitoramento.
  - Aceite: sem autorização não monitora; acima da cota registra o extra; sem mudança não alerta; link de parar interrompe; só consultas públicas.
  - `[!]` depende do Pedro: e-mail transacional configurado e texto da autorização revisado pelo jurídico.
- [~] **E4 Kit de venda e extrato de indicações** (D54, D57, D58) — kit, extrato em CSV e topo do dossiê prontos e testados; faltam as 5 perguntas reais (hoje marcador de posição), o parecer sobre a SUSEP, os percentuais finais e aplicar a migração `20261110000300`
  - Kit por perfil com escopo honesto das 6 verificações; topo do dossiê com as 5 perguntas da Kovr; extrato de indicações em CSV para pagar a comissão sobre serviços (~20%) à mão. Nada de comissão de apólice.
  - Aceite: CSV confere centavo a centavo; parceiro só vê os próprios indicados; texto sem palavra proibida nem "varredura completa".
  - `[!]` depende do Pedro: lista das 5 perguntas, tabela de atacado (55% a 65%), percentual de comissão e parecer do advogado sobre a SUSEP.
- [~] **E5 Medição por origem** — funil por origem pronto e testado (migração `20261110000400`, painel `/staff/medicao`); falta aplicar no remoto e você decidir sobre aviso de cookies (hoje não há cookie novo)
  - Origem (parceiro, perfil, campanha) e funil agregado em `/staff`, sem dado pessoal.
  - Aceite: nenhuma linha guarda e-mail, IP ou nome; origem desconhecida vira "direto"; só a equipe lê.
  - `[!]` depende do Pedro: definir origens e eventos; decidir sobre aviso de cookies.

## Pendências que dependem do Pedro (não dá para avançar sem uma decisão ou uma conta)
- [!] PDF por impressão do navegador no plano grátis (cópia para leitura, sem hash): aceitar ou não.
- [!] SOS curto no WhatsApp (só aviso e link do portal): aceitar ou não.
- [!] Turnstile: criar o site na Cloudflare e ligar o captcha no Supabase Auth, nessa ordem (`DEPLOY.md`).
- [!] Staging: Docker local ou projeto Supabase separado.
- [!] Onde rodar o worker (Railway ou Fly) e com quantos GB.
- [!] Aprovar e aplicar as migrações `20261109*` (5 arquivos) no remoto, uma por vez, e regenerar os tipos.
- [!] Textos jurídicos finais (Termos, Privacidade, DPA, contratação, autorização de monitoramento).
- [!] O teste grátis renova a cada 3 meses? (D52)
- [!] Lista das 5 perguntas da Kovr e parecer da SUSEP.
- [!] Política comercial: cancelamento, reembolso, fidelidade, preço do PRO e da auditoria.

---

## Dívidas (recomendações médias/baixas do auditor-seguranca)
> Preenchido pela skill `/proxima-issue` quando o auditor aprova uma tarefa mas aponta melhorias não bloqueantes.
- 
