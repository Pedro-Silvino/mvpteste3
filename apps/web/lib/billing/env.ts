// Chaves de cobrança (tudo pelo Asaas, D67). Só o servidor lê; nenhuma vai ao navegador.
// Sem a chave da API E o token do webhook, a cobrança fica desligada (sem o webhook um pagamento nunca seria confirmado).
export function asaasEnv() {
  const production = process.env.ASAAS_ENV === "production";
  return {
    apiKey: process.env.ASAAS_API_KEY ?? "",
    webhookToken: process.env.ASAAS_WEBHOOK_TOKEN ?? "",
    baseUrl: process.env.ASAAS_API_URL || (production ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3"),
  };
}

export const billingEnabled = () => !!(asaasEnv().apiKey && asaasEnv().webhookToken);
