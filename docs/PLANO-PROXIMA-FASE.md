# PLANO DA PRÓXIMA FASE (E0 a E5)

Data: 2026-11-09 · Base: decisões D48 a D58 (`docs/DECISOES.md`), pendências de lançamento (`docs/PENDENCIAS-LANCAMENTO.md`) e estado das otimizações (`docs/OTIMIZACOES.md`).

**Esta fase é de canal e crescimento** (perfis por destino, análise de cliente, monitoramento, kit de venda, medição). Ela **não substitui** o que ainda bloqueia o lançamento comercial (cobrança, jurídico, deploy, staging): isso continua em `PENDENCIAS-LANCAMENTO.md`.

**Estado de partida (verificado em 2026-11-09):** web 296 testes, worker 239, banco local 308 testes SQL mais 3 verificações de concorrência, tudo verde. Há 9 commits da rodada de otimizações na branch `release/prova-cyber-v1`, **nenhum enviado ao GitHub**, e as migrações `20261109*` **não estão aplicadas no remoto**.

**Regras que valem para todas as etapas** (CLAUDE.md): uma tarefa por vez; **teste primeiro** (ver falhar, implementar o mínimo, refatorar); toda migração é arquivo em `supabase/migrations/`, **o SQL é mostrado ao Pedro e só se aplica depois do "ok"**, seguido de `get_advisors` e regeneração dos tipos; RLS em toda tabela nova; nenhuma service role no navegador; dados pessoais mínimos; texto jurídico só com fonte da biblioteca (E0); palavras proibidas do §5 nunca aparecem.

---

## Estado da entrega (atualizado em 2026-11-12)

**Tudo foi implementado e testado só no ambiente local. Nada foi aplicado no Supabase remoto, nada foi enviado ao GitHub, nenhum deploy.** Um commit por etapa na branch `release/prova-cyber-v1` (`1b5aec5` E0, `8aefa7b` E1, `7a5798d` E2, `c689857` E3, `0785658` E4 e o commit da E5).

| Etapa | Entregue | Falta |
|---|---|---|
| **E0** biblioteca | Estrutura `docs/referencias/`, `INDEX`, glossário, frases proibidas, mapeamento Base 12 (44 linhas), spec do Plano de incidente, `cite()` que diz "não está na biblioteca", `scripts/ref_ingest.py`, regra no CLAUDE.md, 19 testes | **Os arquivos oficiais** (o download foi negado e eu não contornei): você coloca e roda o `ref_ingest.py`. IDs do CIS escritos de memória, marcados "conferir". Política e Designação ainda sem spec |
| **E1** perfis | 4 perfis validados, `/para/[perfil]`, `/p/CODIGO`, perfil guardado com a empresa, atalhos no painel, marca do parceiro só com autorização registrada | Você aprovar os textos; ver as páginas no navegador |
| **E2** limites | Configuração (CNPJ com dígitos), teste grátis de 3 gerações por CNPJ raiz, limites por plano no banco com trava, análise avulsa (registro), carteira, ficha interna, link com token, reset pelo staff, 91 testes e 3 concorrências exatas | **Fechar `create_organization`** (D60: quem chama o RPC direto passa dos limites); página em que o cliente responde pelo link; PDF do cliente com a marca; telas da avulsa e da ficha |
| **E3** monitorado | Tabelas, agendador, job `monitor`, relatório mensal por e-mail, alerta só em mudança, opt-out por link assinado, cota incluída e extra registrado, 51 testes e 3 concorrências | E-mail transacional configurado; texto da autorização revisado; ver o fluxo com e-mail e DNS reais; o relatório do monitorado é e-mail, não PDF |
| **E4** kit e extrato | Kit do MSP e do corretor, 5 perguntas no topo do dossiê (marcador), extrato CSV de comissão sobre serviços, 21 testes | As 5 perguntas reais; parecer da SUSEP; tabela de atacado sem tela; textos de venda sem revisão |
| **E5** medição | Funil por parceiro e perfil, triggers, `/staff/medicao`, 18 testes | Decidir sobre aviso de cookies (não há cookie novo) |

**Números finais (rodados em 2026-11-12):** web **374 testes** (eram 296), `typecheck`, `lint` e `build` sem erro; worker **308** (eram 239); banco local **508 testes SQL nomeados** (eram 308) e **9 verificações de concorrência** (eram 3), 0 falhas.

