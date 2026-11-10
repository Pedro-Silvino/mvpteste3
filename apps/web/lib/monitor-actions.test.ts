import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ result: { data: { extra: false } as unknown, error: null as null | { code?: string; message: string } }, rpc: vi.fn(), owner: "own-org" as string | null }));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/org", () => ({ ownOrgId: async () => state.owner }));
vi.mock("@/lib/partner-session", () => ({
  requirePartner: async () => ({
    user: { id: "u1" },
    supabase: {
      rpc: async (name: string, args: unknown) => {
        state.rpc(name, args);
        return state.result;
      },
    },
  }),
}));

import { enableMonitoringAction } from "../app/corretor/(painel)/cliente/[id]/monitor-actions";

const CLIENT = "11111111-2222-4333-8444-555555555555";
const form = (extra: Record<string, string> = {}) => {
  const f = new FormData();
  f.set("email", "cliente@exemplo.test");
  f.set("mode", "parceiro");
  f.set("authorized", "on");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};

beforeEach(() => {
  state.rpc.mockClear();
  state.owner = "own-org";
  state.result = { data: { extra: false }, error: null };
});

describe("enableMonitoringAction (E3)", () => {
  it("sends the declared authorization, the mode and the terms version to the database", async () => {
    const r = await enableMonitoringAction(CLIENT, {}, form({ mode: "direto" }));
    expect(r).toEqual({ ok: true, extra: false });
    expect(state.rpc).toHaveBeenCalledWith("enable_monitoring", {
      p_owner: "own-org",
      p_client: CLIENT,
      p_email: "cliente@exemplo.test",
      p_authorized: true,
      p_auth_version: "1.0",
      p_report_mode: "direto",
    });
  });

  it("refuses without the client's authorization, and never calls the database", async () => {
    const f = form();
    f.delete("authorized");
    expect((await enableMonitoringAction(CLIENT, {}, f)).error).toMatch(/autorizou/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("rejects an unknown mode and a malformed company id", async () => {
    expect((await enableMonitoringAction(CLIENT, {}, form({ mode: "todos" }))).error).toBeTruthy();
    expect((await enableMonitoringAction("x", {}, form())).error).toBeTruthy();
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("tells the broker when the client is above what the plan includes", async () => {
    state.result = { data: { extra: true }, error: null };
    expect(await enableMonitoringAction(CLIENT, {}, form())).toEqual({ ok: true, extra: true });
  });

  it("explains the database refusals: free trial, client who opted out, missing configuration", async () => {
    state.result = { data: null, error: { message: "trial_cannot_monitor" } };
    expect((await enableMonitoringAction(CLIENT, {}, form())).error).toMatch(/teste gratuito não inclui/);
    state.result = { data: null, error: { message: "client_opted_out" } };
    expect((await enableMonitoringAction(CLIENT, {}, form())).error).toMatch(/pediu para parar/);
    state.owner = null;
    expect((await enableMonitoringAction(CLIENT, {}, form())).error).toMatch(/configuração da sua empresa/);
  });
});
