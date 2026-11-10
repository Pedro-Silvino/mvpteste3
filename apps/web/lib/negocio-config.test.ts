import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..", "..");
const config = JSON.parse(readFileSync(join(ROOT, "config", "negocio.json"), "utf8"));
const migration = readFileSync(join(ROOT, "supabase", "migrations", "20261110000100_limits_and_client_analysis.sql"), "utf8");

function block(name: string): string {
  const m = migration.match(new RegExp(`-- CONFIG-BEGIN ${name}\\r?\\n([\\s\\S]*?)-- CONFIG-END ${name}`));
  if (!m) throw new Error(`bloco ${name} não encontrado na migração`);
  return m[1];
}

describe("config/negocio.json is the single source of the hypothetical values (D59)", () => {
  it("the database seed for business_config equals the file", () => {
    const seeded = Object.fromEntries([...block("business_config").matchAll(/\('([a-z._]+)',\s*(\d+)\)/g)].map((m) => [m[1], Number(m[2])]));
    expect(seeded).toEqual({
      "trial.generations": config.teste_gratis.geracoes_vitalicias,
      "trial.redo_counts": config.teste_gratis.refazer_mesmo_cliente_conta ? 1 : 0,
      "trial.clients": config.teste_gratis.clientes_cadastrados,
      "price.single_analysis_cents": config.precos_centavos.analise_avulsa,
      "price.monitored_extra_cents": config.precos_centavos.monitorado_extra_por_mes,
      "commission.services_pct": config.comissao_servicos_percentual,
    });
  });

  it("the database seed for plan_limits equals the file", () => {
    const num = (v: string) => (v === "null" ? null : Number(v));
    const seeded = Object.fromEntries(
      [...block("plan_limits").matchAll(/\('(\w+)',\s*(null|\d+),\s*(null|\d+),\s*(null|\d+)\)/g)].map((m) => [
        m[1],
        { analises_por_mes: num(m[2]), clientes: num(m[3]), monitorados_incluidos: num(m[4]) },
      ]),
    );
    expect(seeded).toEqual(config.limites_por_plano);
  });

  it("states the agreed values", () => {
    expect(config.teste_gratis).toEqual({ geracoes_vitalicias: 3, refazer_mesmo_cliente_conta: true, clientes_cadastrados: 3 });
    expect(config.limites_por_plano.core).toEqual({ analises_por_mes: 10, clientes: 10, monitorados_incluidos: 5 });
    expect(config.limites_por_plano.pro).toEqual({ analises_por_mes: 50, clientes: 50, monitorados_incluidos: 25 });
    expect(config.precos_centavos).toEqual({ analise_avulsa: 5900, monitorado_extra_por_mes: 3900 });
  });

  it("no hypothetical value is hard-coded in the application source", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const f = join(dir, n);
        if (n === "node_modules" || n === ".next" || n === "__pycache__" || n === ".venv") return [];
        if (statSync(f).isDirectory()) return walk(f);
        return /\.(ts|tsx|py)$/.test(n) && !/\.test\.|test_|database\.types/.test(n) ? [f] : [];
      });
    const files = [...walk(join(ROOT, "apps", "web", "app")), ...walk(join(ROOT, "apps", "web", "lib")), ...walk(join(ROOT, "worker", "app"))];
    const offenders = files.filter((f) => /\b(5900|3900)\b|R\$\s?(59|39)\b/.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => f.replace(ROOT, ""))).toEqual([]);
  });
});
