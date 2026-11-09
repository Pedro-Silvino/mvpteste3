import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spies = vi.hoisted(() => ({
  rpc: vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>>(async () => ({
    data: { plan: "pro", billing_status: "sem_cobranca", price_cents: 39000 },
    error: null,
  })),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: spies.revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: spies.rpc }) }));

import { subscribePlan } from "../app/painel/planos/actions";

const ORG = "6f1c1b2e-3c1d-4a6e-9d7a-1b2c3d4e5f60";
const valid = { orgId: ORG, plan: "pro", tier: "medio_p", period: "mensal", acceptTerms: true };

beforeEach(() => {
  spies.rpc.mockClear();
  spies.revalidatePath.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("subscribePlan", () => {
  it("calls the database function with the choice and the terms version, and never with a price", async () => {
    vi.stubEnv("TERMS_VERSION", "2.1");
    const r = await subscribePlan(valid);
    expect(r).toEqual({ ok: true, plan: "pro", billingStatus: "sem_cobranca" });
    expect(spies.rpc).toHaveBeenCalledWith("subscribe_plan", {
      p_org: ORG,
      p_plan: "pro",
      p_tier: "medio_p",
      p_period: "mensal",
      p_terms_version: "2.1",
    });
    const args = spies.rpc.mock.calls[0][1];
    expect(Object.keys(args).join()).not.toMatch(/price|valor|amount/i);
  });

  it("falls back to terms version 1.0", async () => {
    vi.stubEnv("TERMS_VERSION", "");
    await subscribePlan(valid);
    expect(spies.rpc.mock.calls[0][1].p_terms_version).toBe("1.0");
  });

  it("refreshes the dashboard so the new plan shows up everywhere", async () => {
    await subscribePlan(valid);
    expect(spies.revalidatePath).toHaveBeenCalledWith("/painel", "layout");
  });

  it("does not call the database without the terms accepted", async () => {
    const r = await subscribePlan({ ...valid, acceptTerms: false });
    expect(r.ok).toBe(false);
    expect(spies.rpc).not.toHaveBeenCalled();
  });

  it("rejects a plan and size that do not go together before asking the database", async () => {
    const r = await subscribePlan({ ...valid, plan: "core", tier: "medio_p" });
    expect(r.ok).toBe(false);
    expect(spies.rpc).not.toHaveBeenCalled();
  });

  it("rejects garbage input", async () => {
    expect((await subscribePlan(null)).ok).toBe(false);
    expect((await subscribePlan({ ...valid, orgId: "nao-e-uuid" })).ok).toBe(false);
    expect((await subscribePlan({ ...valid, plan: "scale" })).ok).toBe(false);
    expect(spies.rpc).not.toHaveBeenCalled();
  });

  it("tells an anonymous visitor to save the account", async () => {
    spies.rpc.mockResolvedValueOnce({ data: null, error: { message: "account_required" } });
    const r = await subscribePlan(valid);
    expect(r).toMatchObject({ ok: false, needsAccount: true });
  });

  it("hides database details on an unexpected error", async () => {
    spies.rpc.mockResolvedValueOnce({ data: null, error: { message: 'relation "plan_prices" does not exist' } });
    const r = await subscribePlan(valid);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/relation|plan_prices/i);
    expect(spies.revalidatePath).not.toHaveBeenCalled();
  });

  it("passes the billing status through, for when payment starts to be required", async () => {
    spies.rpc.mockResolvedValueOnce({ data: { plan: "express", billing_status: "aguardando_pagamento", price_cents: 39000 }, error: null });
    const r = await subscribePlan(valid);
    expect(r).toEqual({ ok: true, plan: "express", billingStatus: "aguardando_pagamento" });
  });
});
