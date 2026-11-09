import { NextResponse, type NextRequest } from "next/server";
import { normalizePartnerCode, PARTNER_COOKIE, PARTNER_COOKIE_MAX_AGE } from "@/lib/partner";

// Short referral link /p/CODIGO: same 30-day attribution as ?p= (last click wins), then the client entry page.
export async function GET(request: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  const code = normalizePartnerCode((await params).codigo);
  const response = NextResponse.redirect(new URL(code ? "/para/cliente-corretor" : "/", request.url));
  if (code) {
    response.cookies.set(PARTNER_COOKIE, code, {
      maxAge: PARTNER_COOKIE_MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }
  return response;
}