**Atualização de 18/11:** entrou também a migração `20261118000000_manual_snapshot.sql` (coletor sem instalação); some-a à lista de migrações do item 1 abaixo. Pendência nova que depende de você: **hash do nome da máquina com sal** (M2 da auditoria, ver D61 e o HISTORICO).

## O que depende de você (lista consolidada)

1. **Aplicar as migrações no remoto**, uma por vez, na ordem, com `get_advisors` e regeneração dos tipos depois de cada uma. Os 5 arquivos `20261109*` (já eram pendentes) e os 5 novos: `20261110000000_profiles.sql`, `20261110000100_limits_and_client_analysis.sql`, `20261110000200_monitoring.sql`, `20261110000300_referrals.sql`, `20261110000400_funnel.sql`. Cada um traz o "como desfazer" no topo. **Nunca aplicar** a `20261027000000_prova_cyber_commercial.sql`. Eu mostro o SQL de cada uma antes (estão em `supabase/migrations/`). Os tipos em `apps/web/lib/database.types.ts` foram editados à mão e devem ser regenerados.
2. **Push** e qualquer deploy.
3. **Fontes oficiais** para a E0 (lista no `docs/referencias/INDEX.md`) e a conferência dos IDs do CIS IG1.
4. **Textos jurídicos finais**: Termos, Privacidade, DPA, contratação e a **autorização do monitoramento** (hoje a versão é a dos Termos, `TERMS_VERSION`), todos como rascunho `[REVISÃO JURÍDICA]`.
5. **Questionários das corretoras**: as 5 perguntas reais (trocar `config/perguntas-seguradora.json` e as duas cópias) e o **parecer sobre a SUSEP**.
6. **Turnstile** (Cloudflare + captcha no Supabase Auth), **e-mail transacional** (Resend e `MAIL_FROM`, `APP_ORIGIN`, domínio com SPF, DKIM e DMARC), **staging** e **onde rodar o worker**.
7. **Validar os preços e limites** (todos hipóteses em `config/negocio.json`: planos, R$ 59, R$ 39, 3 gerações, 3 clientes, 20% de comissão, estimativas de receita do MSP, 55 a 65% de atacado).
8. **Decisões que ficaram abertas:** alterar ou não `create_organization` para impor os limites (D60); ligar a confirmação de e-mail (a D59 aceitou o risco); aviso de cookies; o teste grátis não renova (foi o que a sua instrução disse e o que entrou).

## Ordem e dependências

```
E0 biblioteca ──► E1 perfis ──► E5 medição
      │              │
      └──► E2 limites e análise de cliente ──► E3 monitorado ──► E4 kit e extrato
```

- **E0 vem primeiro** porque todo texto jurídico novo precisa de fonte.
- **E1 e E2 podem andar em paralelo** (uma é texto e página, a outra é banco), mas **E2 depende de aplicar as migrações `20261109*`** e de decidir o e-mail verificado (D52).
- **E3 depende de E2** (a carteira e os limites) e de e-mail transacional configurado.
- **E4 depende de E1 e E3** (perfis para o kit; monitorados para o extrato).
- **E5 depende de E1** (a origem é o perfil/parceiro).

---

## E0. Biblioteca de referência

- **Objetivo:** que nenhum texto jurídico ou de conformidade seja escrito sem fonte (D55).
- **Entregas:** `docs/referencias/` com `INDEX.md`; uma subpasta por fonte (ANPD, CIS, CISA/EPSS/NVD, formulário Kovr, guias); arquivo de licença por fonte (o guia SME do CIS é CC BY-NC-ND: só identificadores); **`mapeamento.csv`** (documento, trecho ou controle, id da fonte, localizador, status); regra no gerador de documentos: **sem fonte, o texto sai com "não está na biblioteca"**; os 3 documentos de menor risco primeiro (**Plano de incidente, Política, Designação**) ligados à biblioteca.
- **Teste que prova:** pytest que (1) abre cada linha do CSV e confere que o arquivo e o localizador existem; (2) varre os modelos em `worker/templates/docs/` e falha se houver citação (`[REF:...]`) sem linha no CSV; (3) falha se um trecho jurídico não tiver fonte nem a marca "não está na biblioteca"; (4) confere que nenhum arquivo marcado como "só identificadores" contém texto copiado.
- **Depende do Pedro:** fornecer ou autorizar a coleta dos textos oficiais (D56 foi informado por ele; eu não conferi o conteúdo oficial) e a **lista das 5 perguntas da Kovr** (D58).
- **Esforço:** M · **Risco:** baixo (só documentação e gerador de documentos).

