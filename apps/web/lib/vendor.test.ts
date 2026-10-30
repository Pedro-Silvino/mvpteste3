import { describe, expect, it } from "vitest";
import { isVendorToken, isComplete, vendorAnswersSchema, VENDOR_CONTROLS, workerEvidenceUrl } from "./vendor";

const TOKEN = "vnd_" + "a".repeat(64);

describe("isVendorToken", () => {
  it("accepts only vnd_ + 64 hex", () => {
    expect(isVendorToken(TOKEN)).toBe(true);
    expect(isVendorToken("vnd_" + "a".repeat(63))).toBe(false);
    expect(isVendorToken("snt_" + "a".repeat(64))).toBe(false);
    expect(isVendorToken("vnd_" + "G".repeat(64))).toBe(false);
    expect(isVendorToken(`${TOKEN}/../x`)).toBe(false);
    expect(isVendorToken("")).toBe(false);
  });
});

describe("answers", () => {
  const all = Object.fromEntries(VENDOR_CONTROLS.map((c) => [c.id, "sim"]));
  it("has the 12 controls of Base 12", () => {
    expect(VENDOR_CONTROLS).toHaveLength(12);
    expect(VENDOR_CONTROLS[0].id).toBe("C01");
  });
  it("accepts a full valid set and detects completeness", () => {
    expect(vendorAnswersSchema.safeParse(all).success).toBe(true);
    expect(isComplete(all)).toBe(true);
    expect(isComplete({ ...all, C05: undefined })).toBe(false);
    expect(isComplete({})).toBe(false);
  });
  it("rejects unknown controls and unknown values", () => {
    expect(vendorAnswersSchema.safeParse({ ...all, C99: "sim" }).success).toBe(false);
    expect(vendorAnswersSchema.safeParse({ ...all, C01: "talvez" }).success).toBe(false);
  });
});

describe("workerEvidenceUrl", () => {
  it("builds the upload URL from the worker base and encodes the control", () => {
    expect(workerEvidenceUrl("https://w.example.com/", TOKEN, "C03")).toBe(`https://w.example.com/tprm/vendor/${TOKEN}/evidence?control=C03`);
  });
  it("refuses a non-https base (except localhost) and a bad token or control", () => {
    expect(workerEvidenceUrl("http://w.example.com", TOKEN, "C03")).toBeNull();
    expect(workerEvidenceUrl("http://localhost:8000", TOKEN, "C03")).not.toBeNull();
    expect(workerEvidenceUrl("https://w.example.com", "x", "C03")).toBeNull();
    expect(workerEvidenceUrl("https://w.example.com", TOKEN, "../C03")).toBeNull();
    expect(workerEvidenceUrl(undefined, TOKEN, "C03")).toBeNull();
  });
});

import { canUseTprm, chainScore, inviteLink, vendorFormSchema } from "./vendor";

describe("canUseTprm", () => {
  it("mirrors org_can_use_tprm", () => {
    for (const p of ["scale", "360"]) expect(canUseTprm(p)).toBe(true);
    for (const p of ["express", "core", "pro", "dossie", null, undefined]) expect(canUseTprm(p)).toBe(false);
  });
});

describe("vendorFormSchema", () => {
  const ok = { name: "Gráfica Beta Ltda", cnpj: "11.222.333/0001-81", email: "Contato@Beta.com.br", domain: "BETA.com.br", criticality: "alta" };
  it("normalises CNPJ, e-mail and domain", () => {
    const r = vendorFormSchema.safeParse(ok);
    expect(r.success && r.data).toMatchObject({ cnpj: "11222333000181", email: "contato@beta.com.br", domain: "beta.com.br" });
  });
  it("rejects invalid CNPJ, e-mail, domain, short name and unknown criticality", () => {
    expect(vendorFormSchema.safeParse({ ...ok, cnpj: "11.222.333/0001-80" }).success).toBe(false);
    expect(vendorFormSchema.safeParse({ ...ok, email: "sem-arroba" }).success).toBe(false);
    expect(vendorFormSchema.safeParse({ ...ok, domain: "http://beta.com.br/x" }).success).toBe(false);
    expect(vendorFormSchema.safeParse({ ...ok, domain: "localhost" }).success).toBe(false);
    expect(vendorFormSchema.safeParse({ ...ok, name: "a" }).success).toBe(false);
    expect(vendorFormSchema.safeParse({ ...ok, criticality: "extrema" }).success).toBe(false);
  });
});

describe("chainScore", () => {
  it("weights by criticality like the worker (alta 3, média 2, baixa 1)", () => {
    expect(chainScore([{ tprm_score: 90, criticality: "baixa" }, { tprm_score: 30, criticality: "alta" }])).toBe(45);
    expect(chainScore([{ tprm_score: null, criticality: "alta" }])).toBeNull();
    expect(chainScore([])).toBeNull();
  });
});

describe("inviteLink", () => {
  it("builds the vendor link from the app URL and refuses a bad token", () => {
    expect(inviteLink("https://app.datadops.com.br/", TOKEN)).toBe(`https://app.datadops.com.br/fornecedor/${TOKEN}`);
    expect(() => inviteLink("https://app.datadops.com.br", "x")).toThrow();
  });
});
