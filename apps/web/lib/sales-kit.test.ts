import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import config from "./negocio.json";
import questions from "./perguntas-seguradora.json";
import {
  ARGUMENTS,
  AUDIT_OFFER,
  INSURER_QUESTIONS,
  MSP_OBJECTIONS,
  MSP_SERVICES,
  answerQuestion,
  brokerSummary,
  buildMspSheet,
} from "./sales-kit";

const ROOT = join(__dirname, "..", "..", "..");
const lib = (p: string) => readFileSync(join(ROOT, "docs", "referencias", p), "utf8");
const banned = [...lib("frases-proibidas.md").matchAll(/^- "(.+)"\s*$/gm)].map((m) => m[1].toLowerCase());
const overpromise = ["varredura completa", "teste de intrusão", "pentest", "scan completo", "proteção total", "comissão de apólice", "comissão sobre apólice"];
const ids = Array.from({ length: 12 }, (_, i) => `C${String(i + 1).padStart(2, "0")}`);

function allKitText(): string {
  return JSON.stringify({ MSP_SERVICES, MSP_OBJECTIONS, ARGUMENTS, AUDIT_OFFER, INSURER_QUESTIONS }).toLowerCase();
}

describe("config files are identical in every place they live", () => {
  it("negocio.json and perguntas-seguradora.json match the canonical copies in /config", () => {
    expect(config).toEqual(JSON.parse(readFileSync(join(ROOT, "config", "negocio.json"), "utf8")));
    expect(questions).toEqual(JSON.parse(readFileSync(join(ROOT, "config", "perguntas-seguradora.json"), "utf8")));
    expect(questions).toEqual(JSON.parse(readFileSync(join(ROOT, "worker", "app", "engine", "perguntas-seguradora.json"), "utf8")));
  });
});

describe("MSP kit: every gap becomes a sellable service", () => {
  it("has a service, a pitch and ready messages for each of the 12 controls", () => {
    for (const id of ids) {
      const s = MSP_SERVICES[id];
      expect(s, id).toBeTruthy();
      for (const f of [s.service, s.pitch, s.whatsapp, s.emailSubject, s.emailBody]) expect(f.length, id).toBeGreaterThan(10);
    }
  });

  it("has objection answers", () => {
    expect(MSP_OBJECTIONS.length).toBeGreaterThanOrEqual(5);
    for (const o of MSP_OBJECTIONS) expect(o.q && o.a).toBeTruthy();
  });

  it("builds the sheet only from real gaps (not met or partial), with the revenue from the config file", () => {
    const sheet = buildMspSheet({ C03: "nao_atende", C06: "parcial", C04: "atende", C05: "sem_dado" }, { cliente: "Empresa X", parceiro: "MSP Y" });
    expect(sheet.gaps.map((g) => g.controlId)).toEqual(["C03", "C06"]);
    const rev = config.receita_mensal_estimada_msp_centavos;
    expect(sheet.totalMonthlyCents).toBe(rev.C03 + rev.C06);
    expect(sheet.gaps[0].monthlyCents).toBe(rev.C03);
  });

  it("fills in the client and partner names and leaves no placeholder behind", () => {
    const sheet = buildMspSheet({ C03: "nao_atende" }, { cliente: "Empresa X", parceiro: "MSP Y" });
    const g = sheet.gaps[0];
    expect(g.whatsapp).toContain("Empresa X");
    expect(`${g.whatsapp}${g.emailBody}${g.emailSubject}`).not.toMatch(/\{[a-z]+\}/);
    expect(g.emailBody).toContain("MSP Y");
  });

  it("an empty or fully met client has an empty sheet and zero revenue", () => {
    expect(buildMspSheet({}, { cliente: "A", parceiro: "B" })).toMatchObject({ gaps: [], totalMonthlyCents: 0 });
  });

  it("messages carry no price, and no forbidden phrase or over-promise (honest scope of 6 checks)", () => {
    const text = allKitText();
    for (const phrase of [...banned.filter((b) => b !== "certificado"), ...overpromise]) expect(text, phrase).not.toContain(phrase);
    for (const id of ids) expect(`${MSP_SERVICES[id].whatsapp}${MSP_SERVICES[id].emailBody}`, id).not.toMatch(/r\$\s?\d/i);
  });
});

