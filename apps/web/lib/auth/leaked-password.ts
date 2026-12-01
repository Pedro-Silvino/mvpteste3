// Have I Been Pwned k-anonymity: only the first 5 hex chars of the SHA-1 leave the server.
// https://haveibeenpwned.com/API/v3#PwnedPasswords
export const LEAKED_PASSWORD_MESSAGE = "Esta senha já apareceu em um vazamento de dados. Escolha outra.";
export const LEAK_CHECK_UNAVAILABLE = "Não conseguimos verificar se esta senha já vazou. Tente de novo em alguns minutos.";

export type LeakStatus = "clean" | "leaked" | "unavailable";

export async function passwordLeakStatus(password: string, fetchImpl: typeof fetch = fetch): Promise<LeakStatus> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0").toUpperCase()).join("");
  const prefix = hex.slice(0, 5);
  const suffix = hex.slice(5);
  let body: string;
  try {
    const res = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
    });
    if (!res.ok) return "unavailable";
    body = await res.text();
  } catch {
    return "unavailable";
  }
  const hit = body.split("\n").some((line) => line.split(":")[0]?.trim().toUpperCase() === suffix);
  return hit ? "leaked" : "clean";
}
