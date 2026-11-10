import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ result: { data: null as unknown, error: null as null | { code: string } }, rpc: vi.fn() }));
const supabase = {
  rpc: async (name: string, args: unknown) => {
    state.rpc(name, args);
    return state.result;
  },
};
vi.mock("@/lib/partner-session", () => ({ requirePartner: async () => ({ supabase }) }));
vi.mock("@/lib/staff", () => ({ requireStaff: async () => ({ supabase }) }));

import { GET as partnerGet } from "../app/corretor/extrato/route";
import { GET as staffGet } from "../app/staff/extrato/route";

const STATEMENT = {
  pct: 20,
  month: "2026-11",
  referred: [],
  services: [{ domain: "a.com.br", service: "Auditoria", on: "2026-11-07", amount_cents: 19990, commission_cents: 3998 }],
  total_cents: 19990,
  commission_cents: 3998,
};
const req = (url: string) => ({ nextUrl: new URL(url) }) as never;
const PARTNER = "11111111-2222-4333-8444-555555555555";

beforeEach(() => {
  state.rpc.mockClear();
  state.result = { data: STATEMENT, error: null };
});

describe("referral statement downloads (E4)", () => {
  it("the partner downloads a CSV for the chosen month, uncached", async () => {
    const res = await partnerGet(req("https://app.test/corretor/extrato?mes=2026-11"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain("extrato-2026-11.csv");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(state.rpc).toHaveBeenCalledWith("partner_referral_statement", { p_month: "2026-11-01" });
    expect(await res.text()).toContain("199,90;39,98");
  });

  it("a bad month never reaches the database", async () => {
    expect((await partnerGet(req("https://app.test/corretor/extrato?mes=2026-13"))).status).toBe(400);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("a database refusal is a neutral 404 (no detail leaks)", async () => {
    state.result = { data: null, error: { code: "P0001" } };
    const res = await partnerGet(req("https://app.test/corretor/extrato?mes=2026-11"));
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain("P0001");
  });

  it("staff needs a valid partner id and month", async () => {
    expect((await staffGet(req(`https://app.test/staff/extrato?parceiro=nao-e-uuid&mes=2026-11`))).status).toBe(400);
    expect(state.rpc).not.toHaveBeenCalled();
    const ok = await staffGet(req(`https://app.test/staff/extrato?parceiro=${PARTNER}&mes=2026-11`));
    expect(ok.status).toBe(200);
    expect(state.rpc).toHaveBeenCalledWith("staff_referral_statement", { p_partner: PARTNER, p_month: "2026-11-01" });
  });
});
