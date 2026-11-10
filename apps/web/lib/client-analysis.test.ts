import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  quota: { plan: "express", configured: true, kind: "trial", limit: 3, used: 0, remaining: 3, clients_limit: 3, clients_used: 0 } as Record<string, unknown> | null,
  failRegister: null as string | null,
  failGenerate: null as string | null,
  rpc: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
vi.mock("@/lib/org", () => ({ ORG_COOKIE: "snt_org", ownOrgId: async () => "own-org" }));
vi.mock("@/lib/partner-session", () => ({
  requirePartner: async () => ({ user: { id: "u1" }, overview: { partner: { code: "parceiro-x" } } }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (name: string, args?: Record<string, unknown>) => {
      state.rpc(name, args);
      if (name === "analysis_quota") return { data: state.quota, error: state.quota ? null : { message: "boom" } };
      if (name === "create_organization") return { data: "client-org", error: null };
      if (name === "register_client") return { data: null, error: state.failRegister ? { message: state.failRegister } : null };
      if (name === "generate_client_analysis") return { data: { id: "a1" }, error: state.failGenerate ? { message: state.failGenerate } : null };
      return { data: null, error: null };
    },
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
  }),
}));

import { startClientDiagnostic } from "../app/corretor/(painel)/cliente/novo/actions";
import { precheckClientAnalysis } from "./client-analysis";

const form = () => {
  const f = new FormData();
  f.set("domain", "cliente-teste.com.br");
  f.set("acceptTerms", "on");
  f.set("authorized", "on");
  return f;
};
const called = (name: string) => state.rpc.mock.calls.filter(([n]) => n === name).length;

beforeEach(() => {
  state.rpc.mockClear();
  state.failRegister = state.failGenerate = null;
  state.quota = { plan: "express", configured: true, kind: "trial", limit: 3, used: 0, remaining: 3, clients_limit: 3, clients_used: 0 };
});

describe("precheckClientAnalysis", () => {
  const rpc = async () => ({ data: state.quota, error: state.quota ? null : { message: "x" } });
  it("passes when configured and within limits", async () => expect(await precheckClientAnalysis(rpc, "o")).toEqual({}));
  it("blocks without the company configuration, explaining the diagnostic stays free", async () => {
    state.quota = { ...state.quota!, configured: false };
    expect((await precheckClientAnalysis(rpc, "o")).error).toMatch(/configuração da sua empresa/);
  });
  it("blocks at the client limit, with the trial exhausted and with the PRO plan", async () => {
    state.quota = { ...state.quota!, clients_used: 3 };
    expect((await precheckClientAnalysis(rpc, "o")).error).toMatch(/limite de clientes/);
    state.quota = { ...state.quota!, clients_used: 0, remaining: 0 };
    expect((await precheckClientAnalysis(rpc, "o")).error).toMatch(/teste gratuito acabaram/);
    state.quota = { ...state.quota!, kind: "consult", remaining: null, clients_limit: null };
    expect((await precheckClientAnalysis(rpc, "o")).error).toMatch(/sob consulta/);
  });
  it("a failed quota read blocks with a generic message", async () => {
    state.quota = null;
    expect((await precheckClientAnalysis(rpc, "o")).error).toBeTruthy();
  });
});

describe("startClientDiagnostic with limits (E2)", () => {
  it("does NOT create the client company (and so no scan) when the limit is already reached", async () => {
    state.quota = { ...state.quota!, clients_used: 3 };
    const r = await startClientDiagnostic({}, form());
    expect(r.error).toMatch(/limite de clientes/);
    expect(called("create_organization")).toBe(0);
  });

  it("registers the client and generates the analysis with the client's authorization, then goes on", async () => {
    await expect(startClientDiagnostic({}, form())).rejects.toThrow("REDIRECT:/diagnostico");
    expect(state.rpc).toHaveBeenCalledWith("register_client", { p_owner: "own-org", p_client: "client-org" });
    expect(state.rpc).toHaveBeenCalledWith("generate_client_analysis", {
      p_owner: "own-org",
      p_client: "client-org",
      p_mode: "parceiro",
      p_client_authorized: true,
      p_auth_version: "1.0",
    });
  });

  it("shows the database's refusal in plain words if the database says no after the pre-check (race)", async () => {
    state.failRegister = "client_limit";
    const r = await startClientDiagnostic({}, form());
    expect(r.error).toMatch(/limite de clientes/);
    expect(called("generate_client_analysis")).toBe(0);
    state.failRegister = null;
    state.failGenerate = "monthly_limit";
    expect((await startClientDiagnostic({}, form())).error).toMatch(/todas as análises deste mês/);
  });
});
