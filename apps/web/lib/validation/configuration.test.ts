import { describe, expect, it } from "vitest";
import { configurationSchema } from "./configuration";

const ok = { cnpj: "11.222.333/0001-81", legalName: "", employeesRange: "11-50", sector: "servicos" };

describe("configurationSchema", () => {
  it("accepts a valid CNPJ and keeps only the digits; the legal name is optional", () => {
    const r = configurationSchema.safeParse(ok);
    expect(r.success && r.data.cnpj).toBe("11222333000181");
    expect(configurationSchema.safeParse({ ...ok, legalName: undefined }).success).toBe(true);
  });
  it("rejects a CNPJ with a wrong check digit, repeated digits or the wrong size", () => {
    for (const cnpj of ["11222333000182", "11111111111111", "123", ""]) expect(configurationSchema.safeParse({ ...ok, cnpj }).success, cnpj).toBe(false);
  });
  it("requires size and sector", () => {
    expect(configurationSchema.safeParse({ ...ok, employeesRange: "" }).success).toBe(false);
    expect(configurationSchema.safeParse({ ...ok, sector: "" }).success).toBe(false);
    expect(configurationSchema.safeParse({ ...ok, sector: "nao-existe" }).success).toBe(false);
  });
});
