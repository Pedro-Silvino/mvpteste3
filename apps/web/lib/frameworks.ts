import { NEED_IDS, type NeedId, type Profile } from "./profiles";

// Frameworks de avaliação que a empresa marca no painel. A LGPD é a base de todos e nunca sai. As portas verticais futuras
// (cartório, corretor...) só pré-selecionam estes mesmos itens por regra: a escolha cai em `organizations.frameworks`.
export type FrameworkId = NeedId;
export const FRAMEWORKS: { id: FrameworkId; label: string; hint: string }[] = [
  { id: "lgpd", label: "LGPD", hint: "Proteção de dados pessoais. Vale para toda empresa e já vem marcada." },
  { id: "ciberseguro", label: "Ciberseguro", hint: "Para quem vai responder ao questionário de uma seguradora." },
  { id: "provimento_cnj", label: "Provimento do CNJ (cartórios)", hint: "Para cartórios. O texto oficial ainda não está na biblioteca." },
];

// Aceita qualquer coisa e devolve uma lista válida: só ids conhecidos, sem repetição, na ordem canônica, sempre com LGPD.
export function normalizeFrameworks(input: unknown): FrameworkId[] {
  const picked = new Set(Array.isArray(input) ? input.filter((x): x is string => typeof x === "string") : []);
  return NEED_IDS.filter((id) => id === "lgpd" || picked.has(id));
}

// O que vale para a empresa: a escolha dela, ou a regra da porta de entrada, ou só a LGPD.
export function resolveFrameworks(stored: unknown, profile: Pick<Profile, "needs"> | null): FrameworkId[] {
  if (Array.isArray(stored) && stored.length > 0) return normalizeFrameworks(stored);
  return normalizeFrameworks(profile?.needs ?? []);
}

// Regra de pré-seleção no cadastro: a atividade e quem indicou decidem o que já vem marcado. A pessoa pode ajustar.
// Futuras páginas verticais entram aqui como mais uma regra (atividade -> frameworks), sem mexer no resto.
const SECTOR_RULES: Record<string, FrameworkId[]> = { cartorio: ["provimento_cnj"] };

export function defaultFrameworksFor(i: { sector: string; referredByBroker: boolean }): FrameworkId[] {
  const picked: FrameworkId[] = [...(SECTOR_RULES[i.sector] ?? [])];
  if (i.referredByBroker) picked.push("ciberseguro");
  return normalizeFrameworks(picked);
}
