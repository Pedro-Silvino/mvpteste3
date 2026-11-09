import { type PriceRow, parsePrices } from "./pricing";

type PriceQuery = { from: (t: string) => { select: (c: string) => { eq: (c: string, v: boolean) => PromiseLike<{ data: unknown }> } } };

// Active prices from public.plan_prices. The table is new and not in the generated types yet, so the client is used
// untyped. Any failure (table missing, network) means "no prices": the plans screen then falls back to the proposal flow.
export async function loadPrices(supabase: unknown): Promise<PriceRow[]> {
  try {
    const { data } = await (supabase as PriceQuery).from("plan_prices").select("plan,tier,period,price_cents").eq("active", true);
    return parsePrices(data);
  } catch {
    return [];
  }
}
