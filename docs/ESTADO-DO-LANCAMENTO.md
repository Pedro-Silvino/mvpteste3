# Estado do Sentinela para decidir o lançamento (07/12/2026)

Documento para o planejamento e a validação final. Separa **quem fez o quê**, **o que foi verificado** e **o que falta decidir**.

## 1. Onde está o código

Repositório: https://github.com/Pedro-Silvino/mvpteste3

| Branch | O que é | Usar? |
|---|---|---|
| `release/prova-cyber-v1` | **Versão atual do produto.** Ler sempre esta. | Sim |
| `wip/prova-cyber-nao-lancar` | Rascunho da "Prova Cyber" do Pedro, guardado à parte (ver seção 6). | Só para consulta |
| `cursor/*-7d0e` (5 branches) | Trabalho do Cursor Agent de 01/12, **não incorporado**. | Decidir (seção 4) |
| `dependabot/*` | Atualizações automáticas de dependências. | Depois do lançamento |
| `audit/melhorias-2026-10-21` | Antiga. **É a branch padrão do GitHub hoje**, o que engana quem abre o repositório. | Não |

Regras do projeto: `CLAUDE.md`. Decisões: `docs/DECISOES.md`. Backlog e sprint: `docs/TAREFAS.md` (a sprint está no topo). Diário: `docs/HISTORICO.md`.

## 2. Quem fez o quê

O autor no git é sempre "Pedro Silvino" nos commits do Claude; o que identifica é a linha `Co-Authored-By`.

| Quem | O quê |
|---|---|
| **Claude Code** | Até 04/11 (`806acb1`): 62 dos 67 commits têm co-autoria do Claude (base do produto). De 09/11 a 07/12: todos os commits da `release/prova-cyber-v1`. |
| **Cursor Agent** | 5 commits em 5 branches separadas, em 01/12, partindo de `806acb1` (antes de tudo que foi feito de 09/11 em diante). |
| **Dependabot** | Branches de atualização de pacotes. |
| **Pedro** | Decisões, textos, e os arquivos da Prova Cyber (fora da versão atual). |

### O que o Claude fez depois de 04/11 (já na `release/prova-cyber-v1`)
- **Escala e robustez:** fila de jobs paralela, `claim_next_job`, índices, limite de envios e verificação mensal no banco, IP real atrás de proxies, Turnstile pronto e desligado, acessibilidade.
- **Preços e planos:** aba de planos, preços no banco (D48).
- **E0 a E5:** biblioteca de referência jurídica; perfis e páginas por destino; limites e análise de cliente; cliente monitorado; kit de venda e extrato de indicações; medição por origem.
- **Kit de lançamento:** coletor sem instalação, menu em 5 entradas, pacote do corretor.
- **Visual e jornada (D62 a D65):** identidade do site datadops; carregamento por bloco; portas de entrada (empresa, indicado por corretor, cartório, corretor, MSP); valores visíveis; painel só abre com a checagem pública feita; cadastro pergunta atividade e frameworks; prévia de 2 riscos no grátis; resumo ilustrado; "SOS - Incidente cibernético"; guarda de 90 dias no grátis.
- **Cobrança (D66, D67):** tudo pelo Asaas. Mensalidade no cartão (digitado na página do Asaas), Pix anual e relatório avulso de R$ 39,90. O Stripe chegou a ser implementado e foi removido.

## 3. O que foi verificado em 07/12

Em uma cópia limpa, só com o que está commitado:

| Verificação | Resultado |
|---|---|
| Web: `typecheck` e `lint` | sem erro |
| Web: testes | 475 passando |
| Web: `build` de produção | compilou |
| Worker: testes | 312 passando |
| Banco local (Postgres 17): testes SQL | 599 linhas "ok", nenhuma falha |
| Migrações sem a da Prova Cyber | 23 aplicam em ordem num banco limpo |
| Busca por segredos nos commits enviados | nada encontrado (busca por padrões de chave; não é garantia) |

### NÃO verificado
- Nenhuma tela final vista no navegador nesta etapa, nem no celular.
- Asaas **nunca testado** (nem sandbox); o formato das chamadas veio da documentação, de memória.
- Estado das migrações no banco real: a consulta falhou (senha recusada na ferramenta). O projeto `sentinela-mvp` está `ACTIVE_HEALTHY`.
- Imagem Docker do worker nunca construída; nada foi publicado.
- Auditoria de segurança da cobrança e de tudo depois de 18/11 não foi feita.

