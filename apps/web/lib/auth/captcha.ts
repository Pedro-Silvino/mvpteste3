// Cloudflare Turnstile. The site key is public. Supabase verifies the token with the secret
// configured in the Auth dashboard (Authentication → Bot and Abuse Protection). Empty key = captcha off,
// so local tests and a machine without the key still run.

export function turnstileSiteKey(): string | null {
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  return key ? key : null;
}

export function captchaConfigured(): boolean {
  return turnstileSiteKey() !== null;
}

// Send the token only when the visitor completed the widget. Supabase ignores it when captcha is off.
export function captchaOptions(token: string | null | undefined): { captchaToken: string } | undefined {
  const value = token?.trim();
  return value ? { captchaToken: value } : undefined;
}

export function captchaMissing(token: string | null | undefined): boolean {
  return captchaConfigured() && !token?.trim();
}
