# Mapeamento — perguntas da Prova Cyber × Base 12

Cada pergunta do questionário da Prova Cyber cai em um controle da Base 12 (`docs/BASE12.json`, versão 1.2.0). Nada foi criado fora da Base, exceto duas **declarações sem peso** (não mexem na nota).

| # | Pergunta da Prova Cyber | Controle / campo | Tipo de evidência pedida | Observação |
|---|---|---|---|---|
| 1 | Responsável pela segurança da informação (interno ou externo) | C01 | Designação assinada ou contrato do prestador (PDF) | O modelo de designação já é gerado pelo worker. |
| 2 | Antivírus/EDR e firewall | C04 | Print do console ou % de máquinas protegidas | Firewall entra na ficha do C04; o coletor já lê o antivírus. |
| 3 | Backup com cópia isolada | C06 | Print do painel de backup + data da última cópia | |
| 3b | Data do último teste de restauração | C07 | Print ou relatório do teste, com data | Evidência com mais de 90 dias volta a pedir confirmação (F8). |
| 4 | Atualização (patch) de sistemas e dispositivos | C05 | Print do relatório de atualizações | O coletor já lê atualizações. |
| 5 | Treinamento de conscientização | C11 | Lista de presença ou comprovante + data | |
| 6 | VPN no acesso remoto | **Q_VPN** (declaração) | Print da política de VPN | Sem peso. Quem usa VPN responde se há verificação em duas etapas nela. |
| 6b | VPN **com** MFA | **Q_VPN** = `sim_com_mfa` (e relação com C03) | Print da política | A VPN com MFA conta como prova adicional do C03 na revisão humana. |
| 7 | MFA no e-mail e nas contas administrativas | C03 (e C09 para admins) | Print da política de MFA | |
| 8 | Criptografia em dispositivos portáteis | C10 | Print do estado da criptografia | |
| 9 | Inventário de ativos de hardware | C08 | Exportação da lista (sem dados pessoais) | |
| 10 | Inventário de usuários e credenciais administrativas | C09 | Exportação com **contagens**, sem nomes | Regra de minimização (CLAUDE.md §4.4). |
| 11 | Plano de recuperação de desastre documentado | C12 (e C02) | Arquivo do plano | O modelo de plano de incidente já existe. |
| 12 | Incidente, reclamação ou investigação nos últimos 5 anos | **Q_INCIDENTE** (declaração) | Nenhuma | Sem peso; vai ao relatório como "declarado". |

## Regras
- **Pesos e nota:** inalterados. `Q_VPN` e `Q_INCIDENTE` ficam em `cadastro_extra` e nunca entram em `control_results`.
- **Status do item na Prova Cyber** (decidido na revisão humana, F5): ✅ Provado · ⚠️ Declarado sem prova suficiente · ❌ Lacuna. É separado do status automático do controle.
- **Evidência:** PNG, JPG e PDF até 10 MB (o brief cita também XLSX/CSV; ver decisão D34 — fora desta versão por segurança de conteúdo).
- **Aviso fixo no envio:** "Não envie dados pessoais nem dados de clientes; apenas prova do controle." (`docs/textos/06-rodape-e-avisos.md`).
