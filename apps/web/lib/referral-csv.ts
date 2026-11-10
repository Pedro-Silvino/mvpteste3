// Extrato de indicações em CSV para pagar a comissão SOBRE SERVIÇOS à mão (D54). Os números vêm prontos do banco
// (public.partner_referral_statement); aqui só formatamos, com aritmética de inteiros: nada de ponto flutuante em dinheiro.
export type Statement = {
  pct: number;
  month: string;
  referred: { domain: string; referred_on: string; plan: string; plan_on: string | null }[];
  services: { domain: string; service: string; on: string; amount_cents: number; commission_cents: number }[];
  total_cents: number;
  commission_cents: number;
};

export function centsToBR(cents: number): string {
  const c = Math.round(cents);
  const sign = c < 0 ? "-" : "";
  const abs = Math.abs(c);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

// "2026-11" -> "2026-11-01" (what the database expects); anything else -> null.
export function monthStart(value: string | null | undefined): string | null {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? `${value}-01` : null;
}

const br = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");

function cell(value: string): string {
  let v = value.replace(/[\r\n]+/g, " ");
  if (/^[=+\-@\t]/.test(v)) v = `'${v}`; // spreadsheet formula injection
  return /[;"]/.test(v) || v !== value ? `"${v.replace(/"/g, '""')}"` : v;
}

export function statementToCsv(st: Statement): string {
  const lines: string[][] = [["tipo", "dominio", "data", "plano_ou_servico", "valor_reais", "comissao_reais"]];
  for (const r of st.referred) lines.push(["indicado", r.domain, br(r.referred_on), r.plan, "", ""]);
  for (const s of st.services) lines.push(["servico", s.domain, br(s.on), s.service, centsToBR(s.amount_cents), centsToBR(s.commission_cents)]);
  lines.push(["total", "", st.month, `comissão de ${st.pct}% sobre serviços`, centsToBR(st.total_cents), centsToBR(st.commission_cents)]);
  return `﻿${lines.map((l) => l.map(cell).join(";")).join("\r\n")}\r\n`;
}
