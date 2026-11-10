// Kit de venda do parceiro (E4). SÓ para a área do parceiro (app/corretor): é a "ficha interna" da D50 e nunca vai ao cliente.
// Honesto com o escopo (D57): 6 checagens públicas. Sem preço nas mensagens (proposta sob medida), sem promessa de seguro (CLAUDE.md §5)
// e sem comissão de apólice (D54). Valores de receita são HIPÓTESES e vêm de config/negocio.json (cópia conferida por teste).
import config from "./negocio.json";
import questions from "./perguntas-seguradora.json";
import { ESSENTIAL_CONTROLS, evaluateReadiness, LEVEL_LABEL, type ControlStatus } from "./readiness";

export type Names = { cliente: string; parceiro: string };
type Statuses = Record<string, ControlStatus | undefined>;

type ServiceDef = { service: string; ponto: string; pitch: string };
const DEFS: Record<string, ServiceDef> = {
  C01: { service: "Designação e rotina do responsável pela segurança", ponto: "ninguém está formalmente responsável pela segurança", pitch: "Nós definimos o responsável, formalizamos a designação e criamos uma rotina simples de acompanhamento." },
  C02: { service: "Política de segurança sob medida", ponto: "não há uma política de segurança escrita", pitch: "Nós escrevemos uma política curta, no jeito de trabalhar da empresa, e cuidamos da revisão anual." },
  C03: { service: "Implantação de verificação em duas etapas", ponto: "o acesso por senha não exige uma segunda confirmação", pitch: "Nós ligamos a verificação em duas etapas nas contas importantes e ensinamos a equipe a usar." },
  C04: { service: "Antivírus gerenciado em todas as máquinas", ponto: "nem todos os computadores têm proteção contra vírus acompanhada", pitch: "Nós instalamos, acompanhamos e avisamos quando uma máquina fica sem proteção." },
  C05: { service: "Gestão de atualizações", ponto: "há computadores e sistemas sem as atualizações de segurança em dia", pitch: "Nós organizamos as atualizações, com janela combinada, para não parar o trabalho." },
  C06: { service: "Backup com cópia separada", ponto: "o backup não tem uma cópia separada da rede principal", pitch: "Nós montamos o backup automático com uma cópia fora do ambiente principal e conferimos que ele roda." },
  C07: { service: "Teste de restauração periódico", ponto: "a restauração do backup nunca foi testada", pitch: "Nós restauramos uma amostra de tempos em tempos e registramos o resultado com data." },
  C08: { service: "Inventário de equipamentos", ponto: "não existe uma lista atualizada dos equipamentos", pitch: "Nós levantamos e mantemos a lista de computadores e aparelhos da empresa." },
  C09: { service: "Controle de contas de administrador", ponto: "as contas de administrador não estão controladas", pitch: "Nós revisamos quem tem poder de administrador, tiramos o que sobra e passamos a acompanhar." },
  C10: { service: "Criptografia dos notebooks", ponto: "os notebooks não estão protegidos caso sejam perdidos ou roubados", pitch: "Nós ativamos a criptografia dos discos e guardamos as chaves de recuperação com segurança." },
  C11: { service: "Treinamento da equipe", ponto: "a equipe não recebeu orientação recente sobre golpes e senhas", pitch: "Nós damos um treinamento curto, em linguagem simples, e registramos quem participou." },
  C12: { service: "Plano de incidente e simulação", ponto: "não há um plano escrito para o caso de um incidente", pitch: "Nós montamos o plano com quem avisar e o que fazer nos primeiros minutos, e fazemos uma simulação." },
};

export type MspService = { service: string; pitch: string; whatsapp: string; emailSubject: string; emailBody: string };

export const MSP_SERVICES: Record<string, MspService> = Object.fromEntries(
  Object.entries(DEFS).map(([id, d]) => [
    id,
    {
      service: d.service,
      pitch: d.pitch,
      whatsapp: `Olá! Aqui é da {parceiro}. Na checagem de segurança da {cliente} apareceu um ponto para resolver: ${d.ponto}. ${d.pitch} Posso te explicar em 10 minutos como fazemos?`,
      emailSubject: `{cliente}: um ponto de segurança para resolver (${d.service.toLowerCase()})`,
      emailBody: `Olá,\n\nNa checagem de segurança da {cliente} apareceu um ponto que vale resolver: ${d.ponto}.\n\n${d.pitch}\n\nSe fizer sentido, marcamos uma conversa curta para explicar o passo a passo e montar uma proposta sob medida.\n\nUm abraço,\n{parceiro}`,
    },
  ]),
);

