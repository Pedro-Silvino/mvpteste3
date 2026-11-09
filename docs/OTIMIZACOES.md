# OTIMIZAÇÕES — auditoria de front, banco, testes, segurança e escala

Data: 2026-11-08 · Branch: `release/prova-cyber-v1` · Rodada **somente leitura**: nenhum código de produto foi alterado, nenhuma migração rodou, nada foi enviado ao GitHub.

Escala usada: **Prioridade** alta/média/baixa · **Esforço** P (até meio dia), M (1–2 dias), G (3+ dias) · **Risco** de a mudança quebrar algo.

---

## Estado da implementação (reconferido em 2026-11-09, depois dos commits)

Tudo que dava para fazer sem o remoto, sem conta externa e sem decisão de produto **foi implementado com teste primeiro e commitado na branch** (nada enviado ao GitHub, nenhuma migração aplicada no `sentinela-mvp`).

| Item | Estado | Prova |
|---|---|---|
| A1 painel em paralelo | **Feito** (`resolveOrg` + `getPainel`) | `org-resolve.test.ts` (consultas simultâneas, 1 chamada de parceria) |
| A2 esqueleto de carregamento | **Feito** (`app/loading.tsx`, na raiz para cobrir o layout do painel) | `loading-state.test.ts` |
| A3 `supabase-js` fora das telas de login | Não feito: mexe em autenticação e exige redesenho do fluxo | — |
| A4 `getClaims` no middleware | Não feito: troca de garantia de segurança (revogação), depende de confirmar as chaves de assinatura do projeto | — |
| A5 carregar o SOS sob demanda | Não feito (ganho pequeno) | — |
| B1 skip link | **Feito** em todas as páginas | `a11y-structure.test.ts` + ao vivo: 1º Tab foca o link e o Enter leva a `#conteudo` nas 7 páginas públicas |
| B2 alvos de toque | **Feito** (`.tap`, checkbox maior) | idem; ao vivo: `/entrar`, `/corretores`, `/termos`, `/esqueci-senha` sem problemas |
| B3 contador do SOS | **Feito** (`role="status"`, número só visual). A decisão de produto sobre o teclado pular a leitura de 5 s continua com você | `a11y-structure.test.ts` |
| B4 movimento reduzido | **Feito** (CSS global) | `a11y-structure.test.ts` |
| B5 foco nos diálogos | **Feito** (`useFocusTrap` no tutorial e no SOS; devolve o foco ao fechar) | `focus-trap.test.ts` (função pura). O comportamento no navegador logado ainda precisa do seu teste |
| B6 textos < 12 px | **Feito** | `focus-trap.test.ts` varre o `app/` |
| C1 senha vazada | **Sua ação** no painel do Supabase | — |
| C2 índices das FKs | **Escrito** (`20261109000100_fk_indexes.sql`), não aplicado | `07_queue_test.sql` Q09 |
| C3 helpers em schema privado | Não feito: toca todas as policies; precisa de janela própria | — |
| C4 limite em `partner_name_by_code` | **Descartado de propósito**: a chamada vem do servidor do Next (um IP só), então o limite por IP travaria todos e um limite global viraria alavanca de negação de serviço contra links de corretores | — |
| C5 anônimo fora das tabelas internas | Não feito: baixo impacto, muda muitas policies | — |
| D1 E2E versionado | Proposta em `docs/propostas/`; precisa de Docker ou projeto de staging para rodar | — |
| E1 IP atrás de vários proxies | **Feito** (`TRUSTED_PROXY_COUNT`) | `test_client_address.py` (11 casos) |
| E2 SOS sem respostas no WhatsApp | **Aguarda sua decisão** | — |
| F1 PDF por impressão | **Aguarda sua decisão** (hash do §4.5) | — |
| F2 fila paralela | **Feito** (threads + semáforo de PDF + `claim_next_job`) | `test_queue_concurrency.py` e `07_queue_test.sql`: **12 sessões disputando 40 jobs entregaram 40 distintos** |
| F3 limite e agendador no banco | **Feito** (`rate_limit_hit`, `schedule_monthly`, `pg_cron` guardado) | `08_rate_limit_monthly_test.sql`: **12 sessões x 5 chamadas com limite 30 liberaram exatamente 30**; **6 sessões simultâneas criaram 1 verificação mensal** |
| F4 Turnstile | **Feito e desligado** (liga com `NEXT_PUBLIC_TURNSTILE_SITE_KEY`) | `turnstile.test.ts`, `comecar-captcha.test.ts`, `turnstile-wiring.test.ts` |
| UX tela de geração do relatório | **Feito** (4 fases, 13 verificações explicadas, barra que segura em 95%, dicas; o painel só abre com o relatório pronto e a animação concluída) | `processing.test.ts`, `processing-screen.test.ts` (lógica de tempo e primeiro quadro). **Animação no navegador: não verificada** |
| UX aba de planos com preço e contratação | **Feito no código** (preço do banco, mensal/anual, faixa de funcionários, "Contratar agora"); **depende da migração `...000400` no remoto** | `pricing.test.ts`, `plan-cards.test.ts`, `subscribe-action.test.ts` e 36 testes SQL. Sem a migração a tela cai para "Proposta sob medida" |

