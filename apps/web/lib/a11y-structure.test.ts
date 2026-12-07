import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const APP = join(__dirname, "..", "app");

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

describe("page structure for keyboard and screen-reader users", () => {
  it("has a skip link in the root layout that points at the main content", () => {
    const layout = readFileSync(join(APP, "layout.tsx"), "utf8");
    expect(layout).toContain('href="#conteudo"');
    expect(layout).toContain("Pular para o conteúdo");
  });

  it("gives every <main> the id the skip link points at", () => {
    const missing = tsxFiles(APP).filter((f) => {
      const src = readFileSync(f, "utf8");
      return /<main\b/.test(src) && !/<main\b[^>]*\bid="conteudo"/.test(src);
    });
    expect(missing.map((f) => f.replace(APP, ""))).toEqual([]);
  });
});

const read = (rel: string) => readFileSync(join(APP, rel), "utf8");

describe("motion and touch targets", () => {
  it("turns animations and transitions off when the user asks for reduced motion", () => {
    const css = read("globals.css");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation-duration:\s*0\.01ms/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition-duration:\s*0\.01ms/);
  });

  it("defines a .tap target of at least 44 px for stand-alone links", () => {
    expect(read("globals.css")).toMatch(/\.tap\s*\{[^}]*min-h-11/);
  });

  it.each([
    ["page.tsx", ["Já tenho conta", "Saiba mais", "Já tenho acesso"]],
    ["_components/marketing.tsx", ["Entrar", "Termos", "Privacidade"]],
    ["corretores/page.tsx", ["Já tenho acesso"]],
    ["entrar/login-form.tsx", ["Esqueci minha senha", "Fazer o diagnóstico"]],
    ["esqueci-senha/page.tsx", ["Voltar para entrar"]],
    ["corretor/cadastro/page.tsx", ["Entrar"]],
  ])("%s: stand-alone links use .tap", (file, labels) => {
    const src = read(file);
    for (const label of labels) {
      const link = new RegExp(`<Link[^>]*className="[^"]*"[^>]*>\\s*${label}\\s*</Link>`).exec(src);
      expect(link, `${file}: link "${label}"`).not.toBeNull();
      expect(link![0], `${file}: link "${label}"`).toMatch(/className="[^"]*\btap\b/);
    }
  });

  it("makes the terms checkbox bigger than 16 px", () => {
    expect(read("comecar/org-form.tsx")).toMatch(/name="acceptTerms"[\s\S]{0,80}h-5 w-5 shrink-0/);
  });

  it("announces the SOS read-time as a status, not as an aria-label on a plain div", () => {
    const flow = read("painel/sos/sos-flow.tsx");
    expect(flow).not.toMatch(/<div[^>]*aria-label=\{ready/);
    expect(flow).toContain('role="status"');
  });
});
