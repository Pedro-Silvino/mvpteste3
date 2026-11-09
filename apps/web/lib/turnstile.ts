// Cloudflare Turnstile on the entry points of Supabase Auth (anonymous sign-in, login, sign-up, password reset).
// Off until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set; Supabase Auth ("Captcha protection") is who verifies the token.
// The secret key lives only in the Supabase dashboard, never here.

// Name of the hidden field the widget adds to the <form> it sits in.
export const TURNSTILE_FIELD = "cf-turnstile-response";

export const CAPTCHA_REQUIRED_MESSAGE = "Confirme que você não é um robô e tente de novo.";

export function turnstileSiteKey(): string | null {
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  return key ? key : null;
}

// Shape of `options` in supabase.auth.signInAnonymously / signInWithPassword / signUp / resetPasswordForEmail.
export function captchaOptions(token: string | null | undefined): { captchaToken: string } | undefined {
  return token ? { captchaToken: token } : undefined;
}

// True when the captcha is on and the request came without a solved token.
export function missingCaptcha(token: string | null | undefined): boolean {
  return turnstileSiteKey() !== null && !token;
}
