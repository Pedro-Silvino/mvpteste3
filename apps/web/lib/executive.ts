// Texts of the executive report: what each public check did, what it found and what it means, in owner's language.
// Rules of the checks live in docs/BASE12.json (checagens_externas); the wording here follows CLAUDE.md §5.
export type CheckStatus = "ok" | "parcial" | "falha" | "sem_dado";

type Explain = {
  name: string;
  did: string;
  found: Record<CheckStatus, string>;
  means: string;
  action: string;
};

export const EXTERNAL_SCOPE =
  "A checagem pública usa só consultas que qualquer pessoa poderia fazer: o DNS do domínio, o certificado do site, o redirecionamento para HTTPS e os cabeçalhos da página inicial. Não entramos em nenhum sistema, não testamos senhas e não varremos portas.";

export const EXTERNAL_EXPLAIN: Record<string, Explain> = {
  X01: {
    name: "E-mail com SPF",
    did: "Consultamos o DNS do domínio e procuramos o SPF, a lista pública de quais servidores podem enviar e-mail em nome da empresa.",
    found: {
      ok: "Existe um SPF e ele diz o que fazer com e-mails vindos de servidores que não estão na lista.",
      parcial: "O SPF existe, mas está incompleto ou frouxo demais para barrar remetentes falsos.",
      falha: "Não encontramos um SPF válido, ou ele aceita qualquer servidor.",
      sem_dado: "Não conseguimos consultar o SPF desta vez. Vale repetir a checagem.",
    },
    means: "Sem SPF, fica mais fácil para um golpista enviar e-mails que parecem vir da sua empresa, e os seus e-mails legítimos têm mais chance de cair no spam.",
    action: "Peça à TI ou ao provedor de e-mail para publicar o registro SPF correto no DNS.",
  },
  X02: {
    name: "E-mail com DMARC",
    did: "Procuramos o DMARC, a regra pública que diz ao mundo o que fazer com e-mails que fingem ser da empresa.",
    found: {
      ok: "O DMARC existe e manda rejeitar ou separar (quarentena) os e-mails falsos.",
      parcial: "O DMARC existe, mas está só observando (p=none): ele registra os e-mails falsos e não bloqueia nenhum.",
      falha: "Não encontramos DMARC. Nada diz aos outros provedores para barrar e-mails falsos em nome da empresa.",
      sem_dado: "Não conseguimos consultar o DMARC desta vez. Vale repetir a checagem.",
    },
    means: "O DMARC é a peça que transforma o SPF em proteção de verdade. Sem ele, clientes e fornecedores podem receber golpes que usam o nome e o domínio da sua empresa.",
    action: "Comece com a política de observação e evolua para quarentena e depois rejeição, com ajuda da TI.",
  },
  X03: {
    name: "E-mail com DKIM",
    did: "Procuramos a assinatura digital dos e-mails (DKIM) nos nomes mais usados pelos provedores, como selector1, google e default.",
    found: {
      ok: "Encontramos a assinatura DKIM: os e-mails da empresa saem assinados e podem ser conferidos pelo destinatário.",
      parcial: "Encontramos uma assinatura, mas ela parece incompleta.",
      falha: "A assinatura DKIM está ausente ou inválida.",
      sem_dado: "Não encontramos a assinatura nos nomes mais comuns. Isso não é falha: o provedor pode usar um nome diferente.",
    },
    means: "O DKIM prova que o e-mail não foi alterado no caminho e que saiu de quem diz ter saído. Ele reforça o SPF e o DMARC.",
    action: "Confirme com o provedor de e-mail se o DKIM está ligado e qual é o nome da assinatura.",
  },
  X04: {
    name: "Certificado do site válido",
    did: "Abrimos uma conexão segura com o site e conferimos o certificado: quem o emitiu, se é válido para o domínio e quando vence.",
    found: {
      ok: "O certificado é válido e ainda tem mais de 15 dias até vencer.",
      parcial: "O certificado é válido, mas vence em até 15 dias.",
      falha: "O certificado está vencido, inválido ou não combina com o domínio.",
      sem_dado: "Não conseguimos abrir a conexão segura com o site desta vez.",
    },
    means: "O certificado é o cadeado do navegador. Se vence ou é inválido, o visitante vê um aviso de “site não seguro”, perde a confiança e os dados enviados podem ser interceptados.",
    action: "Ative a renovação automática do certificado ou marque o vencimento na agenda da TI.",
  },
  X05: {
    name: "Site força HTTPS",
    did: "Acessamos o endereço sem o cadeado (http://) para ver se o site leva o visitante, sozinho, para a versão protegida (https://).",
    found: {
      ok: "O site redireciona quem entra sem cadeado para a versão protegida.",
      parcial: "O redirecionamento existe só em parte das páginas.",
      falha: "O site continua aceitando visitas sem proteção, sem levar para o HTTPS.",
      sem_dado: "Não conseguimos testar o redirecionamento desta vez.",
    },
    means: "Visitas sem HTTPS trafegam em texto aberto: em um Wi-Fi público, alguém pode ler ou alterar o que o visitante envia e recebe.",
    action: "Peça à TI ou à hospedagem para ligar o redirecionamento automático para HTTPS.",
  },
  X06: {
    name: "Cabeçalhos de segurança",
    did: "Lemos os cabeçalhos que o site devolve na página inicial, em especial o HSTS, que ordena ao navegador usar sempre a versão protegida.",
    found: {
      ok: "O site envia o HSTS: navegadores que já o visitaram passam a usar só a versão protegida.",
      parcial: "Não encontramos o HSTS. É uma melhoria recomendada, não uma falha grave.",
      falha: "Os cabeçalhos de segurança esperados estão ausentes.",
      sem_dado: "Não conseguimos ler os cabeçalhos do site desta vez.",
    },
    means: "Os cabeçalhos são instruções de segurança que o site dá ao navegador. Eles reduzem ataques que tentam rebaixar ou enganar a conexão.",
    action: "Peça à TI para incluir o HSTS e os demais cabeçalhos recomendados na configuração do site.",
  },
};