**Verificado agora (números medidos nesta rodada, na árvore de trabalho, sem alterar código):**
- Web: **43 arquivos e 296 testes passando**, `typecheck` e `lint` sem avisos. O `build` de produção passou na última mudança de código (aba de planos); **não foi rodado de novo** nesta rodada de documentação.
- Worker: **239 testes passando**.
- Banco local (Postgres 17 local, sem Docker): **308 testes SQL nomeados passando** (66 + 51 + 48 + 41 + 25 + 7 + 9 + 25 + 36), **0 falhas**, mais **3 verificações de concorrência** reais: 12 sessões disputando 40 jobs entregaram 40 distintos; o limite de 30 liberou exatamente 30 de 60 chamadas; 6 sessões simultâneas criaram 1 verificação mensal.
- Git: branch `release/prova-cyber-v1`, 9 commits desta rodada acima de `806acb1`, **nenhum enviado ao GitHub** (o último commit conhecido no remoto é de 26/10).

**NÃO verificado (sem ambiente ou sem a ação do Pedro):**
- As migrações `20261109*` **não estão aplicadas no remoto**: nada do que depende delas foi provado lá (fila por RPC, limite no banco, índices, preços e contratação).
- O ramo `cron.schedule` da migração `...000300` (o Postgres local não tem `pg_cron`).
- O widget do Turnstile no navegador e o captcha ligado no Supabase Auth.
- A tela de geração animada rodando no navegador, e a contratação de ponta a ponta.
- O ganho real de vazão com 2 ou 3 threads e Chromium de verdade (os testes usam bancos e PDFs falsos para provar a lógica); a meta de 600 a 800 diagnósticos por hora segue como hipótese.
- `TRUSTED_PROXY_COUNT` com proxies reais; a imagem Docker do worker (nunca construída).
- O foco dos diálogos (tutorial e SOS) no navegador logado e em celular real (Safari e Android).

**O que só você pode fazer para ligar:** (1) aplicar as 4 migrações `20261109*` (mostro o SQL antes); (2) depois ligar `WORKER_CLAIM_RPC=1`, `RATE_LIMIT_BACKEND=db` e `SCHEDULER_IN_WORKER=0`; (3) criar o site Turnstile, ligar o captcha no Auth e preencher a chave pública (ordem em `DEPLOY.md`); (4) ligar "Leaked password protection"; (5) decidir F1 e E2.

**Não testado de verdade (sem ambiente):** o ramo `cron.schedule` da migração `20261109000300` (o Postgres local não tem `pg_cron`; ele só emite um aviso), o widget do Turnstile no navegador (precisa da chave), e o ganho real de vazão do worker com 2 ou 3 threads (precisa de staging; a meta de ≈ 600–800 diagnósticos por hora continua sendo hipótese).

---

## 0. Skills: o que foi instalado e o que ficou de fora

Não consegui rodar `/plugin ...` nem `npx skills add` (são comandos interativos). Fiz a instalação equivalente **copiando os arquivos para `.claude/skills/` do projeto**, depois de ler SKILL.md, hooks e scripts de cada repositório. Nada foi commitado (a pasta é rastreada pelo git: revise antes de commitar).

