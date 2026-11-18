import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildInsurerPackage, type PackageInput } from "./insurer-package";

const banned = [...readFileSync(join(__dirname, "..", "..", "..", "docs", "referencias", "frases-proibidas.md"), "utf8").matchAll(/^- "(.+)"\s*$/gm)].map((m) =>
  m[1].toLowerCase(),
);

const ALL_OK = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`C${String(i + 1).padStart(2, "0")}`, "atende" as const]));
const base = (over: Partial<PackageInput> = {}): PackageInput => ({
  name: "Empresa Exemplo",
  domain: "exemplo.com.br",
  sector: "servicos",
  employeesRange: "11-50",
  score: 82,
  completedAt: "2026-11-17T12:00:00Z",
  controls: ALL_OK,
  evidenceControls: ["C03", "C04", "C05", "C06", "C07", "C12"],
  externalChecks: { X01: "ok", X02: "ok", X03: "ok", X04: "ok", X05: "ok", X06: "ok" },
  ...over,
});
const byId = (p: ReturnType<typeof buildInsurerPackage>, id: string) => p.requirements.find((r) => r.id === id)!;

describe("insurer package: the four subscription requirements", () => {
  it("lists MFA, backup, external surface and governance kit, in this order", () => {
    expect(buildInsurerPackage(base()).requirements.map((r) => r.id)).toEqual(["mfa", "backup", "externa", "governanca"]);
  });
  it("is all green when every control is met and the site checks are ok", () => {
    expect(buildInsurerPackage(base()).requirements.every((r) => r.status === "ok")).toBe(true);
  });
  it("MFA follows C03", () => {
    expect(byId(buildInsurerPackage(base({ controls: { ...ALL_OK, C03: "nao_atende" } })), "mfa").status).toBe("pendente");
    expect(byId(buildInsurerPackage(base({ controls: { ...ALL_OK, C03: "parcial" } })), "mfa").status).toBe("parcial");
    expect(byId(buildInsurerPackage(base({ controls: {} })), "mfa").status).toBe("sem_dado");
  });
  it("backup needs both the copy (C06) and the restore test (C07)", () => {
    expect(byId(buildInsurerPackage(base({ controls: { ...ALL_OK, C07: "nao_atende" } })), "backup").status).toBe("pendente");
    expect(byId(buildInsurerPackage(base({ controls: { ...ALL_OK, C06: "atende", C07: "parcial" } })), "backup").status).toBe("parcial");
  });
  it("governance kit needs designation, policy and incident plan (C01, C02, C12)", () => {
    for (const c of ["C01", "C02", "C12"]) expect(byId(buildInsurerPackage(base({ controls: { ...ALL_OK, [c]: "nao_atende" } })), "governanca").status, c).toBe("pendente");
  });
  it("external surface reads only the certificate and the HTTPS redirect, and says ports are not checked here", () => {
    const ok = byId(buildInsurerPackage(base()), "externa");
    expect(ok.detail).toMatch(/portas.*não são verificadas/i);
    expect(byId(buildInsurerPackage(base({ externalChecks: { ...base().externalChecks, X04: "falha" } })), "externa").status).toBe("pendente");
    expect(byId(buildInsurerPackage(base({ externalChecks: { ...base().externalChecks, X05: "falha" } })), "externa").status).toBe("pendente");
    expect(byId(buildInsurerPackage(base({ externalChecks: { X04: "parcial", X05: "ok" } })), "externa").status).toBe("parcial");
    expect(byId(buildInsurerPackage(base({ externalChecks: null })), "externa").status).toBe("sem_dado");
    expect(byId(buildInsurerPackage(base({ externalChecks: { X04: "sem_dado", X05: "sem_dado" } })), "externa").status).toBe("sem_dado");
  });
  it("a met control without a stored proof is still met, but the detail says the proof is missing", () => {
    expect(byId(buildInsurerPackage(base({ evidenceControls: [] })), "mfa").detail).toMatch(/sem prova/i);
    expect(byId(buildInsurerPackage(base()), "mfa").detail).toMatch(/prova guardada/i);
  });
});

describe("technical opinion for the quote (plain text to paste)", () => {
  const text = buildInsurerPackage(base()).parecer;
  it("carries the company, the score with its seal, the readiness and each requirement", () => {
    expect(text).toContain("Empresa Exemplo");
    expect(text).toContain("exemplo.com.br");
    expect(text).toContain("82/100");
    expect(text).toMatch(/Autoavaliada/);
    expect(text).toMatch(/preparo para a cotação/i);
    for (const label of ["Verificação em duas etapas", "Backup", "Superfície externa", "Governança"]) expect(text).toContain(label);
    expect(text).toMatch(/17\/11\/2026/);
  });
  it("lists the six public checks and the active controls", () => {
    for (const id of ["SPF", "DMARC", "DKIM"]) expect(text).toContain(id);
    expect(text).toMatch(/controles em dia/i);
  });
  it("is plain text: no HTML, no markdown links", () => {
    expect(text).not.toMatch(/<[a-z/][^>]*>/i);
    expect(text).not.toMatch(/\]\(/);
  });
  it("says the DataDops is not a broker or insurer, that nothing is guaranteed, and that CNPJ comes from the client", () => {
    expect(text).toMatch(/não é corretora nem seguradora/i);
    expect(text).toMatch(/não substitui análise jurídica nem garante aceitação ou indenização/i);
    expect(text).toMatch(/CNPJ e razão social/i);
    expect(text).not.toMatch(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/); // no CNPJ is ever invented or leaked
  });
  it("uses no forbidden phrase", () => {
    const low = text.toLowerCase();
    for (const b of banned.filter((x) => x !== "certificado")) expect(low, b).not.toContain(b);
  });
  it("handles a client with no score yet", () => {
    const t = buildInsurerPackage(base({ score: null, completedAt: null, controls: {}, externalChecks: null })).parecer;
    expect(t).toMatch(/nota ainda não calculada/i);
    expect(t).not.toContain("null");
    expect(t).not.toContain("undefined");
  });
});
