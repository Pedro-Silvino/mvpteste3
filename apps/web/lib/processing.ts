export const SLOW_AFTER_MS = 60_000;
export const STUCK_AFTER_MS = 180_000;

export type ProcessingState = "normal" | "slow" | "stuck";

// How long the user has been staring at the "building your report" screen decides what we tell them.
export function processingState(elapsedMs: number): ProcessingState {
  if (elapsedMs >= STUCK_AFTER_MS) return "stuck";
  if (elapsedMs >= SLOW_AFTER_MS) return "slow";
  return "normal";
}

// ---- Animated "building your report" screen -------------------------------------------------------------
// The worker does not report partial progress, so this is an illustrated timeline of the work that really happens
// (public e-mail and site checks, reading the answers, scoring, PDF). It runs ~15 s: long enough to feel like work,
// short enough not to bore. It never claims a result for a check, and the bar holds at 95% until the real report exists.

export type Phase = { id: string; title: string; subtitle: string };
export type Check = { phase: string; label: string; why: string };

export const PHASES: Phase[] = [
  { id: "email", title: "Olhando o e-mail do domínio", subtitle: "Vemos se golpistas conseguem se passar pela sua empresa." },
  { id: "site", title: "Olhando o site", subtitle: "Consultas públicas, as mesmas que qualquer pessoa poderia fazer." },
  { id: "respostas", title: "Lendo as suas respostas", subtitle: "O que a sua equipe já faz no dia a dia." },
  { id: "relatorio", title: "Montando o relatório", subtitle: "Nota, riscos e um PDF para guardar." },
];

export const CHECKS: Check[] = [
  { phase: "email", label: "SPF: quem pode enviar e-mail em nome do seu domínio", why: "Impede que qualquer pessoa mande e-mail como se fosse a sua empresa." },
  { phase: "email", label: "DKIM: a assinatura dos seus e-mails", why: "Prova ao destinatário que a mensagem saiu mesmo de vocês e não foi alterada." },
  { phase: "email", label: "DMARC: o que fazer com e-mail falso", why: "Diz aos provedores se devem barrar mensagens que fingem ser suas." },
  { phase: "site", label: "Certificado: o cadeado do navegador", why: "Confere se é válido, se é para o domínio certo e quando vence." },
  { phase: "site", label: "HTTPS: conexão segura no site", why: "Vê se quem acessa o seu site é levado para a versão protegida." },
  { phase: "site", label: "Cabeçalhos de segurança da página inicial", why: "Proteções extras que o site pede ao navegador de quem visita." },
  { phase: "respostas", label: "Acesso e senhas", why: "Se existe segundo passo no login (MFA) e controle de quem entra nos sistemas." },
  { phase: "respostas", label: "Cópias de segurança (backup)", why: "Se existem, onde ficam e se alguém já testou restaurar." },
  { phase: "respostas", label: "Atualizações e antivírus", why: "Se os computadores recebem correções e têm proteção contra vírus." },
  { phase: "respostas", label: "Plano para quando algo der errado", why: "Quem faz o quê se houver golpe, vazamento ou computador travado." },
  { phase: "relatorio", label: "Calculando a nota de maturidade", why: "Cada controle tem um peso; a nota soma o que a empresa já faz." },
  { phase: "relatorio", label: "Ordenando os riscos", why: "Do que mais expõe a empresa ao que menos expõe, em linguagem simples." },
  { phase: "relatorio", label: "Montando o relatório em PDF", why: "Com a data da coleta e um código de verificação do arquivo." },
];

export const TIPS: string[] = [
  "Dica: o DMARC é o que ensina os provedores a barrar e-mails falsos com o nome da sua empresa.",
  "Dica: uma cópia de segurança que nunca foi testada pode não funcionar na hora em que você precisar.",
  "Dica: o segundo passo no login (MFA) ajuda a barrar acessos feitos com senha vazada.",
  "Dica: certificado vencido faz o navegador avisar “site não seguro” para os seus clientes.",
  "Dica: o relatório é um retrato do dia da coleta; repetir a checagem mostra se algo piorou.",
];

const CHECK_MS = 1_100; // each check
const PHASE_GAP_MS = 400; // breathing room when a phase ends
export const TIP_EVERY_MS = 5_000;

// End time of each check: durations plus a pause after the last check of every phase except the final one.
const ENDS: number[] = (() => {
  let t = 0;
  return CHECKS.map((c, i) => {
    t += CHECK_MS;
    const next = CHECKS[i + 1];
    if (next && next.phase !== c.phase) t += PHASE_GAP_MS;
    return t;
  });
})();

export const TIMELINE_MS = ENDS[ENDS.length - 1];

export function checksDoneAt(elapsedMs: number): number {
  return ENDS.filter((end) => elapsedMs >= end).length;
}

export function currentPhaseAt(elapsedMs: number): string {
  return CHECKS[Math.min(checksDoneAt(elapsedMs), CHECKS.length - 1)].phase;
}

// 0 to 95 while the animation runs; 100 only when it has finished AND the real report is ready.
export function progressAt(elapsedMs: number, reportReady: boolean): number {
  if (reportReady && elapsedMs >= TIMELINE_MS) return 100;
  return Math.min(95, Math.round((95 * Math.min(elapsedMs, TIMELINE_MS)) / TIMELINE_MS));
}

export function tipIndexAt(elapsedMs: number): number {
  return Math.floor(elapsedMs / TIP_EVERY_MS) % TIPS.length;
}

// Dashboard shows when the real report exists and, if the person watched the wait, once the animation is over.
export function shouldRevealDashboard(s: { ready: boolean; wasWaiting: boolean; animationDone: boolean }): boolean {
  return s.ready && (!s.wasWaiting || s.animationDone);
}

// A nota e o relatório só abrem o painel depois da checagem pública (site e e-mail). Para uma checagem que nunca vai
// rodar (domínio inválido, por exemplo) não travar a conta para sempre, a espera tem um limite contado da conclusão do relatório.
export const SCAN_WAIT_LIMIT_MS = 5 * 60_000;

export function scanGateOpen(s: { hasScan: boolean; completedAt: string | null; now: number }): boolean {
  if (s.hasScan) return true;
  if (!s.completedAt) return true;
  const done = Date.parse(s.completedAt);
  if (Number.isNaN(done)) return true;
  return s.now - done > SCAN_WAIT_LIMIT_MS;
}
