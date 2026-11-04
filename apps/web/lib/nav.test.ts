import { describe, expect, it } from "vitest";
import { groupOf, openGroups, PROFILE_LINKS, SOS_ITEM, visibleGroups } from "./nav";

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
  it("puts the executive report right after the overview, for everyone", () => {
    for (const plan of ["express", "core", "pro", "scale"]) expect(hrefs(plan).slice(0, 2)).toEqual(["/painel", "/executivo"]);
  });
  it("adds Meus clientes below Provas e documentos only for brokers and MSPs", () => {
    expect(visibleGroups("express", false).map((g) => g.title)).not.toContain("Meus clientes");
    const titles = visibleGroups("express", true).map((g) => g.title);
    expect(titles).toEqual(["Principal", "Provas e documentos", "Meus clientes"]);
    const clients = visibleGroups("express", true).find((g) => g.title === "Meus clientes")!;
    expect(clients.items.map((i) => i.href)).toEqual(["/corretor", "/corretor/cliente/novo"]);
  });
  it("moves company data and answers to the profile menu", () => {
    expect(PROFILE_LINKS.map((l) => l.href)).toEqual(["/painel/empresa", "/painel/respostas"]);
  });
});

describe("collapsible menu groups", () => {
  const groups = visibleGroups("scale", true);
  it("opens only the first group by default", () => {
    expect(openGroups(groups, "/painel", null)).toEqual(["Principal"]);
  });
  it("also opens the group of the page the person is on", () => {
    expect(openGroups(groups, "/painel/evidencias", null)).toEqual(["Principal", "Provas e documentos"]);
    expect(openGroups(groups, "/corretor/cliente/novo", null)).toEqual(["Principal", "Meus clientes"]);
  });
  it("keeps what the person left open and still reveals the current page", () => {
    expect(openGroups(groups, "/painel/cofre", ["Meus clientes"])).toEqual(["Meus clientes", "Cadeia de fornecedores"]);
    expect(openGroups(groups, "/painel/relatorio", [])).toEqual(["Principal"]);
  });
  it("finds the group of a route, so the tour can open it", () => {
    expect(groupOf(groups, "/painel/evidencias")).toBe("Provas e documentos");
    expect(groupOf(groups, "/painel/riscos")).toBe("Principal");
    expect(groupOf(groups, "/nao-existe")).toBeNull();
  });
});

