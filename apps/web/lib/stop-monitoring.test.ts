import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ result: { data: "stopped" as string | null, error: null as null | { code: string } }, rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (name: string, args: unknown) => {
      state.rpc(name, args);
      return state.result;
    },
  }),
}));

import { stopMonitoring } from "../app/parar/[client]/[sig]/actions";

const CLIENT = "11111111-2222-4333-8444-555555555555";
const SIG = "a".repeat(64);

beforeEach(() => {
  state.rpc.mockClear();
  state.result = { data: "stopped", error: null };
});

describe("/parar/[client]/[sig] (E3): the client stops the e-mails", () => {
  it("asks the database to stop, with the signature the database will verify", async () => {
    expect(await stopMonitoring(CLIENT, SIG)).toEqual({ done: true });
    expect(state.rpc).toHaveBeenCalledWith("stop_monitoring_by_link", { p_client: CLIENT, p_sig: SIG });
  });

  it("pressing it twice is fine (the database answers 'stopped' again)", async () => {
    expect(await stopMonitoring(CLIENT, SIG)).toEqual({ done: true });
    expect(await stopMonitoring(CLIENT, SIG)).toEqual({ done: true });
  });

  it("a malformed link never reaches the database", async () => {
    for (const [c, s] of [["not-a-uuid", SIG], [CLIENT, "xyz"], [CLIENT, "A".repeat(64)], [CLIENT, ""]]) {
      expect((await stopMonitoring(c, s)).error).toMatch(/não é válido/);
    }
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("a wrong signature is answered with the same neutral message", async () => {
    state.result = { data: "invalid", error: null };
    expect((await stopMonitoring(CLIENT, SIG)).error).toMatch(/não é válido/);
  });

  it("a database failure shows a generic message", async () => {
    state.result = { data: null, error: { code: "XX000" } };
    const r = await stopMonitoring(CLIENT, SIG);
    expect(r.error).toMatch(/Tente de novo/);
    expect(JSON.stringify(r)).not.toContain("XX000");
  });
});