| Skill | Situação | Observação de segurança |
|---|---|---|
| vercel-react-best-practices, vercel-composition-patterns | Instaladas | Só texto. |
| web-design-guidelines | Instalada, **com ajuste** | A skill original busca as regras em `raw.githubusercontent.com` a cada uso (instrução remota e mutável). Fixei uma cópia revisada em `guidelines.md` e tirei a busca na rede. |
| supabase-postgres-best-practices | Instalada | Só texto. |
| webapp-testing (Anthropic) | Instalada | `scripts/with_server.py` usa `shell=True` para subir o servidor com o comando que você passar: usar só com comandos locais seus. |
| differential-review, audit-context-building, agentic-actions-auditor (Trail of Bits) | Instaladas | Só texto, sem hooks. `allowed-tools` pede Bash/Write, já coberto pelas suas permissões. |
| Superpowers | **Subconjunto**: writing-plans, test-driven-development, systematic-debugging, requesting/receiving-code-review, verification-before-completion, executing-plans, dispatching-parallel-agents | **Sem** o hook de SessionStart (injeta "invoque skill antes de qualquer resposta, inclusive perguntas", o que brigaria com o `/inicio` e o §0 do CLAUDE.md) e **sem** o servidor de brainstorming (carrega imagem externa, tem flag de telemetria). |
| find-skills | Instalada copiando só o SKILL.md | A CLI `npx skills` envia telemetria anônima; se usar, rode com `DISABLE_TELEMETRY=1`. |
| **Impeccable** | **NÃO instalada** | Os hooks rodam um lançador a **cada edição e a cada parada**; na primeira vez ele baixa um binário do GitHub Releases e o executa. O checksum vem do mesmo repositório que o binário, então não protege contra o próprio repositório comprometido. Pela sua regra (rede + execução), não instalei. Se quiser, instalo só os arquivos de referência de design, sem hooks. |

Sobreposição: nenhuma skill sua (dev-engineer, senior-frontend, elite-frontend) foi substituída. `web-design-guidelines` cobre parte do que `elite-frontend` e `senior-frontend` já fazem.

**Limites desta auditoria (para você pesar os achados):**
- O "audit/critique" do Impeccable **não rodou** (não instalei). Usei a diretriz da Vercel, a regra de texto do CLAUDE.md §5 e heurísticas de acessibilidade.
- Telas logadas (`/diagnostico`, `/executivo`, `/painel/planos`, tutorial, menu) foram analisadas **só pelo código**, porque você pediu para não rodar contra o banco remoto. As páginas públicas foram testadas ao vivo em 375 px e 1280 px.
- Não rodei `EXPLAIN` nem teste de volume (o banco tem menos de 1 MB).
- O diff da branch tem 242 arquivos e +13 mil linhas: revisei por **amostragem dirigida** nas superfícies de ataque, não linha a linha.

---

## 1. Achados por área

### (a) Performance do front (`apps/web`)

Medido no `pnpm build`: First Load JS de **102 a 108 kB** nas telas-chave (`/comecar` 107, `/diagnostico` 108, `/executivo` 106, `/painel` 106). Fontes por `next/font`, nenhuma `<img>`, `getPainel` com `React.cache`. Base boa.

| # | Achado | Prio | Esforço | Risco | Teste que prova a correção |
|---|---|---|---|---|---|
| A1 | **Waterfall em `getPainel`** ([painel-data.ts](../apps/web/lib/painel-data.ts)): `getUser` → memberships → `isPartnerUser` → org → assessment → "completo" → `Promise.all` de 9 consultas → `isPartnerUser` **de novo**. Cerca de 7 viagens ao banco em série antes de pintar. Org, assessment, completo e partner podem ir em paralelo depois do `orgId`, e o resultado de `isPartnerUser` já calculado em `currentOrgId` deve ser reaproveitado. | Alta | P | Baixo | Vitest com cliente Supabase falso que conta chamadas: afirmar que `getPainel` faz no máximo 3 rodadas sequenciais e 1 consulta a `partner_members`. |
| A2 | **Sem `loading.tsx` nem `Suspense`** em nenhuma rota: `/painel/*` e `/executivo` ficam em branco até tudo carregar. | Alta | P | Baixo | Playwright com atraso artificial na rota: o esqueleto aparece antes dos dados. |
| A3 | **`supabase-js` no navegador** em `/conta`, `/entrar`, `/corretor/cadastro`, `/esqueci-senha`, `/redefinir-senha`, `/painel/cofre`: First Load de 199–202 kB (+95 kB). Pesa em celular com rede fraca. `/comecar` já faz o equivalente por Server Action. | Média | M | Médio (mexe em autenticação: exige seu ok, CLAUDE.md §7) | Script pós-build que falha se First Load dessas rotas passar de 140 kB + E2E de login/cadastro/reset. |
| A4 | **Duas validações de sessão por navegação**: `getUser()` no middleware e de novo na página. Se o projeto usar chaves de assinatura assimétricas, `getClaims()` valida o JWT localmente, sem rede. Manter `getUser()` nas ações sensíveis (revogação imediata). | Média | P | Médio (segurança) | Teste do middleware: sessão válida não faz chamada de rede ao Auth; sessão revogada continua barrada nas Server Actions. |
| A5 | `/painel/sos` com 138 kB: `sos-flow.tsx` (18 KB) carrega junto com a página. Carregar o diálogo sob demanda (`next/dynamic`). | Baixa | P | Baixo | Build: First Load de `/painel/sos` cai abaixo de 115 kB. |

