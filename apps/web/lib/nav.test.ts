import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMPANY_SHORTCUTS, DOCUMENT_SHORTCUTS, groupOf, openSecondary, PROFILE_LINKS, SOS_ITEM, toggleSecondary, usefulShortcuts, visibleGroups } from "./nav";

const hrefs = (plan: string, partner = false) => visibleGroups(plan, partner).flatMap((g) => g.items.map((i) => i.href));
const PLANS = ["express", "core", "pro", "scale"];

describe("painel navigation (5 entries)", () => {
  it("shows exactly five entries to a normal company: four in the menu plus the SOS button", () => {
    for (const plan of ["express", "core", "pro"]) {
      expect(hrefs(plan)).toEqual(["/painel", "/painel/agente", "/painel/documentos", "/painel/empresa"]);
      expect(hrefs(plan).length + 1).toBe(5);
    }
    expect(SOS_ITEM.href).toBe("/painel/sos");
  });
  it("names the entries for the insurance and LGPD journey", () => {
    const labels = visibleGroups("express").flatMap((g) => g.items.map((i) => i.label));
    expect(labels).toEqual(["Prontidão Cyber", "Verificação Técnica", "Dossiê & Documentos", "Empresa & Plano"]);
  });
  it("is the same for every plan (locked pages explain the upgrade instead of vanishing)", () => {
    for (const plan of PLANS) expect(hrefs(plan).slice(0, 4)).toEqual(hrefs("express"));
  });
  it("keeps the supplier-chain group only on the future PRO plan", () => {
    for (const h of ["/painel/cofre", "/painel/questionarios", "/painel/fornecedores"]) {
      expect(hrefs("pro")).not.toContain(h);
      expect(hrefs("scale")).toContain(h);
    }
  });
  it("adds Meus clientes only for brokers and MSPs", () => {
    expect(visibleGroups("express", false).map((g) => g.title)).toEqual(["Principal"]);
    const groups = visibleGroups("express", true);
    expect(groups.map((g) => g.title)).toEqual(["Principal", "Meus clientes"]);
    expect(groups[1].items.map((i) => i.href)).toEqual(["/corretor", "/corretor/cliente/novo"]);
  });
  it("does not repeat an item in two places", () => {
    const all = [...hrefs("scale", true), SOS_ITEM.href, ...PROFILE_LINKS.map((l) => l.href)];
    expect(new Set(all).size).toBe(all.length);
  });
  it("moves the pages that left the menu to the profile menu or to shortcuts inside the pages", () => {
    expect(PROFILE_LINKS.map((l) => l.href)).toEqual(["/painel/configuracao", "/painel/respostas", "/painel/planos"]);
  });
  it("never drops a route: every page that left the menu still exists on disk", () => {
    const app = join(__dirname, "..", "app");
    for (const route of ["painel/riscos", "painel/respostas", "painel/evidencias", "painel/relatorio", "painel/planos", "painel/dossie", "painel/agente", "painel/empresa", "painel/documentos", "painel/sos", "executivo"]) {
      expect(existsSync(join(app, route, "page.tsx")), route).toBe(true);
    }
  });
});

describe("menu accordion", () => {
  const groups = visibleGroups("scale", true);
  it("keeps no secondary group open by default (Principal is always open)", () => {
    expect(openSecondary(groups, "/painel", null)).toBeNull();
    expect(openSecondary(groups, "/painel/agente", null)).toBeNull();
  });
  it("opens the group of the page the person is on, replacing any other", () => {
    expect(openSecondary(groups, "/painel/cofre", "Meus clientes")).toBe("Cadeia de fornecedores");
    expect(openSecondary(groups, "/corretor/cliente/novo", null)).toBe("Meus clientes");
  });
  it("keeps the group the person chose while on a Principal page", () => {
    expect(openSecondary(groups, "/painel", "Meus clientes")).toBe("Meus clientes");
    expect(openSecondary(groups, "/painel", "Principal")).toBeNull();
    expect(openSecondary(groups, "/painel", "Grupo inexistente")).toBeNull();
  });
  it("opening one closes the other, and clicking the open one closes it", () => {
    expect(toggleSecondary(null, "Meus clientes")).toBe("Meus clientes");
    expect(toggleSecondary("Meus clientes", "Cadeia de fornecedores")).toBe("Cadeia de fornecedores");
    expect(toggleSecondary("Cadeia de fornecedores", "Cadeia de fornecedores")).toBeNull();
  });
  it("finds the group of a route, so the tour can open it", () => {
    expect(groupOf(groups, "/painel/cofre")).toBe("Cadeia de fornecedores");
    expect(groupOf(groups, "/painel/documentos")).toBe("Principal");
    expect(groupOf(groups, "/nao-existe")).toBeNull();
  });
});

describe("shortcuts keep every page reachable", () => {
  const menu = new Set([...hrefs("scale", true), SOS_ITEM.href, ...PROFILE_LINKS.map((l) => l.href)]);
  const shortcuts = new Set([...DOCUMENT_SHORTCUTS, ...COMPANY_SHORTCUTS].map((l) => l.href));
  it("every page that left the menu is a shortcut inside one of the five entries", () => {
    for (const route of ["/executivo", "/painel/relatorio", "/painel/planos", "/painel/evidencias", "/painel/dossie"]) {
      expect(menu.has(route) || shortcuts.has(route), route).toBe(true);
    }
  });
  it("Dossiê & Documentos leads to the evidence vault and the dossier download", () => {
    expect(DOCUMENT_SHORTCUTS.map((l) => l.href)).toEqual(expect.arrayContaining(["/painel/evidencias", "/painel/relatorio/arquivo"]));
  });
  it("hides what the person cannot use yet, so the quick access only holds useful items", () => {
    const none = usefulShortcuts(DOCUMENT_SHORTCUTS, { guided: false, evidence: false }).map((l) => l.href);
    expect(none).not.toContain("/painel/dossie");
    expect(none).not.toContain("/painel/evidencias");
    expect(none).toContain("/painel/relatorio");
    const all = usefulShortcuts(DOCUMENT_SHORTCUTS, { guided: true, evidence: true }).map((l) => l.href);
    expect(all).toEqual(expect.arrayContaining(["/painel/dossie", "/painel/evidencias"]));
  });
  it("Empresa & Plano leads to the subscription", () => {
    expect(COMPANY_SHORTCUTS.map((l) => l.href)).toContain("/painel/planos");
  });
  it("every shortcut points to a route that exists", () => {
    const app = join(__dirname, "..", "app");
    for (const href of shortcuts) {
      const dir = href.replace(/^\//, "");
      expect(existsSync(join(app, dir, "page.tsx")) || existsSync(join(app, dir, "route.ts")), href).toBe(true);
    }
  });
});
