import { z } from "zod";

// Quick request to the specialised team. The client picks a service; only incident response asks what happened.
// Everything is a closed option except contact and one short free text, so the team gets a readable summary and the
// client is not asked to write an essay in the middle of an incident.
export const SOS_SERVICES = [
  { value: "incident", label: "Resposta a incidentes", hint: "Ataque, invasão, golpe ou vazamento. Atendimento prioritário." },
  { value: "training", label: "Treinamento", hint: "Preparar a equipe contra golpes e ataques." },
  { value: "audit", label: "Auditoria", hint: "Verificação detalhada dos controles, com um profissional." },
  { value: "consulting", label: "Consultoria", hint: "Orientação para melhorar a segurança e responder a clientes e seguradoras." },
] as const;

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
  { value: "agora", label: "Agora" },
  { value: "hoje", label: "Hoje" },
  { value: "dias", label: "Últimos dias" },
  { value: "nao_sei", label: "Não sei" },
] as const;

export const SOS_AFFECTED = [
  { value: "email", label: "E-mail" },
  { value: "computadores", label: "Computadores" },
  { value: "servidor", label: "Servidor ou arquivos" },
  { value: "sistema", label: "Sistema (ERP)" },
  { value: "site", label: "Site" },
  { value: "nuvem", label: "Nuvem" },
  { value: "celular", label: "Celulares" },
  { value: "financeiro", label: "Contas e pagamentos" },
] as const;

export const SOS_DONE = [
  { value: "desconectei", label: "Desconectei da rede" },
  { value: "senhas", label: "Troquei senhas" },
  { value: "banco", label: "Avisei o banco" },
  { value: "seguradora", label: "Avisei a seguradora" },
  { value: "respondi", label: "Respondi ou paguei aos golpistas" },
] as const;

const values = <T extends readonly { value: string }[]>(o: T) => o.map((x) => x.value) as [T[number]["value"], ...T[number]["value"][]];
const label = (o: readonly { value: string; label: string }[], v: string | undefined) => o.find((x) => x.value === v)?.label ?? v ?? "";
const list = (o: readonly { value: string; label: string }[], vs: string[]) => vs.map((v) => label(o, v)).join(", ");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

export const sosSchema = z
  .object({
    service: z.enum(values(SOS_SERVICES), { message: "Escolha o que você precisa." }),
    type: z.enum(values(SOS_TYPES)).optional(),
    when: z.enum(values(SOS_WHEN)).optional(),
    affected: z.array(z.enum(values(SOS_AFFECTED))).max(8).default([]),
    done: z.array(z.enum(values(SOS_DONE))).max(5).default([]),
    name: z.string().trim().min(2, "Informe o seu nome.").max(80),
    phone: z
      .string()
      .transform((v) => v.replace(/\D/g, ""))
      .refine((v) => v.length >= 10 && v.length <= 13, "Informe um telefone com DDD, de preferência com WhatsApp."),
    details: z.string().trim().max(600, "Máximo de 600 caracteres.").default(""),
  })
  .superRefine((a, ctx) => {
    if (a.service !== "incident") return;
    if (!a.type) ctx.addIssue({ code: "custom", path: ["type"], message: "Escolha o que aconteceu." });
    if (!a.when) ctx.addIssue({ code: "custom", path: ["when"], message: "Diga quando foi." });
  });

export type SosAnswers = z.infer<typeof sosSchema>;

export const isIncident = (a: Pick<SosAnswers, "service">): boolean => a.service === "incident";

// Stored in incidents.description (max 2000) and forwarded to the team's WhatsApp by the worker. Free text is flattened
// to one line so nobody can forge extra labelled lines.
export function buildSosDescription(a: SosAnswers): string {
  const lines = [`Serviço: ${label(SOS_SERVICES, a.service)}`];
  if (isIncident(a)) {
    lines.push(`Tipo: ${label(SOS_TYPES, a.type)}`, `Quando: ${label(SOS_WHEN, a.when)}`);
    if (a.affected.length) lines.push(`Afetado: ${list(SOS_AFFECTED, a.affected)}`);
    if (a.done.length) lines.push(`Já fez: ${list(SOS_DONE, a.done)}`);
  }
  lines.push(`Contato: ${oneLine(a.name).slice(0, 80)} · ${a.phone}`);
  lines.push(`Detalhes: ${a.details ? oneLine(a.details).slice(0, 600) : "não informado"}`);
  return lines.join("\n").slice(0, 2000);
}

// Popup shown before the options.
export const SOS_INTRO = [
  "O SOS não é suporte técnico nem tira dúvidas sobre o painel.",
  "Ele é para incidente cibernético: ataque, invasão, golpe, vazamento ou sequestro de dados. Também dá acesso a treinamento, auditoria e consultoria.",
  "Ao enviar, uma equipe especializada da DataDops é acionada e entra em contato com você.",
] as const;

export const SOS_READ_SECONDS = 5;
