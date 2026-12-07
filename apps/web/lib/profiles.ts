import { z } from "zod";
import type { PlanId } from "./plans";

// Destination profiles (D49): same product, four doors. Texts only: questions and score are identical for everyone.
// Unknown, absent or invalid profile => null => the current version of the product (safe default).
// Honest scope (D57): 6 public checks. No prices here (D48 owns prices). Forbidden phrases: docs/referencias/frases-proibidas.md.
export const PROFILE_IDS = ["empresa", "cliente-corretor", "cartorio", "corretor", "msp"] as const;
// Necessidade de cada porta. LGPD é a base de todos; as outras dependem de quem a pessoa é.
export const NEED_IDS = ["lgpd", "ciberseguro", "provimento_cnj"] as const;
export type NeedId = (typeof NEED_IDS)[number];
export type ProfileId = (typeof PROFILE_IDS)[number];

const internalHref = z.string().regex(/^\/[A-Za-z0-9/_?=&.-]*$/, "internal link only");
const link = z.object({ label: z.string().min(1).max(80), href: internalHref });

export const profileSchema = z.object({
  id: z.enum(PROFILE_IDS),
  label: z.string().min(1).max(60),
  title: z.string().min(1).max(160),
  intro: z.string().min(1).max(400),
  bullets: z.array(z.string().min(1).max(200)).min(2).max(5),
  cta: link,
  isPartner: z.boolean(),
  needs: z.array(z.enum(NEED_IDS)).min(1).max(3),
  tutorial: z.array(z.object({ title: z.string().min(1).max(80), text: z.string().min(1).max(220) })).min(3).max(6),
  shortcuts: z.array(link).max(5),
  highlightedPlan: z.enum(["express", "core", "pro", "scale"] satisfies PlanId[]),
});
export type Profile = z.infer<typeof profileSchema>;

const SCOPE_NOTE = "Hoje são 6 checagens públicas (SPF, DKIM, DMARC, certificado do site, HTTPS e cabeçalhos da página inicial).";

