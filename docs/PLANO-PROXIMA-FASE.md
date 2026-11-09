# PLANO DA PRÓXIMA FASE (E0 a E5)

Data: 2026-11-09 · Base: decisões D48 a D58 (`docs/DECISOES.md`), pendências de lançamento (`docs/PENDENCIAS-LANCAMENTO.md`) e estado das otimizações (`docs/OTIMIZACOES.md`).

**Esta fase é de canal e crescimento** (perfis por destino, análise de cliente, monitoramento, kit de venda, medição). Ela **não substitui** o que ainda bloqueia o lançamento comercial (cobrança, jurídico, deploy, staging): isso continua em `PENDENCIAS-LANCAMENTO.md`.

**Estado de partida (verificado em 2026-11-09):** web 296 testes, worker 239, banco local 308 testes SQL mais 3 verificações de concorrência, tudo verde. Há 9 commits da rodada de otimizações na branch `release/prova-cyber-v1`, **nenhum enviado ao GitHub**, e as migrações `20261109*` **não estão aplicadas no remoto**.

**Regras que valem para todas as etapas** (CLAUDE.md): uma tarefa por vez; **teste primeiro** (ver falhar, implementar o mínimo, refatorar); toda migração é arquivo em `supabase/migrations/`, **o SQL é mostrado ao Pedro e só se aplica depois do "ok"**, seguido de `get_advisors` e regeneração dos tipos; RLS em toda tabela nova; nenhuma service role no navegador; dados pessoais mínimos; texto jurídico só com fonte da biblioteca (E0); palavras proibidas do §5 nunca aparecem.

---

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