describe("broker kit", () => {
  it("answers the 5 essential questions at the top, each from its mapped controls", () => {
    expect(INSURER_QUESTIONS).toHaveLength(5);
    const met: Record<string, "atende"> = Object.fromEntries(ids.map((c) => [c, "atende" as const]));
    expect(INSURER_QUESTIONS.map((q) => answerQuestion(q, met))).toEqual(["Sim", "Sim", "Sim", "Sim", "Sim"]);
    expect(answerQuestion(INSURER_QUESTIONS[1], { C06: "atende", C07: "nao_atende" })).toBe("Não");
    expect(answerQuestion(INSURER_QUESTIONS[1], { C06: "atende", C07: "parcial" })).toBe("Parcial");
    expect(answerQuestion(INSURER_QUESTIONS[0], {})).toBe("Sem dado");
  });

  it("the questions are configurable placeholders until the real ones arrive", () => {
    for (const q of INSURER_QUESTIONS) {
      expect(q.placeholder).toBe(true);
      expect(q.texto).toMatch(/^\[PERGUNTA \d/);
    }
  });

  it("the summary speaks in insurance language, leads with the 5 answers and offers an audit without a price", () => {
    const s = brokerSummary({ C03: "atende", C06: "atende", C07: "nao_atende", C04: "atende", C05: "parcial", C12: "nao_atende" }, ["C03", "C06"], { cliente: "Empresa X" });
    expect(s.topAnswers).toHaveLength(5);
    expect(s.topAnswers[1].resposta).toBe("Não");
    expect(s.headline).toContain("Empresa X");
    expect(s.headline.toLowerCase()).toMatch(/preparo|cotação/);
    expect(s.audit).toBe(AUDIT_OFFER);
    expect(AUDIT_OFFER).toMatch(/proposta sob medida/i);
    expect(AUDIT_OFFER).not.toMatch(/r\$/i);
    expect(JSON.stringify(s).toLowerCase()).not.toMatch(/garant|aceita[çc][ãa]o certa|desconto/);
  });

  it("every argument cites a source that is AVAILABLE in the library, or says it is not in the library", () => {
    const index = lib("INDEX.md");
    const available = new Set(
      index.split("\n").filter((l) => l.startsWith("| REF-") && l.split("|")[9]?.trim() === "disponivel").map((l) => l.split("|")[1].trim()),
    );
    expect(ARGUMENTS.length).toBeGreaterThanOrEqual(3);
    for (const a of ARGUMENTS) {
      if (a.fonte === null) expect(a.nota).toBe("não está na biblioteca");
      else expect(available.has(a.fonte), `${a.fonte} não está disponível na biblioteca`).toBe(true);
    }
  });
});

describe("the internal sheet is never shown to the client", () => {
  it("sales-kit is imported only from the partner area (app/corretor) and its own tests", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const f = join(dir, n);
        if (n === "node_modules" || n === ".next") return [];
        return statSync(f).isDirectory() ? walk(f) : /\.(ts|tsx)$/.test(n) ? [f] : [];
      });
    const importers = [...walk(join(ROOT, "apps", "web", "app")), ...walk(join(ROOT, "apps", "web", "lib"))].filter(
      (f) => /sales-kit"/.test(readFileSync(f, "utf8")) && !/sales-kit\.(test\.)?ts$/.test(f),
    );
    expect(importers.length).toBeGreaterThan(0);
    for (const f of importers) expect(f.replace(/\\/g, "/")).toContain("/app/corretor/");
  });
});
