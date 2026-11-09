# Spec — Plano de Resposta a Incidentes

Modelo: `worker/templates/docs/plano_incidente.html`. Status: rascunho **[REVISÃO JURÍDICA]**.

## Objetivo
Dar à empresa uma folha com o que fazer, quem avisar e em que ordem quando houver um incidente. Atende ao controle C12 da Base 12.

## Base legal e fontes (só o que está na biblioteca)
- LGPD, art. 48 (comunicação de incidente): `REF-LGPD`. **Hoje: não está na biblioteca.**
- Prazo e forma da comunicação à ANPD: `REF-ANPD-RES-15-2024`. **Hoje: não está na biblioteca.** O Pedro informou 3 dias úteis, complemento em 20 dias úteis e prazos em dobro para pequeno porte; **isso não pode virar texto do documento enquanto o texto oficial não estiver na pasta.**
- Pequeno porte: `REF-ANPD-RES-2-2022`. **Hoje: não está na biblioteca.**
- Mapeamento: `mapeamentos/base12-fontes.csv` (C12).

Enquanto a fonte estiver pendente, o modelo imprime `[não está na biblioteca: ...]` no lugar da citação (função `cite` em `worker/app/references.py`).

## Partes obrigatórias
1. Objetivo. 2. O que é um incidente. 3. Primeiros 30 minutos. 4. Quem avisar (tabela preenchível). 5. Comunicações (seguradora, ANPD e titulares, clientes). 6. Recuperação. 7. Registro e lições aprendidas. Assinatura da diretoria e do responsável.

## Variáveis
`empresa`, `cnpj`, `responsavel`, `versao`, `data` (montadas por `build_document_context`). Nenhum dado pessoal além do nome do responsável informado pela empresa.

## O que NÃO prometer
- Nenhum prazo legal escrito por nós sem a fonte na biblioteca.
- Não afirmar conformidade com a LGPD, aceitação por seguradora, indenização nem "empresa segura".
- Não orientar a pagar ou negociar resgate. Não substituir análise jurídica.
- A DataDops não é corretora nem seguradora.
