import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GENERIC_LIMIT_MESSAGE, limitErrorMessage, quotaSentence } from "./limits";

const banned = [...readFileSync(join(__dirname, "..", "..", "..", "docs", "referencias", "frases-proibidas.md"), "utf8").matchAll(/^- "(.+)"\s*$/gm)].map((m) =>
  m[1].toLowerCase(),
);
const CODES = ["trial_cannot_monitor", "client_opted_out", "email_required", "config_required", "client_limit", "trial_exhausted", "monthly_limit", "consult_required", "client_authorization_required"];

describe("limit errors in the owner's words", () => {
  it("explains each code the database raises", () => {
    for (const code of CODES) expect(limitErrorMessage(`P0001: ${code}`), code).not.toBe(GENERIC_LIMIT_MESSAGE);
  });

  it("falls back to a generic message and never leaks the raw database text", () => {
    expect(limitErrorMessage('duplicate key value violates unique constraint "organizations_pkey"')).toBe(GENERIC_LIMIT_MESSAGE);
    expect(limitErrorMessage(null)).toBe(GENERIC_LIMIT_MESSAGE);
  });

  it("tells the owner the diagnostic stays free when the configuration is missing", () => {
    expect(limitErrorMessage("config_required")).toMatch(/diagnóstico e o seu relatório continuam liberados/);
  });

  it("uses no forbidden phrase", () => {
    for (const code of CODES) {
      const msg = limitErrorMessage(code).toLowerCase();
      for (const b of banned) expect(msg).not.toContain(b);
    }
  });
});

describe("quota sentence", () => {
  const base = { plan: "express", configured: true, kind: "trial" as const, limit: 3, used: 1, remaining: 2, clients_limit: 3, clients_used: 1 };
  it("describes the trial and the monthly plan from the database numbers", () => {
    expect(quotaSentence(base)).toBe("2 de 3 análises do teste gratuito; 1 de 3 clientes cadastrados.");
    expect(quotaSentence({ ...base, kind: "monthly", plan: "core", limit: 10, used: 4, remaining: 6, clients_limit: 10, clients_used: 7 })).toBe(
      "6 de 10 análises neste mês; 7 de 10 clientes cadastrados.",
    );
  });
  it("says 'sob consulta' for the PRO plan", () => {
    expect(quotaSentence({ ...base, kind: "consult", limit: null, remaining: null, clients_limit: null })).toMatch(/sob consulta/);
  });
});