### (b) Acessibilidade e UX

**Ao vivo, em 375 px e desktop, nas 7 páginas públicas:** sem scroll horizontal, todos os campos com label, um único `h1`, `lang` correto, foco visível (contorno de 2 px), erros com `role="alert"` (24 arquivos), tokens de contraste AA documentados, `motion-safe` no tutorial. Diálogos do tutorial e do SOS têm `role="dialog"`, `aria-modal` e o tutorial fecha com Esc.

| # | Achado | Prio | Esforço | Risco | Teste |
|---|---|---|---|---|---|
| B1 | **Sem skip link** ("Pular para o conteúdo") em nenhuma página. | Média | P | Baixo | Playwright: primeiro Tab foca o link; Enter move o foco para `<main>`. |
| B2 | **Alvos de toque pequenos**: checkbox dos termos em `/comecar` com 13×16 px; links de texto com 18–24 px de altura ("Entrar" 74×38, "Já tenho conta" 95×20, "Esqueci minha senha" 132×18). | Média | P | Baixo | A heurística do E2E proposto (item d) passa a exigir ≥ 24×24 px (WCAG 2.2) e ≥ 44 px nos botões principais. |
| B3 | **Contador de 5 s do SOS**: `aria-label` em `div` sem `role` (leitor de tela ignora). Os botões de serviço continuam focáveis com `aria-disabled` no contêiner, então teclado e leitor de tela pulam a leitura obrigatória (decisão de produto: é intencional?). | Média | P | Baixo | Teste de componente: o contador tem `role="status"` e, enquanto `!ready`, os botões estão `disabled`. |
| B4 | **Sem `prefers-reduced-motion` global**: só o tutorial respeita; o resto (transições, animações do SOS) não. | Baixa | P | Baixo | Playwright com `reducedMotion: "reduce"`: nenhuma animação ativa no SOS. |
| B5 | **Foco nos diálogos**: o tutorial move o foco ao abrir, mas não vi armadilha de foco nem devolução do foco ao fechar (tutorial e SOS). Confirmar no navegador logado. | Média | P | Baixo | Playwright: Tab dentro do diálogo não sai dele; ao fechar, o foco volta ao botão que abriu. |
| B6 | 12 ocorrências de `text-[10px]` e `text-[11px]` em rótulos. | Baixa | P | Baixo | Heurística "texto < 12 px" do E2E zerada. |

### (c) Banco (`supabase/migrations` + advisors do `sentinela-mvp`)

**Conferido no catálogo, em produção:** 25 tabelas, todas com RLS; **nenhuma** policy sem `(select auth.uid())`; **nenhuma** função `SECURITY DEFINER` sem `search_path`; nenhuma policy para `anon` ou `public`. A RLS está no padrão.

