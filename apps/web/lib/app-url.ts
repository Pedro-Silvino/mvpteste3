// Public base URL used in links we hand out (partner referral link, vendor invite). In production the configured
// NEXT_PUBLIC_APP_URL wins (a Host header is never trusted there); in development the link follows the address
// the person is actually using, so a different port never produces a broken link.
const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i;

export function baseUrl(h: { get(name: string): string | null }, envUrl: string | undefined, production: boolean): string {
  const configured = envUrl?.trim().replace(/\/+$/, "");
  if (production && configured) return configured;

  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (HOST.test(host)) {
    const local = /^(localhost|127\.0\.0\.1)(:|$)/i.test(host);
    const proto = (h.get("x-forwarded-proto") ?? (local ? "http" : "https")).split(",")[0].trim() === "http" ? "http" : "https";
    return `${proto}://${host}`;
  }
  return configured || "http://localhost:3000";
}
