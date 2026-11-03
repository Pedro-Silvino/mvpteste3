import { describe, expect, it } from "vitest";
import { PROFILE_LINKS, SOS_ITEM, visibleGroups } from "./nav";

const hrefs = (plan: string) => visibleGroups(plan).flatMap((g) => g.items.map((i) => i.href));

describe("painel navigation", () => {
  it("groups the free plan into Principal and Provas, without empty groups", () => {
    const groups = visibleGroups("express");
    expect(groups.map((g) => g.title)).toEqual(["Principal", "Provas e documentos"]);
    expect(groups.every((g) => g.items.length > 0)).toBe(true);
  });
  it("keeps Riscos, Relatório and Planos in the main menu for everyone", () => {
    for (const plan of ["express", "core", "pro", "scale"]) {
      expect(hrefs(plan)).toEqual(expect.arrayContaining(["/painel", "/painel/riscos", "/painel/relatorio", "/painel/planos"]));
    }
  });
  it("shows the dossier only on guided plans", () => {
    expect(hrefs("express")).not.toContain("/painel/dossie");
    expect(hrefs("core")).not.toContain("/painel/dossie");
    expect(hrefs("pro")).toContain("/painel/dossie");
  });
  it("shows vault, questionnaires and vendors only on the future PRO plan", () => {
    for (const h of ["/painel/cofre", "/painel/questionarios", "/painel/fornecedores"]) {
      expect(hrefs("pro")).not.toContain(h);
      expect(hrefs("scale")).toContain(h);
    }
    expect(visibleGroups("scale").map((g) => g.title)).toContain("Cadeia de fornecedores");
  });
  it("does not repeat an item in two places", () => {
    const all = [...hrefs("scale"), SOS_ITEM.href, ...PROFILE_LINKS.map((l) => l.href)];
    expect(new Set(all).size).toBe(all.length);
  });
  it("moves company data and answers to the profile menu", () => {
    expect(PROFILE_LINKS.map((l) => l.href)).toEqual(["/painel/empresa", "/painel/respostas"]);
  });
});
