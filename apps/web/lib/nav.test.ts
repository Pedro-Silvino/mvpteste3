import { describe, expect, it } from "vitest";
import { groupOf, openSecondary, PROFILE_LINKS, SOS_ITEM, toggleSecondary, visibleGroups } from "./nav";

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
    expect(PROFILE_LINKS.map((l) => l.href)).toEqual(["/painel/empresa", "/painel/configuracao", "/painel/respostas"]);
  });
});

describe("menu accordion", () => {
  const groups = visibleGroups("scale", true);
  it("keeps no secondary group open by default (Principal is always open)", () => {
    expect(openSecondary(groups, "/painel", null)).toBeNull();
    expect(openSecondary(groups, "/painel/riscos", null)).toBeNull();
  });
  it("opens the group of the page the person is on, replacing any other", () => {
    expect(openSecondary(groups, "/painel/evidencias", "Meus clientes")).toBe("Provas e documentos");
    expect(openSecondary(groups, "/corretor/cliente/novo", null)).toBe("Meus clientes");
  });
  it("keeps the group the person chose while on a Principal page", () => {
    expect(openSecondary(groups, "/painel", "Meus clientes")).toBe("Meus clientes");
    expect(openSecondary(groups, "/painel", "Principal")).toBeNull(); // Principal is never a secondary group
    expect(openSecondary(groups, "/painel", "Grupo inexistente")).toBeNull();
  });
  it("opening one closes the other, and clicking the open one closes it", () => {
    expect(toggleSecondary(null, "Meus clientes")).toBe("Meus clientes");
    expect(toggleSecondary("Meus clientes", "Provas e documentos")).toBe("Provas e documentos");
    expect(toggleSecondary("Provas e documentos", "Provas e documentos")).toBeNull();
  });
  it("finds the group of a route, so the tour can open it", () => {
    expect(groupOf(groups, "/painel/evidencias")).toBe("Provas e documentos");
    expect(groupOf(groups, "/painel/riscos")).toBe("Principal");
    expect(groupOf(groups, "/nao-existe")).toBeNull();
  });
});