export const MSP_OBJECTIONS: { q: string; a: string }[] = [
  { q: "Já temos alguém na TI.", a: "Ótimo, e a ideia é somar. O relatório mostra pontos objetivos para a TI resolver; podemos apoiar só no que faltar." },
  { q: "Está caro.", a: "Entendo. Por isso a proposta é sob medida: começamos pelo ponto mais importante e o cliente decide o ritmo." },
  { q: "Nunca tivemos problema.", a: "Que bom. A checagem mostra o retrato de hoje, e a ideia é manter assim: resolver o que está pendente antes de virar problema." },
  { q: "Isso é coisa de empresa grande.", a: "Os pontos do relatório são básicos e valem para empresas pequenas: senha com segunda confirmação, backup testado, equipe orientada." },
  { q: "Preciso pensar.", a: "Claro. Deixamos o relatório com você e voltamos a falar quando quiser; nada disso tem prazo para decidir." },
];

export type Gap = { controlId: string; status: ControlStatus; service: string; pitch: string; whatsapp: string; emailSubject: string; emailBody: string; monthlyCents: number };
export type MspSheet = { gaps: Gap[]; totalMonthlyCents: number };

const fill = (tpl: string, n: Names) => tpl.replaceAll("{cliente}", n.cliente).replaceAll("{parceiro}", n.parceiro);
const revenue = config.receita_mensal_estimada_msp_centavos as Record<string, number>;

// Gap = not met or partial. "Sem dado" is something to confirm, not something to sell.
export function buildMspSheet(statuses: Statuses, names: Names): MspSheet {
  const gaps: Gap[] = [];
  for (const id of Object.keys(DEFS)) {
    const status = statuses[id];
    if (status !== "nao_atende" && status !== "parcial") continue;
    const s = MSP_SERVICES[id];
    gaps.push({
      controlId: id,
      status,
      service: s.service,
      pitch: s.pitch,
      whatsapp: fill(s.whatsapp, names),
      emailSubject: fill(s.emailSubject, names),
      emailBody: fill(s.emailBody, names),
      monthlyCents: revenue[id] ?? 0,
    });
  }
  return { gaps, totalMonthlyCents: gaps.reduce((sum, g) => sum + g.monthlyCents, 0) };
}

// ---------------------------------------------------------------- corretor
export type InsurerQuestion = { id: string; tema: string; texto: string; controles: string[]; placeholder: boolean };
export const INSURER_QUESTIONS: InsurerQuestion[] = questions.perguntas;

export type Answer = "Sim" | "Parcial" | "Não" | "Sem dado";

export function answerQuestion(q: Pick<InsurerQuestion, "controles">, statuses: Statuses): Answer {
  const st = q.controles.map((c) => statuses[c] ?? "sem_dado");
  if (st.includes("nao_atende")) return "Não";
  if (st.every((s) => s === "atende")) return "Sim";
  if (st.every((s) => s === "sem_dado")) return "Sem dado";
  return "Parcial";
}

export const AUDIT_OFFER = "Auditoria com um profissional da DataDops: proposta sob medida, definida depois de conversar com o cliente.";

// Argumentos com fonte da biblioteca (D55): hoje nenhuma fonte está disponível, então todos dizem "não está na biblioteca".
export const ARGUMENTS: { texto: string; fonte: string | null; nota?: string }[] = [
  { texto: "Ter as provas organizadas, com data e código de verificação, facilita responder ao questionário sem idas e vindas.", fonte: null, nota: "não está na biblioteca" },
  { texto: "O diagnóstico mostra, em linguagem de dono, quais respostas do questionário ainda dependem de providência.", fonte: null, nota: "não está na biblioteca" },
  { texto: "Quem chega à cotação sabendo onde estão as lacunas consegue resolver primeiro o que mais pesa.", fonte: null, nota: "não está na biblioteca" },
];

export type BrokerSummary = {
  headline: string;
  topAnswers: { id: string; tema: string; texto: string; resposta: Answer; comProva: boolean }[];
  pending: string[];
  arguments: typeof ARGUMENTS;
  audit: string;
};

export function brokerSummary(statuses: Statuses, evidenceControls: readonly string[], names: Pick<Names, "cliente">): BrokerSummary {
  const r = evaluateReadiness(statuses, evidenceControls);
  const proofs = new Set(evidenceControls);
  return {
    headline: `${names.cliente}: preparo para a cotação — ${LEVEL_LABEL[r.level]} (${r.essentialsMet} de ${r.essentialsTotal} controles essenciais em dia e ${r.essentialsWithEvidence} com prova guardada). Retrato na data da checagem.`,
    topAnswers: INSURER_QUESTIONS.map((q) => ({
      id: q.id,
      tema: q.tema,
      texto: q.texto,
      resposta: answerQuestion(q, statuses),
      comProva: q.controles.every((c) => proofs.has(c)),
    })),
    pending: r.pending.map((p) => `${p.control}: ${p.reason}`),
    arguments: ARGUMENTS,
    audit: AUDIT_OFFER,
  };
}

export { ESSENTIAL_CONTROLS };
