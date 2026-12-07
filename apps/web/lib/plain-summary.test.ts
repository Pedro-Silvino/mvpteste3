import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildPlainSummary, buildPlainSummaryItems, type SummaryInput } from "./plain-summary";

const banned = [...readFileSync(join(__dirname, "..", "..", "..", "docs", "referencias", "frases-proibidas.md"), "utf8").matchAll(/^- "(.+)"\s*$/gm)].map((m) => m[1].toLowerCase());

const base: SummaryInput = {
  score: 62,
  counts: { atende: 6, parcial: 2, nao_atende: 3, sem_dado: 1 },
  threats: [
    { name: "Golpe por e-mail", level: "Alto" },
    { name: "Sequestro de dados", level: "Médio" },
    { name: "Vazamento", level: "Baixo" },
  ],
  scan10: "7,0",
  frameworks: ["lgpd"],
};

describe("plain-language summary", () => {
  it("states the score and what it means in simple words", () => {
    const t = buildPlainSummary(base).join(" ");
    expect(t).toContain("62 de 100");
  });

  it("counts the 12 basic controls in the three groups", () => {
    const t = buildPlainSummary(base).join(" ");
    expect(t).toContain("6 de 12");
    expect(t).toContain("3 ainda pedem ação");
  });

  it("names the highest risks first and skips the low ones", () => {
    const t = buildPlainSummary(base).join(" ");
    expect(t).toContain("Golpe por e-mail");
    expect(t).toContain("Sequestro de dados");
    expect(t).not.toContain("Vazamento");
  });

  it("says so when no risk is high or medium", () => {
    const t = buildPlainSummary({ ...base, threats: [{ name: "Vazamento", level: "Baixo" }] }).join(" ");
    expect(t).toContain("Nenhum risco alto ou médio");
  });

  it("says the public check has no reading yet instead of inventing a number", () => {
    const t = buildPlainSummary({ ...base, scan10: null }).join(" ");
    expect(t).toMatch(/checagem pública.*ainda não/i);
  });

  it("mentions the chosen frameworks", () => {
    const t = buildPlainSummary({ ...base, frameworks: ["lgpd", "ciberseguro"] }).join(" ");
    expect(t).toContain("LGPD");
    expect(t).toContain("Ciberseguro");
  });

  it("never promises safety, acceptance or compliance (CLAUDE.md §5)", () => {
    for (const s of [base, { ...base, score: 95, counts: { atende: 12, parcial: 0, nao_atende: 0, sem_dado: 0 }, threats: [] }]) {
      const t = buildPlainSummary(s).join(" ").toLowerCase();
      for (const b of banned.filter((x) => x !== "certificado")) expect(t, b).not.toContain(b);
      expect(t).not.toMatch(/em conformidade|totalmente adequad|segura\b/);
    }
  });
});

describe("illustrated summary items", () => {
  it("labels each line with what it is about, in a fixed order, so the screen can draw an icon", () => {
    expect(buildPlainSummaryItems(base).map((x) => x.kind)).toEqual(["nota", "controles", "riscos", "checagem", "foco"]);
  });
});