## E1. Perfis e páginas por destino

- **Objetivo:** a mesma plataforma, 4 portas (empresa direta, cliente de corretor, corretor, MSP), cada uma com a sua linguagem (D49).
- **Entregas:** arquivo de perfis validado por Zod; página de entrada e textos por destino (hoje a home tem duas portas e `/corretores` já existe); marca e chamadas para ação por perfil; **perfil desconhecido cai no padrão atual**.
- **Testes que provam:** perfil inválido ou ausente devolve exatamente a página de hoje; **as perguntas e a nota são idênticas em todos os perfis** (teste de igualdade sobre o questionário e o `scoring`); nenhum texto de perfil contém palavra proibida (§5) nem promete mais que as 6 verificações (D57); acessibilidade básica (heurística já usada) em cada página.
- **Depende do Pedro:** aprovar os textos de cada destino; nada de preço novo (a D48 já cobre os planos).
- **Esforço:** M · **Risco:** baixo.

## E2. Limites e análise de cliente

- **Objetivo:** o parceiro analisa clientes dentro dos limites do plano, com duas saídas separadas (D50, D51, D52).
- **Entregas:** migração com os **limites por plano** (Grátis 1 e 1; Simples 10 por mês e 10; Médio 50 e 50; PRO sob consulta) aplicados em função do banco, com **contagem idempotente por cliente e por mês**; análise **preenchida pelo parceiro ou por link** (token só com hash, validade e revogação, como o do fornecedor); **relatório do cliente com a marca do parceiro** e **ficha interna do parceiro**; **teste grátis de 3 meses preso a CNPJ + e-mail verificado**, com o prazo e a renovação como valores configuráveis.
- **Testes que provam (banco local, no mesmo estilo dos testes atuais):** cada limite por plano é barrado no banco, não só na tela; refazer a análise do mesmo cliente no mês não consome outra; **concorrência** (várias sessões criando análise no limite nunca passam do máximo); **o cliente e o link do cliente nunca leem a ficha interna** (RLS); token expirado ou revogado não abre; o teste grátis não recomeça com o mesmo CNPJ.
- **Depende do Pedro:** aprovar o SQL; **confirmar se o teste grátis renova** (D52); decidir **ligar a confirmação de e-mail e coletar o CNPJ** (hoje desligada e opcional): isso mexe em autenticação e muda o fluxo do `/comecar`; confirmar mês calendário (D51).
- **Esforço:** G · **Risco:** médio (banco, autenticação e privacidade).

## E3. Cliente monitorado e relatório mensal

- **Objetivo:** o parceiro acompanha clientes todo mês sem trabalho manual (D53).
- **Entregas:** marcação de cliente monitorado com a **cota por plano (Simples 5, Médio 25; extra R$ 39 por cliente, só registrado, sem cobrança)**; relatório mensal automático (reaproveita o agendador mensal e o PDF mensal já existentes); **alerta só quando algo muda**; **autorização do cliente declarada e registrada** (quem, quando, versão do texto); e-mail ao cliente com **link para parar**; o **teste grátis não vira monitoramento**.
- **Testes que provam:** acima da cota o sistema não monitora (e registra o extra); sem autorização registrada não monitora; sem mudança não há alerta; o link de parar interrompe e é idempotente; o monitoramento só usa consultas públicas (nenhuma varredura de portas sem `scan_ativo`); concorrência do agendador (já existe o teste de 6 sessões para `schedule_monthly`).
- **Depende do Pedro:** e-mail transacional configurado (SMTP e domínio da marca com SPF, DKIM e DMARC); texto da autorização revisado pelo jurídico; confirmar os valores (cota e R$ 39 são hipóteses).
- **Esforço:** G · **Risco:** médio (e-mail a terceiros, consentimento).

## E4. Kit de venda e extrato de indicações

