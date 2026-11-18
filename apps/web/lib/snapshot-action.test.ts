import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLIPBOARD_PREFIX } from "./agent-info";

const state = vi.hoisted(() => ({ result: { data: null as unknown, error: null as null | { code?: string; message: string } }, rpc: vi.fn(), revalidated: [] as string[] }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => state.revalidated.push(p) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (name: string, args: unknown) => {
      state.rpc(name, args);
      return state.result;
    },
  }),
}));

import { submitManualSnapshotAction } from "../app/painel/agente/actions";

const ORG = "11111111-2222-4333-8444-555555555555";
const sample = () => ({
  module: "windows",
  collector_version: "1.0.0-clip",
  collected_at: new Date(Date.now() - 60_000).toISOString(),
  device_ref: "e07a8fabfcf3f1639864377557ed36209f6eb0a7b0db5f6721beca684ec43c26",
  summary: { machine: { os_supported: true, last_update_days: 3, av_active: true, av_age_days: 0, user_is_local_admin: false, is_laptop: true, bitlocker: null } },
});
const form = (payload: string) => {
  const f = new FormData();
  f.set("payload", payload);
  return f;
};
const paste = (o: unknown) => `${CLIPBOARD_PREFIX}${Buffer.from(JSON.stringify(o)).toString("base64")}`;

beforeEach(() => {
  state.rpc.mockClear();
  state.revalidated.length = 0;
  state.result = { data: null, error: null };
});

describe("submitManualSnapshotAction (zero-install collector)", () => {
  it("validates, sends the canonical summary to the database and refreshes the pages", async () => {
    const r = await submitManualSnapshotAction(ORG, {}, form(paste(sample())));
    expect(r).toEqual({ ok: true });
    const [name, args] = state.rpc.mock.calls[0];
    expect(name).toBe("submit_manual_snapshot");
    expect(args).toMatchObject({ p_org: ORG, p_collector_version: "1.0.0-clip", p_device_ref: sample().device_ref });
    expect(args.p_summary_text).toBe(
      '{"machine":{"av_active":true,"av_age_days":0,"bitlocker":null,"is_laptop":true,"last_update_days":3,"os_supported":true,"user_is_local_admin":false}}',
    );
    expect(state.revalidated).toEqual(expect.arrayContaining(["/painel", "/painel/agente"]));
  });

  it("never calls the database with something invalid, and does not echo the paste", async () => {
    const bad = paste({ ...sample(), hostname: "PC-DA-MARIA" });
    const r = await submitManualSnapshotAction(ORG, {}, form(bad));
    expect(r.ok).toBeUndefined();
    expect(r.error).toBeTruthy();
    expect(JSON.stringify(r)).not.toMatch(/MARIA/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("rejects a missing field, a malformed organization id and a script in the paste", async () => {
    expect((await submitManualSnapshotAction(ORG, {}, new FormData())).error).toBeTruthy();
    expect((await submitManualSnapshotAction("nao-e-uuid", {}, form(paste(sample())))).error).toBeTruthy();
    expect((await submitManualSnapshotAction(ORG, {}, form("<script>alert(1)</script>"))).error).toBeTruthy();
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("explains the database refusals in plain words, without leaking the database text", async () => {
    state.result = { data: null, error: { message: "plan_required" } };
    expect((await submitManualSnapshotAction(ORG, {}, form(paste(sample())))).error).toMatch(/planos/i);
    state.result = { data: null, error: { message: "rate_limited" } };
    expect((await submitManualSnapshotAction(ORG, {}, form(paste(sample())))).error).toMatch(/limite/i);
    state.result = { data: null, error: { code: "XX000", message: "boom internal detail" } };
    const r = await submitManualSnapshotAction(ORG, {}, form(paste(sample())));
    expect(JSON.stringify(r)).not.toMatch(/XX000|boom/);
  });
});
