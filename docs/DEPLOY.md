# DEPLOY — Sentinela (T08)

Nada daqui foi executado ainda: é o roteiro para quando o Pedro mandar subir. Deploy e merge na `main` só com pedido explícito (CLAUDE.md §4.15).

## 0. Antes de qualquer deploy
- [ ] **Lançamento:** aplicar, nesta ordem e só com o ok do Pedro, `20261021120000_request_plan`, `20261022000000_features`, `20261026000000_partners`, `20261030000000_cat_tprm_core`, `20261031000000_cat_tprm_wiring`, `20261101000000_launch_plans` e `20261104141152_partners_auto_active`, `20261104142120_partner_client_orgs`, `20261104144036_sos_incident_payload` (estes três já estão no remoto com exatamente estes números; o arquivo local usa o mesmo prefixo para o CLI não tentar aplicá-los de novo) (a `20261027000000_prova_cyber_commercial` NÃO faz parte do lançamento: tem preço e usa o plano antigo `dossie`). Depois `get_advisors`, `supabase gen types` e o teste dos fluxos.
- [ ] Aplicar no `sentinela-mvp` as migrações pendentes, **depois do "ok" do Pedro**: `20261021120000_request_plan.sql` e `20261022000000_features.sql`. Em seguida: rodar `get_advisors` (segurança) e `supabase gen types typescript --linked > apps/web/lib/database.types.ts`.
- [ ] `bash supabase/tests/run_local.sh` passando (RLS + funcionalidades).
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build` no `apps/web` e `uv run pytest` no `worker/` passando.
- [ ] Ativar o plano de uma empresa de teste (`update organizations set plan = 'pro' where id = ...` (planos: express = grátis, core = Simples, pro = Médio, scale = PRO futuro)) só se for para testar a parte paga.

## 1. Supabase (painel, projeto `sentinela-mvp`, só o Pedro)
- Authentication → Sign In / Providers: **Allow anonymous sign-ins** e **Allow manual linking** ligados.
- Provedor E-mail: senha com mínimo de 8; **Confirm email** desligado (D16/D17: riscos aceitos, ver SEGURANCA.md).
- URL Configuration: `Site URL` = endereço de produção; Redirect URLs com `https://app.datadops.com.br/auth/callback` e `http://localhost:3000/auth/callback`.
- (Recomendado antes de abrir ao público) **captcha Turnstile**. O código já está pronto e desligado. Para ligar, nesta ordem: (1) criar o site no Cloudflare (Turnstile) e guardar a chave pública e a secreta; (2) no Supabase, Authentication → Attack Protection → Captcha protection: provedor Turnstile e a chave **secreta**; (3) no Vercel, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` com a chave **pública** e novo deploy. O captcha vale para login anônimo (`/comecar`), `/entrar`, `/corretor/cadastro` e `/esqueci-senha`. Ligar só o passo 2 derruba todos os logins; ligar só o 3 deixa o widget sem efeito. Testar antes com as chaves de teste da Cloudflare (`1x00000000000000000000AA` sempre passa; `2x00000000000000000000AB` sempre bloqueia). Se apertar a CSP no futuro, liberar `challenges.cloudflare.com` em `script-src` e `frame-src`.
- Ligar também **Leaked password protection** (Authentication → Password security).

## 2. Worker (Railway ou Fly.io)
Imagem: `worker/Dockerfile` (base oficial do Playwright, usuário sem root). **Build ainda não testado** (sem Docker na máquina de desenvolvimento): o primeiro deploy é o teste.

Variáveis de ambiente do serviço:
| Variável | Valor |
|---|---|
| `SUPABASE_URL` | `https://gcysfzzpiwospnmwkcar.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service role (segredo do serviço, nunca no repositório) |
| `RESEND_API_KEY`, `MAIL_FROM` | opcionais: sem elas não há e-mail de alerta |
| `STAFF_ALERT_EMAIL` | opcional: quem da equipe recebe o e-mail de SOS (o alerta aparece em `/staff` de qualquer forma) |
| `STAFF_WHATSAPP_PROVIDER`, `STAFF_WHATSAPP_TO`, `CALLMEBOT_APIKEY` ou `ZAPI_INSTANCE`/`ZAPI_TOKEN`/`ZAPI_CLIENT_TOKEN` | opcional: o SOS manda a mensagem COMPLETA (respostas do questionário) para o WhatsApp da equipe. `callmebot` é grátis para o número de uma pessoa; `zapi` é pago. `NEXT_PUBLIC_SOS_WHATSAPP` (portal) mostra ao cliente um botão para também enviar pelo WhatsApp dele |