| # | Achado | Prio | Esforço | Risco | Teste |
|---|---|---|---|---|---|
| C1 | **Ligar "Leaked password protection"** no painel Auth (aviso do advisor). Um clique, ação sua. | Alta | P | Nenhum | `get_advisors(security)` deixa de listar `auth_leaked_password_protection`. |
| C2 | **27 chaves estrangeiras sem índice.** Importantes: `jobs.org_id`, `jobs.assessment_id`, `documents.org_id`, `incidents.org_id`, `agent_tokens.org_id`, `reports.assessment_id`, `scan_results.assessment_id`, `partner_shares.partner_id`, `control_results.control_id`, `evidence.control_id`. As de auditoria (`created_by`, `*_by`) são de baixa urgência. Hoje não dói (banco < 1 MB), mas `ON DELETE CASCADE` de uma empresa varre essas tabelas inteiras. | Média | P | Baixo (migração: exige seu ok) | pgTAP `has_index` para cada uma + advisor `unindexed_foreign_keys` cai de 27 para as de auditoria. |
| C3 | **41 funções `SECURITY DEFINER` executáveis por `authenticated`** e 3 por `anon` (`partner_name_by_code`, `vendor_get_assessment`, `vendor_submit_assessment`). As de negócio validam permissão por dentro e são a API do app (esperado). Os **helpers** (`is_staff`, `has_role`, `is_member`, `org_is_paid`…) também ficam chamáveis por RPC: mover para um schema não exposto, como a Supabase recomenda. | Média | M | Médio (as policies dependem deles) | Os testes de RLS atuais (`supabase/tests`) continuam passando + teste novo: `authenticated` não consegue `rpc('is_staff')`. |
| C4 | **`partner_name_by_code` aberto a anônimo, sem limite**: dá para tentar códigos de corretora em volume e descobrir nomes. | Média | M | Baixo | pgTAP: após N chamadas na janela, a função devolve vazio (usa o limitador do item F3). |
| C5 | 21 avisos "Anonymous Access Policies": as policies são `TO authenticated`, que inclui sessão anônima. É por desenho (diagnóstico anônimo, D16), mas tabelas só de equipe ou corretor (`partners`, `partner_members`, `audit_log`, `agent_tokens`, `org_notification_targets`, `vendor_*`) deveriam exigir `is_anonymous = false`. Hoje o anônimo recebe lista vazia, então o impacto é baixo. | Baixa | M | Baixo | pgTAP: sessão com JWT anônimo lê 0 linhas dessas tabelas. |
| C6 | 3 índices "não usados" (`evidence_vault` hash, 2 de `vendor_*`): tabelas novas, sem tráfego. **Não remover** ainda. | Baixa | — | — | Reavaliar com `pg_stat_user_indexes` após 30 dias de uso. |
| C7 | **Conexões**: web e worker falam com o banco por HTTP (PostgREST), sem conexão Postgres direta. Não há risco de esgotar conexões. O limite real é o do plano do Supabase (requisições e taxa de login anônimo por IP): **verificar no painel Auth o limite de logins anônimos por hora por IP**, que pode barrar escritórios atrás de um único IP. | Média | P | Nenhum | Teste de carga em staging com 50 sessões anônimas do mesmo IP. |
| C8 | `pg_stat_statements` já está ativo: medir as consultas mais lentas depois das primeiras semanas de tráfego, antes de criar mais índices. | Baixa | P | Nenhum | Consulta mensal documentada no runbook. |

### (d) Testes: E2E versionado

Proposta pronta em [docs/propostas/e2e_fluxo_completo.py](propostas/e2e_fluxo_completo.py) (não executa sozinha; fica fora de qualquer pasta de testes). Cobre: 7 páginas públicas e 8 do painel grátis em 375 px e desktop, cadastro anônimo, diagnóstico, relatório executivo, PDF grátis, criação de conta, `/staff` = 404 para cliente, pedido de plano, aprovação pelo staff e abertura dos recursos pagos. Em todas as páginas: erro 5xx, texto proibido do CLAUDE.md §5 e acessibilidade básica (nome, label, `h1`, `lang`, scroll horizontal).

- Usa o Playwright que o worker **já fixa** (1.49.1): zero dependência nova.
- **Trava de segurança**: não roda sem `E2E_CONFIRM_DISPOSABLE_DB=1`; só para banco local ou de staging. Conta de staff vem de variáveis de ambiente.
- Para checagem completa de acessibilidade, o próximo passo é o `axe-core` (pacote novo com versão fixa): **preciso do seu ok** (CLAUDE.md §7).
- Prerrequisito: Docker Desktop (Supabase local) ou um projeto Supabase de staging. Sem isso o E2E não pode rodar com segurança.

| # | Achado | Prio | Esforço | Risco | Teste |
|---|---|---|---|---|---|
| D1 | Não há E2E versionado nem CI. O fluxo inteiro só é provado à mão. | Alta | M (staging + arquivo) | Baixo | O próprio arquivo, rodando verde em CI antes de cada release. |

### (e) Segurança: diff da branch contra a base

A base local é **`master`**, não `main` (o CLAUDE.md fala em `main`). Alinhar antes de abrir PR ou criar workflows, senão `branches: [main]` nunca dispara.

Escopo: 35 commits, 242 arquivos, +13.150 / −745 (138 em `apps/web`, 20 em `worker/app`, 8 migrações). Não há `.github/workflows` ainda; só `dependabot.yml`.