const ORDER = ["X01", "X02", "X03", "X04", "X05", "X06"];

export type Finding = { id: string; name: string; status: CheckStatus; did: string; found: string; means: string; action: string };

const isStatus = (s: unknown): s is CheckStatus => s === "ok" || s === "parcial" || s === "falha" || s === "sem_dado";

export function externalFindings(checks: Record<string, string> | null | undefined): Finding[] {
  return ORDER.map((id) => {
    const e = EXTERNAL_EXPLAIN[id];
    const raw = checks?.[id];
    const status: CheckStatus = isStatus(raw) ? raw : "sem_dado";
    return { id, name: e.name, status, did: e.did, found: e.found[status], means: e.means, action: e.action };
  });
}

export type Verdict = { tone: "good" | "warn" | "bad" | "none"; headline: string; body: string };

export function externalVerdict(score: number | null | undefined, checks: Record<string, string> | null | undefined): Verdict {
  if (score === null || score === undefined) {
    return { tone: "none", headline: "A checagem pública ainda não foi concluída", body: "Assim que ela terminar, o resultado aparece aqui com o que foi feito, o que encontramos e o que significa." };
  }
  const attention = externalFindings(checks).filter((f) => f.status === "falha" || f.status === "parcial");
  const names = attention.map((f) => f.name).join(", ");
  const caveat = "Uma nota alta aqui não significa que a empresa toda esteja protegida: a checagem pública não enxerga computadores, senhas, backups nem o dia a dia da equipe. Para isso servem as respostas do questionário.";
  if (attention.length === 0) {
    return { tone: "good", headline: "A parte pública do e-mail e do site está bem configurada", body: `Todas as verificações públicas passaram. ${caveat}` };
  }
  return {
    tone: score >= 70 ? "warn" : "bad",
    headline: score >= 70 ? "A base pública é boa, com pontos a ajustar" : "A parte pública do e-mail e do site pede atenção",
    body: `Pedem atenção: ${names}. ${caveat}`,
  };
}

// Medium or high exposure counts as "needs attention": the report is measured by what still needs adjusting.
export function attentionCount(threats: { level: string }[]): number {
  return threats.filter((t) => t.level === "Alto" || t.level === "Médio").length;
}

// Every control that is not fully met (partial, not met, or no answer) is a point to adjust.
export function controlsToAdjust(rows: { status: string }[]): number {
  return rows.filter((r) => r.status !== "atende").length;
}

export function areaAdjustments(controls: { id: string; area: string }[], rows: { control_id: string; status: string }[]) {
  const status = new Map(rows.map((r) => [r.control_id, r.status]));
  const byArea = new Map<string, { adjust: number; total: number }>();
  for (const c of controls) {
    const a = byArea.get(c.area) ?? { adjust: 0, total: 0 };
    a.total += 1;
    if ((status.get(c.id) ?? "sem_dado") !== "atende") a.adjust += 1;
    byArea.set(c.area, a);
  }
  return [...byArea.entries()]
    .map(([area, v]) => ({ area, ...v }))
    .sort((x, y) => y.adjust - x.adjust || x.area.localeCompare(y.area));
}

// The public check is shown from 0 to 10 with one decimal (the database keeps 0 to 100).
export function externalScore10(score: number | null | undefined): string | null {
  if (score === null || score === undefined) return null;
  return (Math.round(score) / 10).toFixed(1).replace(".", ",");
}

export function executiveSummary(input: {
  score: number;
  bandLabel: string;
  threats: { level: string }[];
  controlsToAdjust?: number;
  controlsTotal?: number;
}): string {
  const n = attentionCount(input.threats);
  const total = input.threats.length;
  const base = `A nota de maturidade é ${input.score} de 100, na faixa “${input.bandLabel}”.`;
  const controls =
    input.controlsToAdjust !== undefined && input.controlsTotal ? ` ${input.controlsToAdjust} de ${input.controlsTotal} controles pedem ajuste.` : "";
  if (n === 0) return `${base} Nenhum dos ${total} tipos de ataque analisados pede atenção.${controls} O foco agora é manter a rotina e guardar as provas.`;
  return `${base} ${n} dos ${total} tipos de ataque pedem atenção (exposição média ou alta).${controls} É por eles que vale começar.`;
}
