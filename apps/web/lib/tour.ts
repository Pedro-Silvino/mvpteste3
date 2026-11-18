// `target` is the painel route of the menu item the step highlights (matched by data-tour in the sidebar).
export type TourStep = { emoji: string; title: string; text: string; target?: string; action?: string };

export const TOUR_STEPS: readonly TourStep[] = [
  {
    emoji: "👋",
    title: "Bem-vindo ao Sentinela",
    text: "Aqui você vê, em linguagem simples, como está a segurança digital da sua empresa e o que fazer primeiro. Vamos te mostrar o painel em menos de um minuto.",
  },
  {
    emoji: "📊",
    title: "Relatório executivo",
    text: "Aqui está o retrato completo: sua nota de maturidade, os riscos a que a empresa está exposta e a checagem externa do site e do e-mail, explicada passo a passo: o que foi feito, o que encontramos e o que significa.",
    target: "/painel",
    action: "Clique em Prontidão Cyber",
  },
  {
    emoji: "🧭",
    title: "Riscos e como resolver",
    text: "Na Prontidão Cyber, em Riscos, ficam os pontos que mais pedem atenção. Cada um vem com um passo a passo curto, sem jargão. Termo técnico sempre aparece com uma explicação.",
    target: "/painel",
    action: "Clique em Prontidão Cyber",
  },
  {
    emoji: "📄",
    title: "Relatório e planos",
    text: "O resumo em PDF é gratuito. Em Empresa & Plano você gerencia o plano e pede uma proposta: auditoria com um profissional ou a plataforma guiada, com evidências, documentos e dossiê para a seguradora.",
    target: "/painel/empresa",
    action: "Clique em Empresa & Plano",
  },
  {
    emoji: "🗂️",
    title: "Evidências",
    text: "Nos planos guiados, você envia prints e arquivos que comprovam cada controle. Cada arquivo recebe data e um código de verificação (SHA-256), que mostra se ele foi alterado depois.",
    target: "/painel/documentos",
    action: "Clique em Dossiê & Documentos",
  },
  {
    emoji: "🚨",
    title: "Se houver um incidente",
    text: "O SOS não é suporte: é para incidente cibernético. Ele aciona uma equipe especializada da DataDops, depois de um questionário rápido sobre o que aconteceu. Você pode rever este tutorial quando quiser, em Ver tutorial, no menu.",
    target: "/painel/sos",
    action: "Clique em SOS",
  },
];

export function tourStorageKey(orgId: string): string {
  return `sentinela:tour:v1:${orgId}`;
}

// Same tour for the broker/MSP panel: the highlighted spots are marked with data-tour="partner:..." in the panel.
export const PARTNER_TOUR_STEPS: readonly TourStep[] = [
  {
    emoji: "👋",
    title: "Bem-vindo ao painel da sua carteira",
    text: "Aqui você acompanha os clientes que vieram pelo seu link e também pode fazer a parte do cliente, quando ele pedir. Vamos ver como funciona em menos de um minuto.",
  },
  {
    emoji: "🏢",
    title: "Sua própria empresa",
    text: "Você também passa pelo diagnóstico e por todo o processo de uma empresa comum: nota, riscos, relatório e planos. Para trocar entre a carteira e a sua empresa, use o menu do perfil (☰).",
    target: "partner:minha-empresa",
    action: "Veja o cartão destacado",
  },
  {
    emoji: "🔗",
    title: "Convide um novo cliente",
    text: "Este é o seu link de indicação. Copie, ou envie por WhatsApp e e-mail com a mensagem pronta. Quem abrir o link faz o diagnóstico já ligado à sua carteira.",
    target: "partner:convite",
    action: "Veja o cartão destacado",
  },
  {
    emoji: "🧑‍💼",
    title: "Faça a parte do cliente",
    text: "Se o cliente preferir, você responde o questionário por ele. A empresa entra na sua carteira, e você acompanha tudo daqui. Use sempre com a autorização do cliente.",
    target: "partner:novo",
    action: "Clique em Diagnóstico para um cliente",
  },
  {
    emoji: "📈",
    title: "Resumo da carteira",
    text: "Estes números mostram quantos clientes você tem, quantos concluíram o diagnóstico, quantos autorizaram você a ver o resultado e quantos estão prontos para responder à seguradora.",
    target: "partner:resumo",
    action: "Veja os números",
  },
  {
    emoji: "🗒️",
    title: "Meus clientes",
    text: "A lista mostra primeiro quem mais precisa de atenção. Você vê a nota e as provas de um cliente depois que ele autorizar. Nos clientes que você criou, abra o painel dele e continue o trabalho.",
    target: "partner:clientes",
    action: "Veja a lista",
  },
  {
    emoji: "🎉",
    title: "Tudo pronto",
    text: "Você pode rever este tutorial quando quiser, no menu do seu perfil (☰), em Ver tutorial. A DataDops não é corretora nem seguradora: o painel mostra o retrato do ambiente do cliente.",
  },
];

export function partnerTourStorageKey(partnerCode: string): string {
  return `sentinela:tour:partner:v1:${partnerCode}`;
}