export const PROFILES: Record<ProfileId, Profile> = {
  empresa: {
    id: "empresa",
    label: "Empresa",
    title: "Descubra em 15 minutos como está a segurança da sua empresa.",
    intro: "Perguntas em linguagem simples e uma checagem pública do seu site e do seu e-mail. Você recebe uma nota de maturidade e um relatório.",
    bullets: [
      "Diagnóstico gratuito, sem cartão.",
      SCOPE_NOTE,
      "Relatório em PDF com o que fazer primeiro.",
    ],
    cta: { label: "Fazer o diagnóstico gratuito", href: "/comecar?perfil=empresa" },
    isPartner: false,
    needs: ["lgpd"],
    tutorial: [
      { title: "Informe o seu domínio", text: "É o endereço do seu site ou do seu e-mail. Usamos só consultas públicas." },
      { title: "Responda às perguntas", text: "Em linguagem de dono, sem jargão. Leva cerca de 15 minutos." },
      { title: "Leia o relatório", text: "Veja a nota e as três coisas para resolver primeiro." },
    ],
    shortcuts: [
      { label: "Relatório", href: "/painel/relatorio" },
      { label: "Respostas", href: "/painel/respostas" },
      { label: "Planos", href: "/painel/planos" },
    ],
    highlightedPlan: "core",
  },
  cartorio: {
    id: "cartorio",
    label: "Cartório",
    title: "Veja como o seu cartório está em segurança da informação e em proteção de dados.",
    intro: "O mesmo diagnóstico gratuito, com o painel voltado ao que o cartório precisa organizar: a LGPD, que vale para todos, e o provimento do CNJ sobre segurança da informação.",
    bullets: [
      "Diagnóstico gratuito, sem cartão, com nota de maturidade e relatório em PDF.",
      "Painel com a LGPD e o provimento do CNJ lado a lado; o texto oficial ainda não está na nossa biblioteca de referência.",
      SCOPE_NOTE,
    ],
    cta: { label: "Fazer o diagnóstico do cartório", href: "/comecar?perfil=cartorio" },
    isPartner: false,
    needs: ["lgpd", "provimento_cnj"],
    tutorial: [
      { title: "Informe o domínio do cartório", text: "É o endereço do site ou do e-mail do cartório. Usamos só consultas públicas." },
      { title: "Responda às perguntas", text: "Em linguagem direta, sem jargão. Leva cerca de 15 minutos." },
      { title: "Veja o que organizar primeiro", text: "O painel separa o que é LGPD e o que é do provimento, com as provas que você pode guardar." },
    ],
    shortcuts: [
      { label: "Relatório", href: "/painel/relatorio" },
      { label: "Documentos", href: "/painel/documentos" },
      { label: "Evidências", href: "/painel/evidencias" },
    ],
    highlightedPlan: "pro",
  },
  "cliente-corretor": {
    id: "cliente-corretor",
    label: "Cliente de corretor",
    title: "Veja como está a sua empresa antes de responder ao questionário da seguradora.",
    intro: "O mesmo diagnóstico gratuito, no seu tempo. Você pode escolher compartilhar o resultado com quem indicou o Sentinela e retirar a autorização quando quiser.",
    bullets: [
      "Nota de maturidade e relatório em PDF.",
      "As provas que costumam ser pedidas ficam organizadas no painel.",
      SCOPE_NOTE,
    ],
    cta: { label: "Fazer o diagnóstico gratuito", href: "/comecar?perfil=cliente-corretor" },
    isPartner: false,
    needs: ["lgpd", "ciberseguro"],
    tutorial: [
      { title: "Informe o seu domínio", text: "É o endereço do seu site ou do seu e-mail." },
      { title: "Decida o que compartilhar", text: "Quem indicou só vê o resultado se você autorizar." },
      { title: "Responda e guarde as provas", text: "Prints e arquivos com data e código de verificação." },
    ],
    shortcuts: [
      { label: "Relatório", href: "/painel/relatorio" },
      { label: "Evidências", href: "/painel/evidencias" },
      { label: "Dossiê", href: "/painel/dossie" },
    ],
    highlightedPlan: "pro",
  },
  corretor: {
    id: "corretor",
    label: "Corretor",
    title: "Saiba quais clientes estão preparados para a cotação de ciberseguro.",
    intro: "Faça o diagnóstico da sua própria corretora e acompanhe o dos seus clientes em um só painel. A DataDops não é corretora nem seguradora.",
    bullets: [
      "Resumo do preparo de cada cliente em linguagem de seguro.",
      "Link de indicação só seu; o cliente decide o que compartilha.",
      SCOPE_NOTE,
    ],
    cta: { label: "Cadastrar minha carteira", href: "/corretor/cadastro" },
    isPartner: true,
    needs: ["lgpd", "ciberseguro"],
    tutorial: [
      { title: "Cadastre a carteira", text: "Em dois passos, sem custo, e receba o seu link de indicação." },
      { title: "Faça o diagnóstico da sua empresa", text: "Você também recebe o relatório da sua corretora." },
      { title: "Acompanhe os clientes", text: "Veja quem está em dia e quem precisa de atenção primeiro." },
    ],
    shortcuts: [
      { label: "Meus clientes", href: "/corretor" },
      { label: "Novo cliente", href: "/corretor/novo" },
      { label: "Planos", href: "/painel/planos" },
    ],
    highlightedPlan: "pro",
  },
  msp: {
    id: "msp",
    label: "MSP",
    title: "Transforme cada lacuna de segurança dos seus clientes em um serviço que você pode oferecer.",
    intro: "Faça o diagnóstico da sua própria empresa e analise os clientes da sua carteira. Cada análise mostra as lacunas e o que você pode propor.",
    bullets: [
      "Análise por cliente, preenchida por você ou respondida pelo próprio cliente por link.",
      "Relatório para o cliente e uma ficha interna só sua.",
      SCOPE_NOTE,
    ],
    cta: { label: "Cadastrar minha carteira", href: "/corretor/cadastro" },
    isPartner: true,
    needs: ["lgpd"],
    tutorial: [
      { title: "Cadastre a carteira", text: "Em dois passos, sem custo." },
      { title: "Analise um cliente", text: "Você preenche ou envia um link para o cliente responder." },
      { title: "Use a ficha interna", text: "Veja as lacunas e as oportunidades de serviço; o cliente não vê esta ficha." },
    ],
    shortcuts: [
      { label: "Meus clientes", href: "/corretor" },
      { label: "Novo cliente", href: "/corretor/novo" },
      { label: "Planos", href: "/painel/planos" },
    ],
    highlightedPlan: "pro",
  },
};

// Own-property lookup only: "constructor", "__proto__" and friends must never resolve.
export function resolveProfile(value: unknown): Profile | null {
  if (typeof value !== "string") return null;
  if (!(PROFILE_IDS as readonly string[]).includes(value)) return null;
  const profile = PROFILES[value as ProfileId];
  return profileSchema.safeParse(profile).success ? profile : null;
}
