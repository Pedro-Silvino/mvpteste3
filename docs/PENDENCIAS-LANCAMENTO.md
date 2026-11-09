# PENDÊNCIAS PARA O LANÇAMENTO COMERCIAL COMPLETO

Data: 2026-11-09 · Base: código da branch `release/prova-cyber-v1`, `docs/TAREFAS.md`, `docs/OTIMIZACOES.md`, `docs/DEPLOY.md`, testes e homologação feitos até aqui.

**Como ler:** *Bloqueia* = não dá para cobrar e abrir ao público sem isso. *Importante* = abrir sem isso é risco real, mas dá para lançar com um plano de contorno. *Depois* = melhora, não trava. **Quem** diz de quem é a ação: **Pedro** (decisão, conta externa ou painel), **Claude** (código e testes) ou **Ambos**.

Estado de partida: o produto funciona de ponta a ponta no ambiente de homologação (cadastro, diagnóstico, relatório, SOS, corretor, staff, plano pago ativado à mão). **Nada está publicado**, **não há cobrança** e **não há preço**.

---

## 1. Bloqueia o lançamento

| # | Pendência | Quem | Esforço | Observação |
|---|---|---|---|---|
| 1 | **Fechar a política comercial.** Os preços de hipótese já estão no sistema (D48: Simples R$ 149, Médio P R$ 390, Médio M R$ 790, anual com 2 meses grátis) e a aba de planos já contrata na hora. Falta decidir: **cancelamento, reembolso, fidelidade, trial, reajuste, preço do PRO e da auditoria**, e **validar os valores** com os primeiros clientes | Pedro | — | Enquanto não houver cobrança, a contratação ativa o plano sem pagar (`sem_cobranca`). Nada disso vai a cliente real antes da cobrança existir. |
| 2 | **Cobrança** (Asaas: assinatura, Pix e cartão, split de comissão de corretor, webhooks de pagamento, tolerância de atraso, suspensão e reativação do plano, cancelamento) | Ambos (conta Asaas: Pedro; código: Claude) | G | **Base pronta:** `plan_prices`, `plan_subscriptions` e a chave `billing_required` (ligar = a contratação passa a ficar `aguardando_pagamento` e o plano só muda depois de pago). **Falta:** conta Asaas, cobrança por assinatura, webhook que marca `paga` e ativa o plano, atraso e suspensão, cancelamento, split dos corretores e tela de faturas. A migração da Prova Cyber (`20261027`, não aplicada) traz um rascunho de pagamentos, comissões e funções do Asaas que podemos reaproveitar. Exige seu ok no desenho. |
| 3 | **Notas fiscais** (NFS-e) e dados fiscais da DataDops; recibo ao cliente | Pedro (contador) | M | O Asaas emite NFS-e se a prefeitura for integrada. Definir antes do primeiro pagamento. |
| 4 | **Textos jurídicos finais:** termos de uso, aviso de privacidade, rodapé legal, contrato de prestação (auditoria com profissional), contrato com corretores (comissão), DPA com operadores (Supabase, Vercel, Railway/Fly, Resend, provedor de WhatsApp, Cloudflare) | Pedro + advogado | M | Os modelos de documentos (Política, Plano de incidente, Designação) ainda estão marcados `[REVISÃO JURÍDICA]`. Eu não posso inventar texto jurídico. |
| 5 | **Direitos do titular (LGPD art. 18):** excluir conta e empresa, exportar os dados, prazo de retenção. Hoje **não existe** tela nem rotina para isso | Claude (após decisão de prazos) | M | Também decidir o que acontece com os PDFs no Storage e com o `audit_log` ao excluir. Precisa de decisão jurídica sobre retenção mínima. |
| 6 | **Publicar de verdade:** web na Vercel, worker na Railway ou Fly, DNS de `app.datadops.com.br`, HTTPS, variáveis de ambiente. A imagem Docker do worker **nunca foi construída** (sem Docker na máquina): o primeiro deploy é o teste | Pedro (contas, DNS) + Claude (ajustes) | M | Seguir `docs/DEPLOY.md`. `TRUSTED_PROXY_COUNT` conforme houver Cloudflare ou não. |
| 7 | **Banco de produção pronto para cliente pagante:** plano pago do Supabase (o gratuito pausa por inatividade e não tem backup diário nem recuperação pontual), backups, e-mail transacional por **SMTP próprio** (o do Supabase tem limite baixo e derruba cadastro e recuperação de senha), ligar **Leaked password protection**, revisar *Site URL* e *Redirect URLs* | Pedro (painel) | P | Alinhar também o histórico de migrações do remoto (`request_plan` e `partners_auto_active` ficaram com versão diferente dos arquivos). |
| 8 | **Aplicar as migrações `20261109*`** (fila, índices, limite no banco, agendador e **preços e contratação**, a `20261109000400`; sem ela a aba de planos continua mostrando "Proposta sob medida") e então ligar `WORKER_CLAIM_RPC`, `RATE_LIMIT_BACKEND`, `SCHEDULER_IN_WORKER` (depois de aplicar, regenerar `database.types.ts`) | Ambos | P | Mostro o SQL antes; depois `get_advisors`. **Não aplicar** a `20261027_prova_cyber_commercial` (tem preço e usa o plano antigo). |
| 9 | **Captcha (Turnstile)** ligado nos 4 pontos de entrada do Auth | Pedro (Cloudflare e Supabase) | P | Código pronto e desligado. A ordem dos passos está em `DEPLOY.md`; errar a ordem derruba todos os logins. |
| 10 | **Teste ponta a ponta num ambiente descartável** com carga real (25, 50, 100 diagnósticos juntos), SOS real com WhatsApp configurado, e o PDF com dados reais | Ambos | M | Precisa de Docker local ou de um projeto Supabase de staging. Hoje só testei contra o remoto de homologação e com pouco volume. |

