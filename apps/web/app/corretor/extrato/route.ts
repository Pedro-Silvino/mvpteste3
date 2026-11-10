import { NextResponse, type NextRequest } from "next/server";
import { monthStart, statementToCsv, type Statement } from "@/lib/referral-csv";
import { requirePartner } from "@/lib/partner-session";

// CSV of the partner's own referral statement (commission on SERVICES, paid by hand). RLS in the function: only the own partner.
export async function GET(request: NextRequest) {
  const { supabase } = await requirePartner();
  const month = request.nextUrl.searchParams.get("mes") ?? new Date().toISOString().slice(0, 7);
  const start = monthStart(month);
  if (!start) return new NextResponse("Mês inválido. Use AAAA-MM.", { status: 400 });
  const { data, error } = await supabase.rpc("partner_referral_statement", { p_month: start });
  if (error || !data) {
    console.error("partner_referral_statement failed", { code: error?.code });
    return new NextResponse("Não conseguimos gerar o extrato.", { status: 404 });
  }
  return new NextResponse(statementToCsv(data as unknown as Statement), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="extrato-${month}.csv"`, "Cache-Control": "no-store" },
  });
}
