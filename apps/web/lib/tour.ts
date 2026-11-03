export type TourStep = { title: string; text: string };

export const TOUR_STEPS: readonly TourStep[] = [
  {
    title: "Bem-vindo ao Sentinela",
    text: "Aqui você vê, em linguagem simples, como está a segurança digital da sua empresa e o que fazer primeiro. Leva menos de um minuto conhecer o painel.",
  },
  {
    title: "Sua nota de maturidade",
    text: "A visão geral mostra a nota do diagnóstico. Ela junta o que você respondeu com checagens automáticas do seu site e do seu e-mail, feitas só com consultas públicas.",
  },
  {
    title: "Riscos e como resolver",
    text: "Em Riscos você vê os pontos que mais pedem atenção. Cada um vem com um passo a passo curto, sem jargão. Termo técnico sempre aparece com uma explicação.",
  },
  {
    title: "Relatório e planos",
    text: "O resumo em PDF é gratuito. Nos Planos você pede uma proposta: auditoria com um profissional ou a plataforma guiada, com evidências, documentos e dossiê para a seguradora.",
  },
  {
    title: "Evidências e documentos",
    text: "Nos planos guiados, você envia prints e arquivos que comprovam cada controle. Cada arquivo recebe data e um código de verificação (SHA-256). Também geramos modelos de política e de plano de incidente.",
  },
  {
    title: "Se algo der errado",
    text: "O botão SOS abre um chamado para a equipe DataDops com os primeiros passos. Você pode rever este tutorial quando quiser, em Ver tutorial, no menu.",
  },
];

export function tourStorageKey(orgId: string): string {
  return `sentinela:tour:v1:${orgId}`;
}
