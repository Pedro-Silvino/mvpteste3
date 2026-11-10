// Explanations for the limit and configuration errors raised by the database (functions in 20261110000100).
// The database decides; this only turns the code into words for the owner. No number here: limits come from public.plan_limits.
export type LimitCode =
  | "config_required"
  | "client_limit"
  | "trial_exhausted"
  | "monthly_limit"
  | "consult_required"
  | "client_authorization_required"
  | "not_in_portfolio"
  | "client_taken"
  | "invalid_cnpj"
  | "invalid_size"
  | "invalid_sector"
  | "account_required"
  | "forbidden";

const MESSAGES: Record<LimitCode, string> = {
  config_required: "Para analisar clientes, complete antes a configuração da sua empresa (CNPJ, porte e setor). O seu diagnóstico e o seu relatório continuam liberados.",
  client_limit: "Você chegou ao limite de clientes do seu plano. Para cadastrar mais, escolha um plano maior.",
  trial_exhausted: "As análises do teste gratuito acabaram para este CNPJ. Escolha um plano ou peça uma análise avulsa para este cliente.",
  monthly_limit: "Você usou todas as análises deste mês no seu plano. Peça uma análise avulsa para este cliente ou escolha um plano maior.",
  consult_required: "Este plano é sob consulta. Fale com a equipe DataDops para liberar.",
  client_authorization_required: "Confirme que o cliente autorizou a análise antes de continuar.",
  not_in_portfolio: "Este cliente ainda não está na sua carteira.",
  client_taken: "Este cliente já pertence a outra carteira.",
  invalid_cnpj: "CNPJ inválido. Confira os números.",
  invalid_size: "Escolha a faixa de funcionários.",
  invalid_sector: "Escolha o setor.",
  account_required: "Crie a sua conta para continuar.",
  forbidden: "Você não tem permissão para esta ação.",
};

export const GENERIC_LIMIT_MESSAGE = "Não conseguimos concluir. Tente de novo.";

export function limitErrorMessage(dbMessage: string | null | undefined): string {
  const code = (Object.keys(MESSAGES) as LimitCode[]).find((c) => (dbMessage ?? "").includes(c));
  return code ? MESSAGES[code] : GENERIC_LIMIT_MESSAGE;
}

// What a screen needs from public.analysis_quota(): a sentence about what is left.
export type Quota = {
  plan: string;
  configured: boolean;
  kind: "trial" | "monthly" | "consult";
  limit: number | null;
  used: number;
  remaining: number | null;
  clients_limit: number | null;
  clients_used: number;
};

export function quotaSentence(q: Quota): string {
  if (q.kind === "consult") return "Plano sob consulta: fale com a equipe DataDops.";
  const left = q.remaining ?? 0;
  const what = q.kind === "trial" ? "análises do teste gratuito" : "análises neste mês";
  return `${left} de ${q.limit} ${what}; ${q.clients_used} de ${q.clients_limit} clientes cadastrados.`;
}
