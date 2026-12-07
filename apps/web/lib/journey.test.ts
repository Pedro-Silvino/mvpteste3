import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { needsToShow, NEEDS } from "./journey";
import { PROFILES } from "./profiles";

const banned = [...readFileSync(join(__dirname, "..", "..", "..", "docs", "referencias", "frases-proibidas.md"), "utf8").matchAll(/^- "(.+)"\s*$/gm)].map((m) => m[1].toLowerCase());
const routes = ["/painel/documentos", "/painel/evidencias", "/painel/dossie", "/painel/agente"];

describe("journey by need", () => {
  it("only points to screens that exist", () => {
    for (const n of Object.values(NEEDS)) for (const s of n.steps) expect(routes, `${n.id}: ${s.href}`).toContain(s.href);
  });

  it("shows the profile's own needs, LGPD first", () => {
    expect(needsToShow(PROFILES.cartorio).needs.map((n) => n.id)).toEqual(["lgpd", "provimento_cnj"]);
    expect(needsToShow(PROFILES["cliente-corretor"]).needs.map((n) => n.id)).toEqual(["lgpd", "ciberseguro"]);
    expect(needsToShow(PROFILES.cartorio).choose).toBe(false);
  });

  it("lets a generic company or an unknown profile choose among all three", () => {
    for (const p of [null, PROFILES.empresa]) {
      const r = needsToShow(p);
      expect(r.choose).toBe(true);
      expect(r.needs.map((n) => n.id)).toEqual(["lgpd", "ciberseguro", "provimento_cnj"]);
    }
  });

  it("states that the CNJ text is not in the library and never cites an article or a deadline", () => {
    expect(NEEDS.provimento_cnj.why).toContain("[não está na biblioteca]");
    const all = JSON.stringify(NEEDS).toLowerCase();
    expect(all).not.toMatch(/art\.?\s*\d|artigo\s*\d|prazo de \d|\d+ dias/);
  });

  it("uses no forbidden phrase", () => {
    const all = JSON.stringify(NEEDS).toLowerCase();
    for (const b of banned.filter((x) => x !== "certificado")) expect(all, b).not.toContain(b);
  });
});
