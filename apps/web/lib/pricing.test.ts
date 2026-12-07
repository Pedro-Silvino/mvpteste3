import { describe, expect, it } from "vitest";
import {
  annualSavings,
  formatBRL,
  MEDIO_TIERS,
  monthlyEquivalent,
  parsePrices,
  priceFor,
  subscribeErrorMessage,
  tierFor,
  type PriceRow,
} from "./pricing";

const norm = (s: string) => s.replace(/\u00a0/g, " ");

const PRICES: PriceRow[] = [
  { plan: "core", tier: "simples", period: "mensal", price_cents: 14900 },
  { plan: "core", tier: "simples", period: "anual", price_cents: 149000 },
  { plan: "pro", tier: "medio_p", period: "mensal", price_cents: 39000 },
  { plan: "pro", tier: "medio_p", period: "anual", price_cents: 390000 },
  { plan: "pro", tier: "medio_m", period: "mensal", price_cents: 79000 },
  { plan: "pro", tier: "medio_m", period: "anual", price_cents: 790000 },
];

describe("formatBRL", () => {
  it("shows whole reais without cents", () => {
    expect(norm(formatBRL(14900))).toBe("R$ 149");
    expect(norm(formatBRL(149000))).toBe("R$ 1.490");
  });
  it("keeps the cents when there are any", () => {
    expect(norm(formatBRL(14950))).toBe("R$ 149,50");
  });
});

describe("priceFor", () => {
  it("finds the price of a plan, tier and period", () => {
    expect(priceFor(PRICES, "core", "simples", "mensal")?.price_cents).toBe(14900);
    expect(priceFor(PRICES, "pro", "medio_m", "anual")?.price_cents).toBe(790000);
  });
  it("returns null for a combination that is not sold", () => {
    expect(priceFor(PRICES, "core", "medio_p", "mensal")).toBeNull();
    expect(priceFor([], "core", "simples", "mensal")).toBeNull();
  });
});

describe("annual plan", () => {
  it("is ten monthly payments: two months free", () => {
    expect(annualSavings(14900, 149000)).toBe(29800);
    expect(annualSavings(39000, 390000)).toBe(78000);
  });
  it("shows the monthly equivalent of the annual price", () => {
    expect(norm(formatBRL(monthlyEquivalent(149000)))).toBe("R$ 124");
  });
  it("never reports a negative saving", () => {
    expect(annualSavings(10000, 130000)).toBe(0);
  });
});

describe("tiers of the Médio plan", () => {
  it("maps the size choice to the database tier", () => {
    expect(tierFor("pro", "ate20")).toBe("medio_p");
    expect(tierFor("pro", "de21a100")).toBe("medio_m");
    expect(tierFor("core", "ate20")).toBe("simples");
  });
  it("sends companies above 100 people to a conversation, with no price", () => {
    expect(tierFor("pro", "acima100")).toBeNull();
  });
  it("describes each size in plain words", () => {
    expect(MEDIO_TIERS.map((t) => t.label)).toEqual(["Até 20 funcionários", "De 21 a 100 funcionários", "Mais de 100 funcionários"]);
  });
});

describe("parsePrices", () => {
  it("keeps valid rows and drops anything malformed", () => {
    const rows = parsePrices([...PRICES, { plan: "x", tier: "y", period: "z", price_cents: 1 }, { plan: "core" }, null, "lixo"]);
    expect(rows).toHaveLength(6);
  });
  it("returns an empty list for non-arrays (table missing, error)", () => {
    expect(parsePrices(null)).toEqual([]);
    expect(parsePrices({ message: "relation does not exist" })).toEqual([]);
  });
  it("ignores a price that is zero or negative", () => {
    expect(parsePrices([{ plan: "core", tier: "simples", period: "mensal", price_cents: 0 }])).toEqual([]);
  });
});

describe("subscribeErrorMessage", () => {
  it("asks anonymous visitors to save their account", () => {
    expect(subscribeErrorMessage("account_required")).toMatch(/conta/i);
  });
  it("says only the owner can subscribe", () => {
    expect(subscribeErrorMessage("forbidden")).toMatch(/dono/i);
  });
  it("explains a plan the company already has", () => {
    expect(subscribeErrorMessage("already_on_plan")).toMatch(/já/i);
  });
  it("never leaks database text", () => {
    const msg = subscribeErrorMessage('relation "plan_prices" does not exist');
    expect(msg).not.toMatch(/relation|plan_prices|does not exist/i);
  });
});

describe("launch prices (D48, hypothesis) shown before the database answers", () => {
  it("match the D48 table", async () => {
    const { LAUNCH_PRICES } = await import("./pricing");
    const get = (plan: "core" | "pro", tier: "simples" | "medio_p" | "medio_m", period: "mensal" | "anual") => priceFor(LAUNCH_PRICES, plan, tier, period)?.price_cents;
    expect([get("core", "simples", "mensal"), get("core", "simples", "anual")]).toEqual([14900, 149000]);
    expect([get("pro", "medio_p", "mensal"), get("pro", "medio_p", "anual")]).toEqual([39000, 390000]);
    expect([get("pro", "medio_m", "mensal"), get("pro", "medio_m", "anual")]).toEqual([79000, 790000]);
  });

  it("uses the database when it has prices and the launch table when it does not", async () => {
    const { effectivePrices, LAUNCH_PRICES } = await import("./pricing");
    expect(effectivePrices([])).toEqual(LAUNCH_PRICES);
    const db = [{ plan: "core" as const, tier: "simples" as const, period: "mensal" as const, price_cents: 9900 }];
    expect(effectivePrices(db)).toEqual(db);
  });
});

describe("starting price line", () => {
  it("shows the launch prices when the database has none", async () => {
    const { startingPriceLine } = await import("./pricing");
    expect(startingPriceLine([]).replaceAll(" ", " ")).toBe("Simples R$ 149/mês · Médio a partir de R$ 390/mês");
  });
});
