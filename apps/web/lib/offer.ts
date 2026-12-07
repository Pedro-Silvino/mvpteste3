// Oferta avulsa e tempo de guarda do plano gratuito. HIPÓTESES de negócio (D65), a validar: ficam aqui, num lugar só.
// O valor COBRADO nunca vem do navegador; esta constante só alimenta o texto da vitrine.
export const REPORT_SINGLE_PRICE_CENTS = 3990;

// Quanto tempo ficam guardados o relatório e as respostas de quem não assinou. Não se promete guarda para sempre.
export const FREE_RETENTION_DAYS = 90;

export const FREE_RETENTION_TEXT = `Quem não assina tem o relatório e as respostas guardados por ${FREE_RETENTION_DAYS} dias; depois disso eles podem ser apagados. Baixe o PDF para ficar com uma cópia.`;