Pontos de atenção:
- **Uma instância, ou várias com o banco no controle.** Por padrão o limite de envios e o agendador mensal rodam em memória no worker (uma instância só). Para escalar: aplique as migrações `20261109000000_claim_next_job`, `20261109000100_fk_indexes`, `20261109000200_rate_limit_and_monthly` e `20261109000300_schedule_cron` e `20261109000400_subscribe_plan` (preços e contratação imediata; depois de aplicar, `supabase gen types typescript --linked > apps/web/lib/database.types.ts`) (com o ok do Pedro, mostrando o SQL antes), confira `select * from cron.job`, e então ligue `WORKER_CLAIM_RPC=1`, `RATE_LIMIT_BACKEND=db` e `SCHEDULER_IN_WORKER=0`. Reverter = voltar essas três variáveis ao padrão.
- **Mais vazão na mesma instância:** `WORKER_CONCURRENCY` (threads de job, cada uma com o seu Chromium) e `PDF_CONCURRENCY` (impressões ao mesmo tempo). Memória aproximada: 512 MB por PDF em andamento + ~150 MB por Chromium aberto. Comece com 2 threads em 2 GB e meça.
- **Proxy na frente do worker:** o limite de tentativas com token inválido (`/ingest` e upload de fornecedor) conta o endereço do **N-ésimo valor do fim** de `X-Forwarded-For`, com N = `TRUSTED_PROXY_COUNT` (padrão 1: só a hospedagem). Se houver Cloudflare na frente da hospedagem, use `TRUSTED_PROXY_COUNT=2`; com 1, todos os clientes dividem o IP da Cloudflare e 20 tentativas inválidas de uma pessoa bloqueiam todo mundo. Confirmar no primeiro deploy, com dois IPs diferentes, que cada um tem o seu contador.
- Memória: o Chromium pede ~512 MB livres durante a geração de PDF.
- Domínio público do worker (HTTPS) → vai em `WORKER_PUBLIC_URL` do web; é o endereço que o coletor usa (`/ingest`).
- Teste de saúde: `GET /health` deve responder `{"status":"ok"}`. Nos logs deve aparecer `fila de jobs (N thread(s)) LIGADA; agendador mensal no worker: ligado`.

## 3. Web (Vercel)
Projeto com raiz em `apps/web`. Variáveis: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `TERMS_VERSION`, `WORKER_PUBLIC_URL`. **Não** colocar a service role no Vercel.
- Região das funções: `gru1` (São Paulo), perto do banco em `sa-east-1`.
- Domínio `app.datadops.com.br`: o Pedro aponta o DNS (CNAME para a Vercel).

## 4. Teste ponta a ponta em produção (empresa de teste)
Inclua o fluxo do corretor: (a) `/corretores` → cadastrar → `/corretor` com o link; (b) abrir o link em outra janela, fazer o diagnóstico marcando a autorização; (c) o cliente aparece no painel do corretor com nota e prontidão; (d) enviar uma evidência no cliente e ver a contagem de provas subir; (e) retirar a autorização em Empresa e conferir que o corretor perde a nota. `NEXT_PUBLIC_APP_URL` precisa ser o endereço público do portal (é ele que forma o link de indicação).
1. `/comecar` com um domínio de teste → questionário → cai no `/painel` com a animação e depois o relatório.
2. No Supabase, conferir `scan_results` (módulo `externo`) e `reports` (2 linhas).
3. `/painel/planos` → "Quero este plano" (conta permanente) → alerta aparece em `/staff`.
4. Em `/staff/org/<id>`, ativar o plano → o painel mostra lacunas, documentos, evidências e coletor.
5. Gerar token em Coletor → rodar `agent/sentinela-agent.ps1` num PC de teste → o painel passa a mostrar o diagnóstico completo, com a fonte e a divergência.
6. SOS: abrir um chamado → alerta crítico em `/staff`.
7. Logs do worker e do Vercel sem segredo, e-mail ou nome de pessoa.

## 5. Depois do deploy
- Dependabot ligado no repositório (já há `.github/dependabot.yml`).
- Rodar o checklist de `docs/SEGURANCA.md` (T22) e registrar o resultado no HISTORICO.
