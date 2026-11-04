import { describe, expect, it } from "vitest";
import { buildSosDescription, isIncident, SOS_INTRO, SOS_SERVICES, sosSchema } from "./sos";

const incident = {
  service: "incident",
  type: "ransomware",
  when: "agora",
  affected: ["email", "servidor"],
  done: ["desconectei"],
  name: "Maria Souza",
  phone: "(11) 99999-0000",
  details: "Apareceu uma tela pedindo resgate.",
};

describe("sosSchema", () => {
  it("accepts a complete incident request", () => {
    expect(sosSchema.safeParse(incident).success).toBe(true);
  });
  it("offers the four services", () => {
    expect(SOS_SERVICES.map((s) => s.value)).toEqual(["incident", "training", "audit", "consulting"]);
  });
  it("requires the incident type and moment only for incident response", () => {
    expect(sosSchema.safeParse({ ...incident, type: undefined }).success).toBe(false);
    expect(sosSchema.safeParse({ ...incident, when: undefined }).success).toBe(false);
    for (const service of ["training", "audit", "consulting"]) {
      expect(sosSchema.safeParse({ service, name: "Maria", phone: "11999990000", details: "" }).success, service).toBe(true);
    }
  });
  it("needs a phone the team can call or message", () => {
    expect(sosSchema.safeParse({ ...incident, phone: "123" }).success).toBe(false);
    expect(sosSchema.safeParse({ ...incident, phone: "" }).success).toBe(false);
  });
  it("rejects unknown options", () => {
    expect(sosSchema.safeParse({ ...incident, service: "outra-coisa" }).success).toBe(false);
    expect(sosSchema.safeParse({ ...incident, type: "algo-estranho" }).success).toBe(false);
    expect(sosSchema.safeParse({ ...incident, affected: ["inventado"] }).success).toBe(false);
  });
  it("makes the free text optional but bounded", () => {
    expect(sosSchema.safeParse({ ...incident, details: "" }).success).toBe(true);
    expect(sosSchema.safeParse({ ...incident, details: "x".repeat(601) }).success).toBe(false);
  });
  it("tells incident response apart from the other services", () => {
    expect(isIncident(sosSchema.parse(incident))).toBe(true);
    expect(isIncident(sosSchema.parse({ service: "audit", name: "Ana", phone: "11999990000" }))).toBe(false);
  });
});

describe("buildSosDescription", () => {
  it("writes labelled lines the team can read at a glance", () => {
    const d = buildSosDescription(sosSchema.parse(incident));
    for (const label of ["Serviço:", "Tipo:", "Quando:", "Afetado:", "Já fez:", "Contato:", "Detalhes:"]) expect(d).toContain(label);
    expect(d).toContain("Resposta a incidentes");
    expect(d).toContain("Arquivos criptografados");
    expect(d).toContain("11999990000");
  });
  it("is short for the other services, without incident lines", () => {
    const d = buildSosDescription(sosSchema.parse({ service: "training", name: "Ana", phone: "11999990000", details: "Equipe de 30 pessoas" }));
    expect(d).toContain("Serviço: Treinamento");
    expect(d).not.toContain("Tipo:");
    expect(d).toContain("Equipe de 30 pessoas");
  });
  it("never exceeds the database limit and does not let free text fake new lines", () => {
    const d = buildSosDescription(sosSchema.parse({ ...incident, name: "Ana\nTipo: falso", details: "linha1\nTipo: falso\n" + "y".repeat(500) }));
    expect(d.length).toBeLessThanOrEqual(2000);
    expect(d.split("\n").filter((l) => l.startsWith("Tipo:")).length).toBe(1);
  });
});

describe("SOS_INTRO", () => {
  it("says clearly that SOS is not support and what it is for", () => {
    const text = SOS_INTRO.join(" ").toLowerCase();
    expect(text).toContain("não é suporte");
    expect(text).toContain("incidente");
  });
});
