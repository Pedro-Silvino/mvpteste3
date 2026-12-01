import { NextResponse } from "next/server";
import { billingStore } from "@/lib/billing/store";
import { applyBillingEvent, webhookAuthorized } from "@/lib/billing/webhook";

export async function POST(request: Request) {
  if (!webhookAuthorized(request.headers.get("asaas-access-token"), process.env.ASAAS_WEBHOOK_TOKEN)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  try {
    await applyBillingEvent(body, billingStore());
  } catch (error) {
    console.error("asaas webhook failed", { name: error instanceof Error ? error.name : "unknown" });
    return NextResponse.json({ error: "unavailable" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