**Pontos bons confirmados:** nenhuma service role no web; callback de login usa `safeNextPath` (sem redirecionamento aberto); rotas `api/*` exigem `getUser`, validam com Zod e limitam o corpo; upload de fornecedor valida tipo por assinatura do arquivo, tamanho (10 MB) e no máximo 20 arquivos, com token guardado só como hash e resposta igual para inexistente, expirado ou revogado; `/tprm/reassess` exige Bearer de 24+ caracteres com `compare_digest`; CORS do worker só aceita `APP_ORIGIN`; a chave do CallMeBot não vai para o log; nenhum segredo no diff (só nomes de variáveis vazias no `.env.example`).

| # | Achado | Prio | Esforço | Risco | Teste |
|---|---|---|---|---|---|
| E1 | **Limite por IP usa o último valor de `X-Forwarded-For`** ([ingest.py](../worker/app/ingest.py), também usada pelo upload de fornecedor em `tprm/api.py`). Atrás de **dois** proxies (por exemplo Cloudflare + Railway), o último valor é o IP do proxy: todos os clientes dividem o mesmo contador, e 10 tentativas com token inválido de um atacante **bloqueiam todos os coletores e fornecedores**. Sem proxy confiável, o cabeçalho é forjável. | Alta | P | Baixo | pytest: `_client_address` com `TRUSTED_PROXIES=1` e `=2` sobre cabeçalhos forjados e reais; um IP bloqueado não bloqueia outro. |
| E2 | **SOS envia a mensagem completa (com respostas do questionário) a um gateway de terceiros** (CallMeBot ou Z-API). Esse fornecedor passa a tratar dado da empresa sem contrato de operador (LGPD art. 39) e vai contra o CLAUDE.md §4.4 (minimizar dados). Alternativa: mandar só "SOS de <domínio>, chamado 1ab12…, abra /staff" e deixar o detalhe dentro do portal autenticado. É decisão sua (D4x). | Média | P | Baixo | pytest: o texto enviado ao provedor não contém respostas nem dado pessoal; contém o link e o código do chamado. |
| E3 | Limitadores em memória (ingest, fornecedor): somem a cada deploy e dividem errado com 2 instâncias. Resolvido pelo item F3. | Média | M | Médio | Ver F3. |
| E4 | **`20261027_prova_cyber_commercial.sql`** e as 5 mudanças em `base12.json`/`questionnaire.ts` estão **sem commit** na branch. A migração tem preço e usa o plano antigo: manter fora do lançamento. | Média | P | Baixo | `base12-sync.test.ts` (já escrito) passando antes de qualquer commit. |
| E5 | `.claude/skills/` agora tem 17 pastas novas de terceiros, sem commit. Revisar antes de commitar (principalmente `webapp-testing/scripts/with_server.py`). | Baixa | P | Baixo | `git diff --stat` revisado por você. |

**Checklist para auditar os workflows do GitHub Actions antes de criá-los** (baseado nos 9 vetores do `agentic-actions-auditor` e em prática geral):
1. `permissions: contents: read` no topo; ampliar só por job e só o necessário. Nunca `write-all`.
2. Testes em `pull_request`. **Não** usar `pull_request_target` com checkout do código do PR (vetor D).
3. Nenhuma `${{ github.event.* }}` (título, corpo, branch) dentro de `run:` (vetor B); passar por `env:` e citar entre aspas (vetores A e F).
4. Actions fixadas por **SHA do commit**; adicionar o ecossistema `github-actions` ao Dependabot.
5. Segredos: service role e chaves **nunca** em job disparado por PR de fork; deploy só em `environment` protegido com aprovação; preferir OIDC a tokens longos.
6. Se algum workflow usar agente de IA (Claude Code Action etc.): sem `--dangerously-skip-permissions`, sem `Bash(*)` e sem lista de usuários `*` (vetores H e I); não alimentar o agente com texto de issue ou PR sem filtro (A, C, E); nunca executar a saída do agente (G).
7. `timeout-minutes`, `concurrency` com `cancel-in-progress`, sem upload de `.env` como artefato, cuidado com cache compartilhado entre branches.
8. `CODEOWNERS` para `.github/`, `supabase/migrations/` e `middleware.ts`; proteção de branch exigindo revisão. **O branch padrão tem de ser o mesmo nome usado nos gatilhos** (`master` ou `main`).
9. Jobs sugeridos: web (`pnpm test`, `lint`, `typecheck`, `build`), worker (`uv run pytest`), banco (`supabase start` + `supabase/tests/run_local.sh`), E2E (staging).
10. Antes do merge: rodar a skill `agentic-actions-auditor` nos arquivos novos e, se aprovar, um analisador estático de workflows com versão fixa (**ferramenta nova: pedir ok**).

