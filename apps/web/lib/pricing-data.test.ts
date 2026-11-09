import { describe, expect, it } from "vitest";
import { loadPrices } from "./pricing-data";

function fakeClient(result: { data: unknown; error?: unknown } | (() => never)) {
  const calls: string[] = [];
  const chain = {
    from(t: string) {
      calls.push(`from:${t}`);
      return chain;
    },
    select(c: string) {
      calls.push(`select:${c}`);
      return chain;
    },
    eq(c: string, v: unknown) {
      calls.push(`eq:${c}=${String(v)}`);
      if (typeof result === "function") return result();
      return Promise.resolve(result);
    },
  };
  return { client: chain, calls };
}

describe("loadPrices", () => {
  it("reads only the active prices of plan_prices", async () => {
    const { client, calls } = fakeClient({ data: [{ plan: "core", tier: "simples", period: "mensal", price_cents: 14900 }] });
    const prices = await loadPrices(client);
    expect(prices).toEqual([{ plan: "core", tier: "simples", period: "mensal", price_cents: 14900 }]);
    expect(calls).toEqual(["from:plan_prices", "select:plan,tier,period,price_cents", "eq:active=true"]);
  });

  it("returns no prices when the table does not exist yet (migration not applied)", async () => {
    const { client } = fakeClient({ data: null, error: { message: 'relation "plan_prices" does not exist' } });
    expect(await loadPrices(client)).toEqual([]);
  });

  it("returns no prices if the query throws", async () => {
    const { client } = fakeClient(() => {
      throw new Error("rede");
    });
    expect(await loadPrices(client)).toEqual([]);
  });
});
