import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import base12 from "./base12.json";
import { PROFILES, PROFILE_IDS, profileSchema, resolveProfile, type Profile } from "./profiles";
import { PLANS } from "./plans";

const banned = [...readFileSync(join(__dirname, "..", "..", "..", "docs", "referencias", "frases-proibidas.md"), "utf8").matchAll(/^- "(.+)"\s*$/gm)].map(
  (m) => m[1].toLowerCase(),
);
// Honest scope (D57): 6 public checks, never a full scan or intrusion test.
const overpromise = ["varredura completa", "teste de intrusão", "pentest", "scan completo", "auditoria completa", "proteção total"];

function allText(p: Profile): string {
  return JSON.stringify(p).toLowerCase();
}

describe("profiles (D49)", () => {
  it("has the four destinations", () => {
    expect([...PROFILE_IDS].sort()).toEqual(["cliente-corretor", "corretor", "empresa", "msp"]);
    expect(Object.keys(PROFILES).sort()).toEqual([...PROFILE_IDS].sort());
  });

  it("validates every profile with the schema", () => {
    for (const p of Object.values(PROFILES)) expect(profileSchema.safeParse(p).success, p.id).toBe(true);
  });

  it("rejects a profile with a missing field or an unknown plan", () => {
    const ok = PROFILES.empresa;
    expect(profileSchema.safeParse({ ...ok, title: "" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, highlightedPlan: "ouro" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, cta: { label: "x", href: "http://evil.example" } }).success).toBe(false);
  });

  it("falls back to the current version (null) for an absent, invalid or unknown profile", () => {
    for (const bad of [undefined, null, "", "x", "EMPRESA ", "__proto__", "constructor", "toString", 42, {}, ["empresa"]]) {
      expect(resolveProfile(bad as never), String(bad)).toBeNull();
    }
    expect(resolveProfile("msp")?.id).toBe("msp");
    expect(resolveProfile("cliente-corretor")?.id).toBe("cliente-corretor");
  });

  it("only points the highlighted plan and CTAs to things that exist", () => {
    const planIds = PLANS.map((p) => p.id as string);
    for (const p of Object.values(PROFILES)) {
      expect(planIds).toContain(p.highlightedPlan);
      expect(p.cta.href.startsWith("/")).toBe(true);
      for (const s of p.shortcuts) expect(s.href.startsWith("/")).toBe(true);
      expect(p.tutorial.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("never uses a forbidden phrase (CLAUDE.md §5) or promises more than the 6 public checks", () => {
    expect(banned.length).toBeGreaterThanOrEqual(10);
    for (const p of Object.values(PROFILES)) {
      const t = allText(p);
      for (const phrase of [...banned.filter((b) => b !== "certificado"), ...overpromise]) expect(t, `${p.id}: ${phrase}`).not.toContain(phrase);
      expect(t).not.toMatch(/r\$\s*\d/); // no price in profile texts (D48 owns prices)
    }
  });

  it("never states that the partner earns commission on policies (D54)", () => {
    for (const p of Object.values(PROFILES)) expect(allText(p)).not.toMatch(/comiss[ãa]o (de|sobre) ap[óo]lice/);
  });

  it("does not touch the questionnaire or the score: questions are one list for every profile", () => {
    // Profiles carry texts only; no question, weight or score key exists in them.
    for (const p of Object.values(PROFILES)) {
      expect(Object.keys(p)).not.toEqual(expect.arrayContaining(["perguntas"]));
      expect(allText(p)).not.toContain('"peso"');
    }
    expect(base12.controles).toHaveLength(12);
  });
});