## 4. Branches do Cursor: o que cada uma faz e como bate com a versão atual

Foi testada a junção (sem alterar nada). O código delas não foi revisado a fundo nem os testes delas rodados.

| Branch | O que faz | Junta limpo? | Recomendação do Claude |
|---|---|---|---|
| `cursor/migration-history-7d0e` | Renomeia `partners_auto_active`, `partner_client_orgs` e `sos_incident_payload` para os números `20261104141152`, `20261104142120`, `20261104144036`, que, segundo o commit, já estão gravados no banco real. | Sim | **Incorporar antes de mexer no banco**, depois de conferir no remoto. |
| `cursor/ci-github-actions-7d0e` | GitHub Actions: lint, typecheck, testes e build. | Sim | Incorporar. |
| `cursor/auth-hardening-7d0e` | Confirmação de e-mail, captcha e senha vazada. | Não: 6 arquivos | Trazer com revisão. A versão atual já tem Turnstile; confirmação de e-mail muda a decisão D16/D17. |
| `cursor/scope-cut-launch-7d0e` | Esconde o plano PRO, cofre, questionários, fornecedores e o Provimento 213. Altera `base12.json`. | Não: 4 arquivos | Depende de decisão: conflita com a porta de cartório. |
| `cursor/asaas-billing-7d0e` | Outra cobrança Asaas: só mensal (PIX, boleto ou cartão na fatura), tabelas `billing_subscriptions` e `billing_events`. | Não: 8 arquivos | **Não incorporar junto.** Os preços nela são **provisórios de R$ 1 e R$ 2**; não tem anual nem avulso; a tabela `billing_events` colide com a da versão atual. |

Escolher **uma** cobrança. As migrações `20261124000000_billing.sql` (atual) e `20261201150000_billing.sql` (Cursor) não podem ser aplicadas juntas.

## 5. Decisões que faltam
1. Qual cobrança fica (seção 4).
2. Lançar com cartório e Provimento do CNJ? O texto oficial **não está na biblioteca** de referência.
3. Lançar com as portas de corretor e MSP? A do MSP **promete telas que não existem** (link para o cliente responder e ficha interna).
4. Plano PRO "em breve": mostrar ou esconder?
5. Confirmação de e-mail ligada?
6. Preços (hipóteses): Simples R$ 149, Médio R$ 390 e R$ 790, avulso R$ 39,90; guarda de 90 dias.
7. Cancelamento e reembolso.

## 6. Prova Cyber (fora da versão atual)
Arquivos do Pedro que ficaram sem commit de propósito, agora guardados em `wip/prova-cyber-nao-lancar`: `base12.json` (3 cópias), `questionnaire.ts` e testes, `MAPEAMENTO-PROVA-CYBER.md` e a migração `20261027000000_prova_cyber_commercial.sql`. **Essa migração não deve ir ao banco real** (tem preço antigo e usa o plano `dossie`). Não rodar `supabase db push` a partir dessa branch.

## 7. Riscos conhecidos antes de lançar
- `app_settings.billing_required` precisa virar `'true'`; sem isso dá para ativar plano sem pagar.
- O cliente não consegue cancelar a assinatura sozinho.
- A rotina que apaga dados após 90 dias não existe.
- Textos jurídicos (termos, privacidade, contratação, cancelamento, DPA) pendentes.
- O web passou a usar a `SUPABASE_SERVICE_ROLE_KEY` (só nas rotas e ações de cobrança).
- Documentos desatualizados: `docs/DEPLOY.md` (migrações; diz para não pôr service role na Vercel) e `CLAUDE.md` (§3 migrações aplicadas; §6 identidade antiga).
- O PDF do relatório ainda usa o visual antigo.
- Pendências de auditoria antigas: hash do nome da máquina sem sal; conferir que evidência colada nunca vire "Verificado".

## 8. Regras que a validação final deve respeitar
Está no `CLAUDE.md`: RLS em toda tabela; migração só aplicada no remoto com o SQL mostrado e o "ok" do Pedro; apenas o projeto Supabase `sentinela-mvp` (`gcysfzzpiwospnmwkcar`); nada de frases como "empresa segura" ou "garantia de aceitação"; citação jurídica só do que está em `docs/referencias/`; deploy e merge na `main` só com pedido explícito.