## 2. Importante (abrir sem isso é risco real)

| # | Pendência | Quem | Esforço | Observação |
|---|---|---|---|---|
| 11 | **Monitoramento e alertas:** erros do web e do worker (Sentry ou similar), monitor de `/health`, alerta quando a fila de jobs acumular ou um job ficar em `erro`, alerta de falha do `pg_cron` | Ambos | M | Hoje não há nada disso. Sem alerta, um relatório travado só é descoberto pelo cliente. |
| 12 | **CI e proteção de branch:** não existem workflows (só o Dependabot). Criar testes web, worker e banco em PR, com o checklist de segurança do `OTIMIZACOES.md`. O branch base local é `master` e o CLAUDE.md fala em `main`: alinhar | Claude (após seu ok em `.github/`) | M | 10 PRs do Dependabot abertos (inclusive majors: TypeScript 7, ESLint 10, React 19.3) esperam revisão. |
| 13 | **Teste real em celular** (iPhone/Safari e Android/Chrome), tutorial, menu e SOS: foi só emulado | Pedro | P | A T04 ainda tem "falta testar no celular (375 px)". |
| 14 | **Decisões de produto pendentes:** SOS com a mensagem completa indo a gateway de WhatsApp de terceiros (LGPD, art. 39) ou só aviso curto; PDF gratuito por impressão do navegador sem hash | Pedro | — | Detalhes na D46. |
| 15 | **Operação do SOS e do atendimento:** quem atende, em quanto tempo (SLA), canal, horário, escala; texto do que o cliente pode esperar | Pedro | — | O portal já avisa a equipe; falta a equipe existir como processo. |
| 16 | **Staff:** fluxo de "Verificado" (hoje a revisão marca, mas o selo e o roteiro de revisão não estão completos), tela para cadastrar destinos de Slack/Teams, agendador de `/tprm/reassess` | Claude | M | Itens da T16, T19 e do CAT-TPRM. |
| 17 | **Teste do coletor Windows com envio real** e em Windows 10 (só rodou no 11, em `-DryRun`); coleta do Maester (M365) ainda não está no coletor | Ambos | M | Só afeta quem vende o plano Médio com coletor. Se o lançamento não incluir o coletor, vender o Médio sem ele ou marcar como "em breve". |
| 18 | **Segurança:** repetir a revisão (T22) depois das mudanças recentes; teste de intrusão externo antes de abrir (somos uma empresa de segurança); validar o checklist de workflows | Ambos | M | O diff da branch foi revisado por amostragem, não linha a linha. |
| 19 | **E-mails da marca:** domínio da DataDops com SPF, DKIM e DMARC próprios, Resend configurado, modelos dos alertas mensais e de boas-vindas | Pedro + Claude | P | Hoje o worker só envia e-mail se houver chave do Resend. |
| 20 | **Decidir o destino da Prova Cyber:** as mudanças de `base12`, `questionnaire` e a migração `20261027` estão sem commit na branch | Pedro | — | Ou entram no lançamento (e a migração precisa ser reescrita para os planos novos) ou ficam para depois. |

## 3. Pode vir depois do lançamento

| # | Pendência | Quem |
|---|---|---|
| 21 | Plano PRO (cofre imutável, respostas assistidas a questionários, fornecedores): hoje "em breve" na tela de planos | Claude |
| 22 | Fila paralela e ajuste fino de capacidade, depois de medir o consumo real | Claude |
| 23 | Tirar o `supabase-js` do navegador nas telas de login (−95 kB) e trocar para validação de sessão local no middleware | Claude |
| 24 | Mover as funções auxiliares de RLS para um schema não exposto e restringir sessões anônimas nas tabelas internas | Claude |
| 25 | Logo em SVG, páginas de marketing, FAQ, página de status, material comercial para corretores | Pedro |
| 26 | Programa de corretores: painel de comissões e extrato (depende da cobrança) | Claude |
| 27 | Pesquisa de satisfação e analytics de funil (com consentimento, sem dado pessoal) | Ambos |

---

## 4. Caminho mais curto para lançar

1. **Pedro decide** preços e política comercial (item 1), prazos de retenção e o destino da Prova Cyber (itens 5 e 20).
2. **Em paralelo:** Pedro cria as contas (Asaas, Cloudflare, Resend, Vercel, Railway ou Fly, Supabase pago) e manda o jurídico revisar os textos (itens 4 e 7).
3. **Claude implementa** cobrança (2), exclusão e exportação de dados (5), monitoramento (11) e CI (12), cada um com testes e com o SQL mostrado antes de aplicar.
4. **Staging:** subir o ambiente descartável, rodar o E2E e a carga (10) e só então o primeiro deploy (6).
5. **Abertura gradual:** primeiro clientes convidados (corretores parceiros), com o captcha e o monitoramento ligados, e só depois a abertura pública.

O que **já está pronto** e não entra nesta lista: diagnóstico e relatório, painel e relatório executivo, planos e acesso por plano no banco, corretor e carteira, SOS, staff, fila e agendador, RLS (25 tabelas), cabeçalhos de segurança, tela de geração animada, aba de planos com preços e contratação imediata (aguardando a migração), acessibilidade básica e 255 testes no web, 239 no worker e 272 no banco local.