- **Objetivo:** dar ao parceiro o material para vender e um extrato simples para pagar comissão **sobre serviços** (D54).
- **Entregas:** kit por perfil (resumo de uma página, texto de abordagem, FAQ) com **escopo honesto das 6 verificações** (D57); **dossiê com as 5 perguntas da Kovr no topo** (D58, quando o Pedro fornecer a lista); **extrato de indicações** por parceiro (indicados, planos contratados, serviços), exportável em **planilha CSV** para o pagamento manual da comissão de cerca de 20% sobre serviços; **sem** cálculo nem intermediação de comissão de apólice.
- **Testes que provam:** o CSV bate centavo a centavo com os dados de teste; o parceiro só vê os próprios indicados (RLS); nenhum dado pessoal desnecessário no extrato; o texto do kit não contém palavra proibida nem a expressão "varredura completa"; o topo do dossiê contém as 5 respostas.
- **Depende do Pedro:** lista das 5 perguntas; tabela de atacado (55% a 65% da lista) e percentual de comissão; **parecer do advogado sobre a SUSEP** antes de oferecer a corretores.
- **Esforço:** M · **Risco:** médio (regulatório, não técnico).

## E5. Medição por origem

- **Objetivo:** saber qual canal traz diagnóstico, conta e contratação, sem dado pessoal.
- **Entregas:** registro da **origem** (parceiro, perfil, campanha) a partir do cookie de indicação e de parâmetros já existentes; funil agregado (visita, diagnóstico, conta, contratação) numa visão da equipe em `/staff`; sem identificador pessoal, só contagens.
- **Testes que provam:** nenhuma linha guarda e-mail, IP ou nome; a mesma pessoa não conta duas vezes no mesmo degrau; origem desconhecida cai em "direto"; só a equipe lê (RLS).
- **Depende do Pedro:** definir quais origens e eventos medir; decidir se haverá aviso de cookies (hoje só há cookies essenciais).
- **Esforço:** M · **Risco:** baixo.

---

## Decisões que dependem do Pedro (antes ou durante a fase)

| # | Decisão | Opção que eu recomendo | Bloqueia |
|---|---|---|---|
| 1 | **PDF por impressão do navegador no plano grátis** (cópia para leitura, sem hash, mantendo o PDF oficial com hash só sob demanda) | Aceitar como "cópia para leitura" e manter o oficial no worker | Capacidade do worker; E1 (promessa na página) |
| 2 | **SOS curto** (WhatsApp só com o aviso e o link do portal, em vez da mensagem completa) | Aceitar o aviso curto: evita mandar dado da empresa a gateway de terceiros | Lançamento (LGPD) |
| 3 | **Turnstile**: criar o site na Cloudflare e ligar o captcha no Supabase Auth, nessa ordem | Ligar antes de abrir ao público | Abertura pública; E2 (anti-abuso do teste grátis) |
| 4 | **Staging**: Docker local ou um projeto Supabase separado | Projeto Supabase de staging | E2 e E3 (testes com volume), E2E e carga |
| 5 | **Onde rodar o worker** (Railway ou Fly) e com quantos GB | Começar com 2 GB e `WORKER_CONCURRENCY=2`, medir | Primeiro deploy |
| 6 | **Aprovação das migrações**: as 5 `20261109*` agora, e cada nova das etapas (SQL mostrado antes) | Aplicar as 5 primeiro, uma por vez, com `get_advisors` | E2, E3, planos com preço no ar |
| 7 | **Textos jurídicos finais**: Termos, Privacidade, DPA, contratação, autorização do monitoramento | Contratar a revisão agora, em paralelo à E0 | Lançamento no plano pago; E3 |
| 8 | **O teste grátis renova a cada 3 meses?** | Não renovar até confirmar | E2 |
| 9 | **Confirmação de e-mail e CNPJ obrigatórios** no começo do teste | Ligar a confirmação de e-mail junto com o captcha | E2 |
| 10 | **Lista das 5 perguntas da Kovr** e **parecer da SUSEP** | Enviar a lista agora; parecer antes do E4 | E0 e E4 |

## O que fica de fora desta fase

Cobrança e split pelo Asaas, notas fiscais, exclusão e exportação de dados do titular, monitoramento e alertas de erro, CI e a publicação em si estão em `docs/PENDENCIAS-LANCAMENTO.md`. O plano PRO (cofre, respostas assistidas, fornecedores) segue "em breve".
