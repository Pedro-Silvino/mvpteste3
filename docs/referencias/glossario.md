# Glossário (linguagem de dono, com uma linha de explicação)

- **Base 12**: os 12 controles mínimos que o Sentinela verifica (`docs/BASE12.json`).
- **Controle**: uma prática de segurança que dá para confirmar (por exemplo, "backup com cópia separada").
- **Evidência**: o registro que prova o controle (arquivo, captura, resultado de verificação), com SHA-256 e data.
- **SHA-256**: uma "impressão digital" do arquivo; se o arquivo mudar, a impressão muda.
- **LGPD**: Lei Geral de Proteção de Dados (Lei 13.709/2018).
- **ANPD**: Autoridade Nacional de Proteção de Dados, que fiscaliza a LGPD.
- **Encarregado**: pessoa indicada pela empresa como ponto de contato sobre dados pessoais.
- **Agente de pequeno porte**: categoria da ANPD com regras simplificadas (Res. CD/ANPD 2/2022; conferir o texto quando estiver na biblioteca).
- **CIS Controls v8 / IG1**: lista pública de boas práticas; o IG1 é o grupo básico, para empresas pequenas.
- **KEV / EPSS / NVD**: bases públicas sobre falhas conhecidas; o Sentinela só diz como consultar, sem copiar CVE fixo.
- **SPF, DKIM, DMARC**: três registros no DNS que dificultam alguém enviar e-mail falso em nome do domínio.
- **Autoavaliado / Verificado**: selos do relatório (respostas da empresa + checagens automáticas / evidências revisadas pela DataDops).
- **Retrato na data da checagem**: o relatório mostra o estado naquele dia; não garante nada para o futuro.
