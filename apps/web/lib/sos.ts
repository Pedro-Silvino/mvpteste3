import { z } from "zod";

// Light questionnaire of the SOS call. Everything is a closed option except contact and one short free text, so the
// team gets a readable summary and the client is not asked to write an essay in the middle of an incident.
export const SOS_TYPES = [
  { value: "ransomware", label: "Arquivos criptografados ou pedido de resgate" },
  { value: "conta", label: "E-mail ou conta invadida" },
  { value: "fraude", label: "Golpe ou fraude (pagamento desviado, boleto ou e-mail falso)" },
  { value: "vazamento", label: "Vazamento ou perda de dados" },
  { value: "site", label: "Site fora do ar ou alterado" },
  { value: "dispositivo", label: "Computador ou celular perdido ou roubado" },
  { value: "outro", label: "Outro, ou não sei dizer" },
] as const;

export const SOS_WHEN = [
  { value: "agora", label: "Está acontecendo agora" },
  { value: "hoje", label: "Hoje" },
  { value: "dias", label: "Nos últimos dias" },
  { value: "nao_sei", label: "Não sei dizer" },
] as const;

export const SOS_AFFECTED = [
  { value: "email", label: "E-mail" },
  { value: "computadores", label: "Computadores" },
  { value: "servidor", label: "Servidor ou arquivos da rede" },
  { value: "sistema", label: "Sistema de gestão (ERP)" },
  { value: "site", label: "Site ou loja virtual" },
  { value: "nuvem", label: "Nuvem (Google, Microsoft, etc.)" },
  { value: "celular", label: "Celulares" },
  { value: "financeiro", label: "Contas bancárias ou pagamentos" },
] as const;

export const SOS_DONE = [
  { value: "desconectei", label: "Desconectei os equipamentos da rede" },
  { value: "senhas", label: "Troquei senhas" },
  { value: "banco", label: "Avisei o banco" },
  { value: "seguradora", label: "Avisei a seguradora ou o corretor" },
  { value: "respondi", label: "Respondi ou paguei aos golpistas" },
  { value: "nada", label: "Ainda não fiz nada" },
] as const;

export const SOS_NEED = [
  { value: "conter", label: "Conter o problema agora" },
  { value: "investigar", label: "Entender o que aconteceu" },
  { value: "recuperar", label: "Recuperar sistemas e dados" },
  { value: "juridico", label: "Orientação sobre LGPD e comunicações" },
  { value: "seguro", label: "Apoio com a seguradora" },
  { value: "orientacao", label: "Só preciso de orientação" },
] as const;

export const SOS_BESTTIME = [
  { value: "qualquer", label: "Qualquer horário" },
  { value: "manha", label: "Manhã" },
  { value: "tarde", label: "Tarde" },
  { value: "noite", label: "Noite" },
] as const;

const values = <T extends readonly { value: string }[]>(o: T) => o.map((x) => x.value) as [T[number]["value"], ...T[number]["value"][]];
const label = (o: readonly { value: string; label: string }[], v: string) => o.find((x) => x.value === v)?.label ?? v;
const list = (o: readonly { value: string; label: string }[], vs: string[]) => (vs.length ? vs.map((v) => label(o, v)).join(", ") : "não informado");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

export const sosSchema = z.object({
  type: z.enum(values(SOS_TYPES), { message: "Escolha o que aconteceu." }),
  when: z.enum(values(SOS_WHEN), { message: "Diga quando foi." }),
  affected: z.array(z.enum(values(SOS_AFFECTED))).max(8),
  done: z.array(z.enum(values(SOS_DONE))).max(6),
  need: z.array(z.enum(values(SOS_NEED))).min(1, "Escolha pelo menos uma opção.").max(6),
  name: z.string().trim().min(2, "Informe o seu nome.").max(80),
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v.length >= 10 && v.length <= 13, "Informe um telefone com DDD, de preferência com WhatsApp."),
  besttime: z.enum(values(SOS_BESTTIME)),
  details: z.string().trim().max(600, "Máximo de 600 caracteres.").default(""),
});

export type SosAnswers = z.infer<typeof sosSchema>;

// Stored in incidents.description (max 2000) and forwarded to the team's WhatsApp by the worker. Free text is flattened
// to one line so nobody can forge extra labelled lines.
export function buildSosDescription(a: SosAnswers): string {
  const lines = [
    `Tipo: ${label(SOS_TYPES, a.type)}`,
    `Quando: ${label(SOS_WHEN, a.when)}`,
    `Afetado: ${list(SOS_AFFECTED, a.affected)}`,
    `Já fez: ${list(SOS_DONE, a.done)}`,
    `Precisa de: ${list(SOS_NEED, a.need)}`,
    `Contato: ${oneLine(a.name).slice(0, 80)} · ${a.phone} · ${label(SOS_BESTTIME, a.besttime)}`,
    `Detalhes: ${a.details ? oneLine(a.details).slice(0, 600) : "não informado"}`,
  ];
  return lines.join("\n").slice(0, 2000);
}

// Popup shown before the questionnaire.
export const SOS_INTRO = [
  "O SOS não é suporte técnico nem tira dúvidas sobre o painel.",
  "Ele é para incidente cibernético: ataque, invasão, golpe, vazamento ou sequestro de dados, acontecendo ou recém-acontecido.",
  "Ao abrir o chamado, uma equipe especializada da DataDops é acionada e entra em contato com você.",
  "Responda um questionário rápido: quanto mais claro o que aconteceu, mais rápido a equipe age. Não escreva senhas.",
] as const;

export const SOS_READ_SECONDS = 8;
