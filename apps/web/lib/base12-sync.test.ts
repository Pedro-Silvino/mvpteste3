import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf-8");

describe("base12.json", () => {
  it("as 3 cópias são idênticas", () => {
    const docs = read("docs/BASE12.json");
    expect(read("apps/web/lib/base12.json")).toBe(docs);
    expect(read("worker/app/engine/base12.json")).toBe(docs);
  });

  it("traz as declarações sem peso da Prova Cyber (VPN e incidente)", () => {
    const base = JSON.parse(read("docs/BASE12.json"));
    const ids = base.cadastro_extra.map((q: { id: string }) => q.id);
    expect(ids).toContain("Q_VPN");
    expect(ids).toContain("Q_INCIDENTE");
    const vpn = base.cadastro_extra.find((q: { id: string }) => q.id === "Q_VPN");
    expect(vpn.opcoes).toEqual(["sim_com_mfa", "sim_sem_mfa", "nao_usa", "nao_sei"]);
  });
});
