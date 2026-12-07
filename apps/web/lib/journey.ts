import type { NeedId, Profile } from "./profiles";

// Jornada por necessidade: o que cada necessidade quer dizer e os primeiros passos dentro do painel.
// Só aponta para telas que já existem. Sem artigo, prazo ou número de norma (CLAUDE.md §5): o texto do provimento do CNJ
// ainda não está na biblioteca de referência, então aparece como "[não está na biblioteca]".
export type NeedStep = { title: string; text: string; href: string };
export type Need = { id: NeedId; label: string; tag: string; why: string; steps: NeedStep[] };

export const NEEDS: Record<NeedId, Need> = {
  lgpd: {
    id: "lgpd",
    label: "Proteção de dados (LGPD)",
    tag: "Base de todos",
    why: "Toda empresa que guarda dados de clientes e funcionários precisa mostrar que os protege. É a base de tudo que o Sentinela organiza.",
    steps: [
      { title: "Gerar a política de segurança", text: "Modelo-base para revisar com o seu jurídico.", href: "/painel/documentos" },
      { title: "Designar o responsável", text: "Documento que diz quem cuida da segurança e dos dados.", href: "/painel/documentos" },
      { title: "Ter um plano de incidente", text: "O que fazer, e quem chamar, se algo acontecer.", href: "/painel/documentos" },
      { title: "Guardar as provas", text: "Prints e arquivos com data e código de verificação.", href: "/painel/evidencias" },
    ],
  },
  ciberseguro: {
    id: "ciberseguro",
    label: "Ciberseguro",
    tag: "Para quem veio de uma corretora",
    why: "As seguradoras costumam perguntar sobre as mesmas coisas: verificação em duas etapas, backup e governança. Aqui você vê como está e organiza as provas.",
    steps: [
      { title: "Ver o preparo para o questionário", text: "Quantos dos controles mais perguntados estão em dia.", href: "/painel/dossie" },
      { title: "Guardar as provas dos controles", text: "As seguradoras pedem comprovação, não só resposta.", href: "/painel/evidencias" },
      { title: "Conferir os computadores", text: "O coletor confere antivírus, atualizações e criptografia.", href: "/painel/agente" },
      { title: "Baixar o dossiê", text: "Resumo técnico para entregar junto com a cotação.", href: "/painel/dossie" },
    ],
  },
  provimento_cnj: {
    id: "provimento_cnj",
    label: "Provimento do CNJ (cartórios)",
    tag: "Para cartórios",
    why: "Cartórios têm regras próprias do CNJ sobre segurança da informação. O texto oficial ainda não está na biblioteca do Sentinela [não está na biblioteca]: por isso, aqui só organizamos as provas, sem citar item ou prazo.",
    steps: [
      { title: "Organizar os documentos de segurança", text: "Política, responsável e plano de incidente já cobrem boa parte do que se costuma pedir.", href: "/painel/documentos" },
      { title: "Guardar as provas", text: "Cada prova fica com data e código de verificação.", href: "/painel/evidencias" },
      { title: "Conferir os computadores do cartório", text: "Antivírus, atualizações e criptografia, sem instalar nada.", href: "/painel/agente" },
    ],
  },
};

// A pessoa que ainda não tem uma porta definida (conta antiga ou perfil "empresa") escolhe a necessidade.
export function needsToShow(profile: Pick<Profile, "id" | "needs"> | null): { needs: Need[]; choose: boolean } {
  const choose = !profile || profile.id === "empresa";
  const ids: NeedId[] = choose ? ["lgpd", "ciberseguro", "provimento_cnj"] : profile.needs;
  return { needs: ids.map((id) => NEEDS[id]), choose };
}