### (f) Escala: plano com testes primeiro

Estado medido: o worker tem **uma** fila serial, cerca de **13 s por diagnóstico** (≈ 270/hora); com 200 pessoas terminando juntas, a última espera cerca de 40 min. O Chromium pede ≈ 512 MB por PDF. Detalhes de cada plano abaixo; ordem de execução recomendada: **F4 → F3 → F2 → F1** (cada um libera o próximo).

**F1. PDF por impressão do navegador em vez do worker** · Prio alta · Esforço M · Risco médio
- Conflito a decidir antes de codar: o CLAUDE.md §4.5 exige SHA-256 em **todo relatório gerado**. Um PDF impresso no navegador não passa pelo servidor e não tem hash nem registro.
- Proposta em duas trilhas: (1) `/executivo/imprimir` com CSS de impressão (A4, rodapé jurídico obrigatório) para "Salvar como PDF": rotulado como **cópia para leitura**, sem selo; (2) o PDF **oficial com hash** continua no worker, em segundo plano, só sob demanda ou em plano pago. O diagnóstico grátis deixa de ocupar a fila.
- Testes primeiro: (a) pytest: o envio do diagnóstico grátis não enfileira o job `relatorio` com prioridade de bloqueio; (b) Vitest: o markup de impressão contém o rodapé exato do §5 e nenhuma palavra proibida; (c) Playwright: `page.pdf()` de `/executivo/imprimir` tem até 3 páginas e contém o rodapé; (d) E2E: o fluxo grátis completo funciona **com o worker desligado**.
- Passos: rota de impressão e CSS → trocar o botão "Baixar relatório" → tirar o `relatorio` do caminho crítico do `submit_assessment` (mexe em RPC: migração, exige ok).
- Rollback: manter o botão antigo atrás de uma variável de ambiente por uma semana.

**F2. Fila paralela com `FOR UPDATE SKIP LOCKED`** · Prio alta · Esforço M · Risco baixo a médio
- Hoje: `claim_job` faz GET + PATCH condicional (atômico, **seguro**, mas 2 viagens e o perdedor volta a dormir) em uma thread só.
- Passos: migração com `claim_next_job(p_kinds text[])` que faz `UPDATE ... WHERE id = (SELECT id ... WHERE status='pendente' AND kind = ANY(p_kinds) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`, com `EXECUTE` só para `service_role`; no worker, `WORKER_CONCURRENCY` threads (padrão 1, depois 3) e um semáforo `PDF_CONCURRENCY=2` para o Chromium (≈ 512 MB cada); manter a recuperação de job travado.
- Testes primeiro: (a) pgTAP: `anon` e `authenticated` sem `EXECUTE`; (b) script com 2 sessões `psql` (20 chamadas simultâneas sobre 10 jobs devolvem 10 ids distintos, zero repetido); (c) pytest com banco falso e 3 threads: nenhum job processado duas vezes; (d) pytest: nunca mais de 2 PDFs simultâneos; (e) teste de vazão em staging (50 jobs `aviso`): medir antes e depois.
- Meta a validar (não é promessa): de ≈ 270 para ≈ 600–800 diagnósticos por hora com 3 threads em uma instância de 2 GB.
- Rollback: `WORKER_CONCURRENCY=1` e a função antiga continua no código.

