// Prévia dos riscos no plano gratuito: os primeiros (os mais expostos, a lista já vem ordenada) aparecem; o resto fica
// bloqueado até a assinatura. Os bloqueados não são enviados com nome nem texto: a tela só recebe QUANTOS são.
export const FREE_THREAT_PREVIEW = 2;

export function splitThreats<T>(threats: readonly T[], unlocked: boolean, preview = FREE_THREAT_PREVIEW): { visible: T[]; lockedCount: number } {
  if (unlocked) return { visible: [...threats], lockedCount: 0 };
  const visible = threats.slice(0, Math.max(0, preview));
  return { visible, lockedCount: threats.length - visible.length };
}
