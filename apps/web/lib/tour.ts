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
    title: "Sua nota de maturidade",
    text: "A Visão geral mostra a nota do diagnóstico. Ela junta o que você respondeu com checagens automáticas do seu site e do seu e-mail, feitas só com consultas públicas.",
    target: "/painel",
    action: "Clique em Visão geral",
  },
  {
    emoji: "🧭",
    title: "Riscos e como resolver",
    text: "Em Riscos ficam os pontos que mais pedem atenção. Cada um vem com um passo a passo curto, sem jargão. Termo técnico sempre aparece com uma explicação.",
    target: "/painel/riscos",
    action: "Clique em Riscos",
  },
  {
    emoji: "📄",
    title: "Relatório e planos",
    text: "O resumo em PDF é gratuito. Em Planos você pede uma proposta: auditoria com um profissional ou a plataforma guiada, com evidências, documentos e dossiê para a seguradora.",
    target: "/painel/planos",
    action: "Clique em Planos",
  },
  {
    emoji: "🗂️",
    title: "Evidências",
    text: "Nos planos guiados, você envia prints e arquivos que comprovam cada controle. Cada arquivo recebe data e um código de verificação (SHA-256), que mostra se ele foi alterado depois.",
    target: "/painel/evidencias",
    action: "Clique em Evidências",
  },
  {
    emoji: "🚨",
    title: "Se algo der errado",
    text: "O botão SOS abre um chamado para a equipe DataDops com os primeiros passos. Você pode rever este tutorial quando quiser, em Ver tutorial, no menu.",
    target: "/painel/sos",
    action: "Clique em SOS",
  },
];

export function tourStorageKey(orgId: string): string {
  return `sentinela:tour:v1:${orgId}`;
}