**F3. Limite de envios e agendador mensal no banco (`pg_cron`)** · Prio média · Esforço M · Risco médio
- Hoje: `RateLimiter` em memória (coletor 10/h, fornecedor 20/h, tentativas inválidas por IP) e o agendador mensal é uma thread que varre as empresas pagas. Com 2 instâncias, o limite dobra e o mensal pode duplicar.
- Passos: tabela `rate_events(key, window_start, n)` + `rate_limit_hit(p_key, p_max, p_window_seconds)` atômica (`INSERT ... ON CONFLICT DO UPDATE`), só `service_role`; função SQL `schedule_monthly()` e `cron.schedule('mensal', '0 * * * *', ...)`; índice único parcial em `jobs(org_id) WHERE kind='mensal' AND status IN ('pendente','rodando')` (idempotência); limpeza diária de `rate_events`; flag `SCHEDULER_IN_WORKER=0` para desligar a thread. `pg_cron` está disponível no projeto e **não instalado** (precisa de `create extension`: migração com ok).
- Testes primeiro: (a) pgTAP: 10 chamadas passam, a 11ª falha, janela nova libera; (b) duas sessões simultâneas nunca passam do máximo; (c) pgTAP: `schedule_monthly()` duas vezes seguidas cria **um** job; empresa grátis não cria; empresa com diagnóstico `processando` não cria; (d) pytest: `/ingest` devolve 429 com o limitador do banco e continua 429 após "reiniciar" o processo; (e) pytest: com `SCHEDULER_IN_WORKER=0` a thread não sobe.
- Aproveita para o item C4 (limite em `partner_name_by_code`) e remove o item E3.
- Rollback: `SCHEDULER_IN_WORKER=1` e `cron.unschedule('mensal')`.

**F4. Turnstile no login anônimo** · Prio alta · Esforço M · Risco médio (autenticação: exige ok)
- Hoje `/comecar` cria sessão anônima sem captcha; o DEPLOY já recomenda. Cada sessão anônima cria empresa, jobs e PDF: é o vetor mais barato de abuso e de custo.
- Passos: (você) criar o site Turnstile na Cloudflare e ativar "Captcha protection" no Supabase Auth (vale para **todos** os logins e cadastros, então os formulários de `/entrar`, `/conta`, `/corretor/cadastro` e `/esqueci-senha` também precisam enviar o token); (código) widget por `next/script`, **sem pacote novo**, `options.captchaToken` nas chamadas, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (a secret fica só no Supabase). A CSP atual não restringe `script-src`; se apertar depois, liberar `challenges.cloudflare.com`.
- Testes primeiro: (a) Vitest: sem token, o formulário não chama `signInAnonymously` e mostra erro genérico; (b) Vitest: o token vai em `captchaToken` em todos os pontos de entrada; (c) E2E em staging com as chaves de teste da Cloudflare (uma que sempre passa e outra que sempre bloqueia); (d) a11y: o widget não prende o foco.
- Rollback: chave do site vazia = widget não aparece; desligar o captcha no painel Auth.

---

## 2. Cinco mudanças de maior ganho (peço seu ok antes de implementar qualquer uma)

| # | Mudança | Ganho | Esforço | Risco | Precisa de ok em |
|---|---|---|---|---|---|
| 1 | **Fila paralela do worker (F2)** + semáforo do Chromium | Tira o gargalo medido: de ≈ 270/h para a casa de 600–800/h; a espera no pico cai de ~40 min para ~15 min | M | Baixo–médio | migração |
| 2 | **Painel mais rápido (A1 + A2)**: paralelizar `getPainel` e criar `loading.tsx` | Menos ~3 viagens ao banco e tela com esqueleto em vez de branco, em todo acesso ao painel e ao `/executivo` | P | Baixo | nenhum (só código, com teste primeiro) |
| 3 | **Turnstile (F4) + "Leaked password protection" (C1)** | Fecha o maior risco de abuso e custo antes de abrir ao público | M | Médio | autenticação + painel Auth |
| 4 | **Limite e agendador no banco (F3) + correção do IP (E1)** | Permite rodar mais de uma instância do worker sem duplicar limite nem agendamento, e remove o bloqueio coletivo atrás de proxy | M | Médio | migração + `pg_cron` |
| 5 | **PDF por impressão fora da fila (F1)** | O diagnóstico grátis deixa de usar Chromium: remove o item mais caro do caminho do usuário. Maior ganho, mas pede decisão sobre o hash (§4.5) | M | Médio | decisão de produto + migração |

Pacote rápido que cabe junto de qualquer um: índices das FKs principais (C2), skip link e alvos de toque (B1, B2), `role="status"` no contador do SOS (B3).

**Perguntas que preciso responder com você antes de começar:**
1. Posso começar pelo item 2 (sem migração) e pelo item 1 (com migração, mostrando o SQL antes)?
2. F1: o PDF por impressão pode ser "cópia para leitura" sem hash, mantendo o PDF oficial com hash só sob demanda?
3. E2: o SOS pode mandar só o aviso curto com link para o portal, em vez da mensagem completa?
4. Você quer Docker ou um projeto Supabase de staging para eu rodar o E2E e a carga de verdade?
