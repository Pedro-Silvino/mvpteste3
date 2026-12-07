import { isGuidedPlan } from "./plans";

export type IconName = "home" | "shield" | "report" | "plans" | "kits" | "evidence" | "answers" | "building" | "agent" | "alert";
export type NavItem = { href: string; label: string; icon: IconName; only?: "guided" | "scale" };
export type NavGroup = { title: string; items: readonly NavItem[]; only?: "scale" };

// Painel menu: four entries here plus the SOS button pinned apart = five. The pages that left the menu (Riscos, Respostas,
// Relatório, Evidências, Planos...) still exist and are reached by shortcuts inside these pages and by the profile menu.
const GROUPS: readonly NavGroup[] = [
  {
    title: "Principal",
    items: [
      { href: "/painel", label: "Prontidão Cyber", icon: "home" },
      { href: "/painel/agente", label: "Verificação Técnica", icon: "agent" },
      { href: "/painel/documentos", label: "Dossiê & Documentos", icon: "kits" },
      { href: "/painel/empresa", label: "Empresa & Plano", icon: "building" },
    ],
  },
  {
    title: "Cadeia de fornecedores",
    only: "scale",
    items: [
      { href: "/painel/cofre", label: "Cofre", icon: "evidence" },
      { href: "/painel/questionarios", label: "Questionários", icon: "answers" },
      { href: "/painel/fornecedores", label: "Fornecedores", icon: "building" },
    ],
  },
];

// Only for brokers and MSPs: the portfolio lives in /corretor.
const CLIENTS_GROUP: NavGroup = {
  title: "Meus clientes",
  items: [
    { href: "/corretor", label: "Carteira de clientes", icon: "building" },
    { href: "/corretor/cliente/novo", label: "Novo cliente", icon: "answers" },
  ],
};

export const SOS_ITEM: NavItem = { href: "/painel/sos", label: "SOS - Incidente cibernético", icon: "alert" };

export const PROFILE_LINKS = [
  { href: "/painel/configuracao", label: "Configuração" },
  { href: "/painel/respostas", label: "Minhas respostas" },
  { href: "/painel/planos", label: "Planos e assinatura" },
] as const;

export function visibleGroups(plan: string, isPartner = false): NavGroup[] {
  const groups = isPartner ? [GROUPS[0], CLIENTS_GROUP, ...GROUPS.slice(1)] : GROUPS;
  return groups.filter((g) => !g.only || plan === "scale")
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => !i.only || (i.only === "guided" ? isGuidedPlan(plan) : plan === "scale")),
    }))
    .filter((g) => g.items.length > 0);
}

const matches = (path: string, href: string) => (href === "/painel" ? path === "/painel" : path.startsWith(href));

// Which group holds a route (null when none does).
export function groupOf(groups: readonly NavGroup[], route: string): string | null {
  return groups.find((g) => g.items.some((i) => i.href === route))?.title ?? null;
}

// The first group (Principal) is always open. Of the others only one is open at a time: the one holding the current page,
// or else the one the person chose last.
export function openSecondary(groups: readonly NavGroup[], path: string, saved: string | null): string | null {
  const secondary = groups.slice(1);
  const current = secondary.find((g) => g.items.some((i) => matches(path, i.href)))?.title;
  if (current) return current;
  return saved && secondary.some((g) => g.title === saved) ? saved : null;
}

export function toggleSecondary(open: string | null, title: string): string | null {
  return open === title ? null : title;
}

// Shortcuts inside the five entries: the pages that left the sidebar stay one click away.
export type Shortcut = { href: string; label: string; hint: string };

// Só o que serve de verdade: cada item some quando a pessoa ainda não pode usá-lo (veja usefulShortcuts).
export type ShortcutNeed = "evidence" | "guided";
export type DocShortcut = Shortcut & { needs?: ShortcutNeed };
export const DOCUMENT_SHORTCUTS: readonly DocShortcut[] = [
  { href: "/painel/relatorio/arquivo", label: "Baixar o relatório completo em PDF", hint: "Retrato na data da coleta." },
  { href: "/painel/evidencias", label: "Cofre de evidências", hint: "Prints e arquivos com data e código de verificação.", needs: "evidence" },
  { href: "/painel/dossie", label: "Dossiê para a seguradora", hint: "Resumo dos controles que a seguradora costuma perguntar.", needs: "guided" },
  { href: "/painel/relatorio", label: "Relatório e histórico", hint: "O seu diagnóstico guardado e os relatórios anteriores." },
  { href: "/executivo", label: "Relatório executivo", hint: "Nota, riscos e checagem externa explicados." },
];

export function usefulShortcuts<T extends DocShortcut>(items: readonly T[], can: { guided: boolean; evidence: boolean }): T[] {
  return items.filter((s) => !s.needs || (s.needs === "guided" ? can.guided : can.evidence));
}

export const COMPANY_SHORTCUTS: readonly Shortcut[] = [
  { href: "/painel/planos", label: "Gerenciar assinatura e plano", hint: "Ver o plano atual e as opções." },
  { href: "/painel/configuracao", label: "Configuração da empresa", hint: "CNPJ, porte e setor." },
];
