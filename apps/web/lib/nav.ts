import { isGuidedPlan } from "./plans";

export type IconName = "home" | "shield" | "report" | "plans" | "kits" | "evidence" | "answers" | "building" | "agent" | "alert";
export type NavItem = { href: string; label: string; icon: IconName; only?: "guided" | "scale" };
export type NavGroup = { title: string; items: readonly NavItem[]; only?: "scale" };

// Painel menu, grouped so the sidebar stays short. SOS is pinned apart; company data and answers live in the profile menu.
const GROUPS: readonly NavGroup[] = [
  {
    title: "Principal",
    items: [
      { href: "/painel", label: "Visão geral", icon: "home" },
      { href: "/executivo", label: "Relatório executivo", icon: "report" },
      { href: "/painel/riscos", label: "Riscos", icon: "shield" },
      { href: "/painel/relatorio", label: "Relatório", icon: "report" },
      { href: "/painel/planos", label: "Planos", icon: "plans" },
    ],
  },
  {
    title: "Provas e documentos",
    items: [
      { href: "/painel/evidencias", label: "Evidências", icon: "evidence" },
      { href: "/painel/documentos", label: "Documentos", icon: "kits" },
      { href: "/painel/dossie", label: "Dossiê", icon: "report", only: "guided" },
      { href: "/painel/agente", label: "Coletor", icon: "agent" },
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

export const SOS_ITEM: NavItem = { href: "/painel/sos", label: "SOS", icon: "alert" };

export const PROFILE_LINKS = [
  { href: "/painel/empresa", label: "Dados da empresa" },
  { href: "/painel/respostas", label: "Minhas respostas" },
] as const;

export function visibleGroups(plan: string, isPartner = false): NavGroup[] {
  const groups = isPartner ? [...GROUPS.slice(0, 2), CLIENTS_GROUP, ...GROUPS.slice(2)] : GROUPS;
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

// Groups that start expanded: what the person left open (or just the first group) plus the one holding the current page.
export function openGroups(groups: readonly NavGroup[], path: string, saved: string[] | null): string[] {
  const base = saved ?? groups.slice(0, 1).map((g) => g.title);
  const current = groups.find((g) => g.items.some((i) => matches(path, i.href)))?.title;
  const known = base.filter((t) => groups.some((g) => g.title === t));
  return current && !known.includes(current) ? [...known, current] : known;
}

