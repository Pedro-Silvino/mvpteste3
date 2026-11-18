// "Pacote de subscrição" do corretor: os requisitos que o subscritor costuma olhar e um parecer técnico em texto puro para colar na cotação.
// Retrato na data da checagem; não é parecer jurídico nem garantia (CLAUDE.md §5). O corretor só recebe o que o cliente compartilhou:
// CNPJ e razão social não vêm (a base de compartilhamento não os inclui), então o parecer manda pedi-los ao cliente.
import { bandFor } from "./result";
import { evaluateReadiness, LEVEL_LABEL, type ControlStatus } from "./readiness";

export type PackageInput = {
  name: string;
  domain: string | null;
  sector: string | null;
  employeesRange: string | null;
  score: number | null;
  completedAt: string | null;
  controls: Record<string, ControlStatus | undefined>;
  evidenceControls: readonly string[];
  externalChecks: Record<string, string> | null;
};

export type RequirementStatus = "ok" | "parcial" | "pendente" | "sem_dado";
export type Requirement = { id: "mfa" | "backup" | "externa" | "governanca"; label: string; status: RequirementStatus; detail: string };

export const REQUIREMENT_STATUS_LABEL: Record<RequirementStatus, string> = { ok: "Em dia", parcial: "Parcial", pendente: "Pendente", sem_dado: "Sem dado" };

const CHECK_LABEL: Record<string, string> = {
  X01: "SPF",
  X02: "DMARC",
  X03: "DKIM",
  X04: "Certificado do site",
  X05: "Redirecionamento para HTTPS",
  X06: "Cabeçalhos de segurança",
};
const CHECK_STATUS_LABEL: Record<string, string> = { ok: "em ordem", parcial: "atenção", falha: "problema", sem_dado: "sem leitura" };

function fromControls(statuses: (ControlStatus | undefined)[]): RequirementStatus {
  const s = statuses.map((x) => x ?? "sem_dado");
  if (s.includes("nao_atende")) return "pendente";
  if (s.every((x) => x === "atende")) return "ok";
  if (s.every((x) => x === "sem_dado")) return "sem_dado";
  return "parcial";
}

function externalStatus(checks: Record<string, string> | null): RequirementStatus {
  const s = [checks?.X04, checks?.X05].map((x) => x ?? "sem_dado");
  if (s.includes("falha")) return "pendente";
  if (s.every((x) => x === "ok")) return "ok";
  if (s.every((x) => x === "sem_dado")) return "sem_dado";
  return "parcial";
}

const brDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function buildInsurerPackage(i: PackageInput): { requirements: Requirement[]; parecer: string } {
  const proved = new Set(i.evidenceControls);
  const proof = (ids: string[]) => (ids.every((c) => proved.has(c)) ? "prova guardada" : "sem prova guardada");

  const requirements: Requirement[] = [
    {
      id: "mfa",
      label: "Verificação em duas etapas (MFA) em contas críticas",
      status: fromControls([i.controls.C03]),
      detail: `Controle C03, ${proof(["C03"])}.`,
    },
    {
      id: "backup",
      label: "Backup com cópia separada e teste de restauração",
      status: fromControls([i.controls.C06, i.controls.C07]),
      detail: `Controles C06 e C07, ${proof(["C06", "C07"])}.`,
    },
    {
      id: "externa",
      label: "Superfície externa (certificado do site e redirecionamento para HTTPS)",
      status: externalStatus(i.externalChecks),
      detail: "As portas (por exemplo RDP e SMB) não são verificadas nesta checagem pública; isso só é feito com autorização assinada.",
    },
    {
      id: "governanca",
      label: "Governança: designação do responsável, política de segurança e plano de incidente",
      status: fromControls([i.controls.C01, i.controls.C02, i.controls.C12]),
      detail: `Controles C01, C02 e C12, ${proof(["C01", "C02", "C12"])}.`,
    },
  ];

  const readiness = evaluateReadiness(i.controls, i.evidenceControls);
  const met = Object.values(i.controls).filter((s) => s === "atende").length;
  const total = Object.keys(i.controls).length;
  const lines: string[] = [
    "RESUMO TÉCNICO PARA COTAÇÃO DE CIBERSEGURO (retrato na data da coleta)",
    "",
    `Empresa: ${i.name}${i.domain ? ` (${i.domain})` : ""}`,
    `Setor e porte: ${i.sector ?? "não informado"}, ${i.employeesRange ? `${i.employeesRange} funcionários` : "porte não informado"}`,
    "CNPJ e razão social: peça ao cliente; não são compartilhados com o corretor.",
    "",
    i.score === null
      ? "Nota de maturidade: nota ainda não calculada."
      : `Nota de maturidade: ${i.score}/100 (${bandFor(i.score).label}). Selo: Autoavaliada (respostas da empresa e checagens automáticas).`,
    `Diagnóstico concluído em: ${i.completedAt ? brDate(i.completedAt) : "ainda não concluído"}.`,
    `Preparo para a cotação: ${LEVEL_LABEL[readiness.level]} (${readiness.essentialsMet} de ${readiness.essentialsTotal} controles essenciais em dia e ${readiness.essentialsWithEvidence} com prova guardada).`,
    total > 0 ? `Controles em dia: ${met} de ${total} da Base 12.` : "Controles em dia: sem diagnóstico.",
    "",
    "Requisitos de subscrição:",
    ...requirements.map((r) => `- ${r.label}: ${REQUIREMENT_STATUS_LABEL[r.status]}. ${r.detail}`),
    "",
    "Checagem pública do site e do e-mail (6 pontos):",
    ...Object.entries(CHECK_LABEL).map(([id, label]) => `- ${label}: ${CHECK_STATUS_LABEL[i.externalChecks?.[id] ?? "sem_dado"] ?? "sem leitura"}`),
    "",
    "Observação: a DataDops não é corretora nem seguradora. Retrato do ambiente na data da coleta. Não substitui análise jurídica nem garante aceitação ou indenização por seguradora. As declarações feitas à seguradora são de responsabilidade da empresa.",
  ];
  return { requirements, parecer: lines.join("\n") };
}
