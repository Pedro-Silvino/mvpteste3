import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { adminClient } from "@/lib/billing/admin";
import { asaasEnv } from "@/lib/billing/env";
import { mapAsaasEvent } from "@/lib/billing/events";
import { applyBillingAction } from "@/lib/billing/process";

export const runtime = "nodejs";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Webhook do Asaas. Quem protege a rota é o token que configuramos no painel do Asaas (cabeçalho asaas-access-token).
// Sem token configurado aqui, a rota recusa tudo. 200 para evento ignorado ou repetido; 500 só se o banco falhar.
export async function POST(request: Request) {
  const { webhookToken } = asaasEnv();
  const received = request.headers.get("asaas-access-token") ?? "";
  if (!webhookToken || !same(received, webhookToken)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const result = await applyBillingAction((name, args) => adminClient().rpc(name, args), mapAsaasEvent(body));
  return NextResponse.json({ received: true, result }, { status: result === "error" ? 500 : 200 });
}
