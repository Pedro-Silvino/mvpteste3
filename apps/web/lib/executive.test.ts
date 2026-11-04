import { describe, expect, it } from "vitest";
import { executiveSummary, externalFindings, externalVerdict, EXTERNAL_EXPLAIN, EXTERNAL_SCOPE } from "./executive";

const IDS = ["X01", "X02", "X03", "X04", "X05", "X06"];
const STATUSES = ["ok", "parcial", "falha", "sem_dado"] as const;
// "certificado" aparece como termo técnico (certificado TLS do site); o que a marca proíbe é chamar o diagnóstico de certificação.
const BAD = ["empresa segura", "100% seguro", "risco zero", "certificação", "blindagem", "garantia de aceitação", "desconto no seguro"];

describe("external check explanations", () => {
  it("explain every public check, in every possible result", () => {
    for (const id of IDS) {
      const e = EXTERNAL_EXPLAIN[id];
      expect(e, id).toBeDefined();
      expect(e.name.length).toBeGreaterThan(3);
      expect(e.did.length).toBeGreaterThan(20);
      expect(e.means.length).toBeGreaterThan(20);
      expect(e.action.length).toBeGreaterThan(10);
      for (const s of STATUSES) expect(e.found[s].length, `${id} ${s}`).toBeGreaterThan(15);
    }
  });
  it("never uses words the brand rules forbid", () => {
    const all = JSON.stringify(EXTERNAL_EXPLAIN).toLowerCase() + EXTERNAL_SCOPE.toLowerCase();
    for (const bad of BAD) expect(all).not.toContain(bad);
  });
});

describe("externalFindings", () => {
  it("returns the six checks in order and treats a missing result as no data", () => {
    const f = externalFindings({ X01: "ok", X02: "falha" });
    expect(f.map((x) => x.id)).toEqual(IDS);
    expect(f[0].status).toBe("ok");
    expect(f[1].status).toBe("falha");
    expect(f[2].status).toBe("sem_dado");
    expect(f[1].found).toBe(EXTERNAL_EXPLAIN.X02.found.falha);
  });
  it("copes with no scan at all", () => {
    expect(externalFindings(null).every((x) => x.status === "sem_dado")).toBe(true);
  });
});

describe("externalVerdict", () => {
  it("never claims the whole company is safe, even with a perfect score", () => {
    const v = externalVerdict(100, { X01: "ok", X02: "ok", X03: "ok", X04: "ok", X05: "ok", X06: "ok" });
    const text = `${v.headline} ${v.body}`.toLowerCase();
    expect(text).toContain("não significa");
    for (const bad of BAD) expect(text).not.toContain(bad);
    expect(v.tone).toBe("good");
  });
  it("names what needs attention when something failed", () => {
    const v = externalVerdict(80, { X01: "ok", X02: "falha", X04: "parcial" });
    expect(v.body).toContain("E-mail com DMARC");
    expect(v.tone).toBe("warn");
    expect(externalVerdict(50, { X02: "falha" }).tone).toBe("bad");
  });
  it("says so when the scan did not finish", () => {
    expect(externalVerdict(null, null).tone).toBe("none");
  });
});

describe("executiveSummary", () => {
  const threats = [
    { level: "Alto" }, { level: "Alto" }, { level: "Médio" }, { level: "Baixo" }, { level: "Sem dado" },
  ];
  it("states the score, the band and how many attack types are at high exposure", () => {
    const s = executiveSummary({ score: 54, bandLabel: "Em construção", threats });
    expect(s).toContain("54");
    expect(s).toContain("Em construção");
    expect(s).toMatch(/2 dos 5 tipos de ataque/);
  });
  it("is calm when nothing is at high exposure", () => {
    const s = executiveSummary({ score: 92, bandLabel: "Madura", threats: [{ level: "Baixo" }, { level: "Baixo" }] });
    expect(s).not.toMatch(/\d dos \d tipos/);
    for (const bad of BAD) expect(s.toLowerCase()).not.toContain(bad);
  });
});
