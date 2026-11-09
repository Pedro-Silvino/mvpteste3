import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookieValue.current ? { value: cookieValue.current } : undefined) }),
}));

import { resolveOrg } from "./org";

// Minimal Supabase stand-in: every query takes 20 ms and is logged, so the test can tell parallel from serial.
function fakeSupabase(opts: { memberships: { org_id: string; organizations: { partner_id: string | null } }[]; partnerCount: number }) {
  const log: string[] = [];
  const client = {
    from(table: string) {
      const result = table === "memberships" ? { data: opts.memberships } : { count: opts.partnerCount };
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq", "order", "limit"]) chain[m] = () => chain;
      chain.then = (resolve: (v: unknown) => void) => {
        log.push(`start:${table}`);
        setTimeout(() => {
          log.push(`end:${table}`);
          resolve(result);
        }, 20);
      };
      return chain;
    },
  };
  return { client: client as unknown as SupabaseClient, log };
}

describe("resolveOrg", () => {
  it("asks for memberships and partner status at the same time", async () => {
    cookieValue.current = undefined;
    const { client, log } = fakeSupabase({ memberships: [{ org_id: "o1", organizations: { partner_id: null } }], partnerCount: 0 });
    await resolveOrg(client, "u1");
    expect(log.slice(0, 2).sort()).toEqual(["start:memberships", "start:partner_members"]);
  });

  it("returns the company and whether the user is a broker, in one call", async () => {
    cookieValue.current = undefined;
    const { client } = fakeSupabase({
      memberships: [
        { org_id: "client", organizations: { partner_id: "p1" } },
        { org_id: "own", organizations: { partner_id: null } },
      ],
      partnerCount: 1,
    });
    expect(await resolveOrg(client, "u1")).toEqual({ orgId: "own", isPartner: true });
  });

  it("honours the chosen company cookie only when the user belongs to it", async () => {
    const { client } = fakeSupabase({ memberships: [{ org_id: "o1", organizations: { partner_id: null } }], partnerCount: 0 });
    cookieValue.current = "foreign";
    expect((await resolveOrg(client, "u1")).orgId).toBe("o1");
  });
});
