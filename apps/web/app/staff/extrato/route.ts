import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { monthStart, statementToCsv, type Statement } from "@/lib/referral-csv";
import { requireStaff } from "@/lib/staff";

// Staff: CSV of any partner's statement, for the manual commission payment. ?parceiro=<uuid>&mes=AAAA-MM
export async function GET(request: NextRequest) {
  const { supabase } = await requireStaff();
  const partner = z.uuid().safeParse(request.nextUrl.searchParams.get("parceiro"));
  const month = request.nextUrl.searchParams.get("mes") ?? new Date().toISOString().slice(0, 7);
  const start = monthStart(month);
  if (!partner.success || !start) return new NextResponse("Parâmetros inválidos.", { status: 400 });
  const { data, error } = await supabase.rpc("staff_referral_statement", { p_partner: partner.data, p_month: start });
  if (error || !data) {
    console.error("staff_referral_statement failed", { code: error?.code });
    return new NextResponse("Não conseguimos gerar o extrato.", { status: 404 });
  }
  return new NextResponse(statementToCsv(data as unknown as Statement), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="extrato-${month}.csv"`, "Cache-Control": "no-store" },
  });
}
