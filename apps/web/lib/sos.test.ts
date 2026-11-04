import { describe, expect, it } from "vitest";
import { buildSosDescription, SOS_INTRO, sosSchema } from "./sos";

const valid = {
  type: "ransomware",
  when: "agora",
  affected: ["email", "servidor"],
  done: ["desconectei"],
  need: ["conter", "investigar"],
  name: "Maria Souza",
  phone: "(11) 99999-0000",
  besttime: "qualquer",
  details: "Apareceu uma tela pedindo resgate.",
};

describe("sosSchema", () => {
  it("accepts a complete, light questionnaire", () => {
    expect(sosSchema.safeParse(valid).success).toBe(true);
  });
  it("needs at least one thing the client wants from the team", () => {
    expect(sosSchema.safeParse({ ...valid, need: [] }).success).toBe(false);
  });
  it("needs a phone the team can call or message", () => {
    expect(sosSchema.safeParse({ ...valid, phone: "123" }).success).toBe(false);
    expect(sosSchema.safeParse({ ...valid, phone: "" }).success).toBe(false);
  });
  it("rejects unknown options", () => {
    expect(sosSchema.safeParse({ ...valid, type: "algo-estranho" }).success).toBe(false);
    expect(sosSchema.safeParse({ ...valid, affected: ["inventado"] }).success).toBe(false);
  });
  it("makes the free text optional but bounded", () => {
    expect(sosSchema.safeParse({ ...valid, details: "" }).success).toBe(true);
    expect(sosSchema.safeParse({ ...valid, details: "x".repeat(601) }).success).toBe(false);
  });
});

describe("buildSosDescription", () => {
  it("writes labelled lines the team can read at a glance", () => {
    const d = buildSosDescription(sosSchema.parse(valid));
    for (const label of ["Tipo:", "Quando:", "Afetado:", "Já fez:", "Precisa de:", "Contato:", "Detalhes:"]) expect(d).toContain(label);
    expect(d).toContain("Arquivos criptografados");
    expect(d).toContain("11999990000");
  });
  it("never exceeds the database limit and does not let free text fake new lines", () => {
    const d = buildSosDescription(sosSchema.parse({ ...valid, name: "Ana\nTipo: falso", details: "linha1\nTipo: falso\n" + "y".repeat(500) }));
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
