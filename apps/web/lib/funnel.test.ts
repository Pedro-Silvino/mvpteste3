import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseFunnel, parseRange, share, STEPS, totals } from "./funnel";

const rows = [
  { origem: "direto", perfil: "sem-perfil", iniciou: 10, terminou: 6, configurou: 2, gerou_analise: 1, pediu_plano: 1 },
  { origem: "corretora-x", perfil: "cliente-corretor", iniciou: 5, terminou: 4, configurou: 3, gerou_analise: 2, pediu_plano: 0 },
];

describe("funnel (E5)", () => {
  it("lists the five steps in order", () => {
    expect(STEPS.map((s) => s.key)).toEqual(["iniciou", "terminou", "configurou", "gerou_analise", "pediu_plano"]);
  });
  it("parses the database rows and ignores a malformed payload", () => {
    expect(parseFunnel(rows)).toHaveLength(2);
    expect(parseFunnel([{ origem: "x" }])).toEqual([]);
    expect(parseFunnel(null)).toEqual([]);
  });
  it("totals every step", () => {
    expect(totals(parseFunnel(rows))).toEqual({ iniciou: 15, terminou: 10, configurou: 5, gerou_analise: 3, pediu_plano: 1 });
  });
  it("shows the share of those who started, and a dash (never NaN) when nobody started", () => {
    expect(share(6, 10)).toBe("60%");
    expect(share(1, 3)).toBe("33%");
    expect(share(0, 0)).toBe("—");
  });
  it("defaults to the last 30 days and repairs an invalid or inverted range", () => {
    const today = new Date("2026-11-10T12:00:00Z");
    expect(parseRange(null, null, today)).toEqual({ from: "2026-10-12", to: "2026-11-10" });
    expect(parseRange("lixo", "2026-11-05", today).to).toBe("2026-11-05");
    expect(parseRange("2026-11-09", "2026-11-01", today)).toEqual({ from: "2026-11-01", to: "2026-11-09" });
  });
});

describe("measurement stays free of personal data and third-party tracking", () => {
  const ROOT = join(__dirname, "..");
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const f = join(dir, n);
      if (n === "node_modules" || n === ".next") return [];
      return statSync(f).isDirectory() ? walk(f) : /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [f] : [];
    });
  const src = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "lib"))].map((f) => readFileSync(f, "utf8")).join("\n");

  it("loads no analytics, pixel or tag-manager script", () => {
    expect(src).not.toMatch(/googletagmanager|google-analytics|gtag\(|fbq\(|connect\.facebook|hotjar|clarity\.ms|segment\.com|mixpanel|amplitude/i);
  });
  it("the cookies the app sets are only the essential ones (session, partner, org)", () => {
    const names = [...src.matchAll(/cookies\.set\(\s*([A-Za-z_]+)/g)].map((m) => m[1]);
    for (const n of names) expect(["PARTNER_COOKIE", "ORG_COOKIE", "name"]).toContain(n);
  });
});
