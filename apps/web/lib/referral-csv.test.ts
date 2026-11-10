import { describe, expect, it } from "vitest";
import { centsToBR, monthStart, statementToCsv, type Statement } from "./referral-csv";

const st: Statement = {
  pct: 20,
  month: "2026-11",
  referred: [
    { domain: "ind1.com.br", referred_on: "2026-11-03", plan: "core/simples", plan_on: "2026-11-05" },
    { domain: "ind2.com.br", referred_on: "2026-10-20", plan: "express", plan_on: null },
  ],
  services: [
    { domain: "ind1.com.br", service: "Auditoria com profissional", on: "2026-11-07", amount_cents: 19990, commission_cents: 3998 },
    { domain: "ind1.com.br", service: "Teste de restauração", on: "2026-11-08", amount_cents: 333, commission_cents: 67 },
    { domain: "ind2.com.br", service: "Plano de incidente revisado", on: "2026-11-09", amount_cents: 12345, commission_cents: 2469 },
  ],
  total_cents: 32668,
  commission_cents: 6534,
};

const rows = (csv: string) => csv.replace(/^﻿/, "").trim().split("\r\n").map((l) => l.split(";"));

describe("centsToBR (integer math, no floating point)", () => {
  it("formats cents exactly", () => {
    expect(centsToBR(0)).toBe("0,00");
    expect(centsToBR(7)).toBe("0,07");
    expect(centsToBR(333)).toBe("3,33");
    expect(centsToBR(19990)).toBe("199,90");
    expect(centsToBR(6534)).toBe("65,34");
    expect(centsToBR(1234567)).toBe("12345,67");
  });
});

describe("statementToCsv", () => {
  it("starts with a BOM (Excel) and uses ; and CRLF", () => {
    const csv = statementToCsv(st);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("\r\n");
    expect(rows(csv)[0]).toEqual(["tipo", "dominio", "data", "plano_ou_servico", "valor_reais", "comissao_reais"]);
  });

  it("matches the database figures cent by cent", () => {
    const r = rows(statementToCsv(st));
    const services = r.filter((x) => x[0] === "servico");
    expect(services.map((x) => [x[4], x[5]])).toEqual([["199,90", "39,98"], ["3,33", "0,67"], ["123,45", "24,69"]]);
    const total = r.find((x) => x[0] === "total")!;
    expect([total[4], total[5]]).toEqual(["326,68", "65,34"]);
  });

  it("the total row equals the sum of the lines in cents", () => {
    const sum = (k: "amount_cents" | "commission_cents") => st.services.reduce((a, s) => a + s[k], 0);
    expect(sum("amount_cents")).toBe(st.total_cents);
    expect(sum("commission_cents")).toBe(st.commission_cents);
  });

  it("lists referred companies and the plan they hired as information, with no value or commission on them", () => {
    const r = rows(statementToCsv(st)).filter((x) => x[0] === "indicado");
    expect(r).toHaveLength(2);
    expect(r[0].slice(1)).toEqual(["ind1.com.br", "03/11/2026", "core/simples", "", ""]);
  });

  it("carries no personal data and nothing about insurance policies", () => {
    const csv = statementToCsv(st).toLowerCase();
    expect(csv).not.toMatch(/@|apólice|apolice|seguradora|cpf|cnpj/);
  });

  it("neutralizes spreadsheet formulas and quotes separators in free text", () => {
    const evil: Statement = { ...st, services: [{ ...st.services[0], service: '=HYPERLINK("http://x";"y")', domain: "a;b.com" }] };
    const line = statementToCsv(evil).split("\r\n").find((l) => l.startsWith("servico"))!;
    expect(line).toContain("\"'=HYPERLINK");
    expect(line).toContain('"a;b.com"');
  });
});

describe("monthStart", () => {
  it("accepts YYYY-MM and rejects anything else", () => {
    expect(monthStart("2026-11")).toBe("2026-11-01");
    for (const bad of ["", "2026-13", "2026-1", "11-2026", "2026-11-01", "x", null, undefined]) expect(monthStart(bad as never)).toBeNull();
  });
});
