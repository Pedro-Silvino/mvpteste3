"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, fieldClass, PasswordField } from "@/app/_components/password-field";
import { TurnstileField } from "@/app/_components/turnstile-field";
import { checkPasswordLeak } from "@/app/auth/leak-action";
import { captchaMissing } from "@/lib/auth/captcha";
import { emailConfirmationPending } from "@/lib/auth/confirmation";
import { LEAK_CHECK_UNAVAILABLE, LEAKED_PASSWORD_MESSAGE } from "@/lib/auth/leaked-password";
import { createClient } from "@/lib/supabase/client";
import { authErrorMessage, signupSchema } from "@/lib/validation/auth";

export function AccountForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = signupSchema.safeParse({ email, password });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (captchaMissing(captcha)) return setError("Confirme que você não é um robô.");
    setLoading(true);
    const leak = await checkPasswordLeak(parsed.data.password);
    if (leak !== "clean") {
      setLoading(false);
      return setError(leak === "leaked" ? LEAKED_PASSWORD_MESSAGE : LEAK_CHECK_UNAVAILABLE);
    }
    const supabase = createClient();

    // Same user id, so the company and the answers stay attached. With "Confirm email" on,
    // Supabase keeps the address in new_email until the person clicks the link.
    const passwordStep = await supabase.auth.updateUser({ password: parsed.data.password });
    if (passwordStep.error) {
      setLoading(false);
      return setError(authErrorMessage(passwordStep.error.code, passwordStep.error.status, passwordStep.error.message));
    }
    const emailStep = await supabase.auth.updateUser(
      { email: parsed.data.email },
      { emailRedirectTo: `${window.location.origin}/auth/callback?next=/painel` },
    );
    setLoading(false);
    if (emailStep.error) {
      return setError(authErrorMessage(emailStep.error.code, emailStep.error.status, emailStep.error.message));
    }
    if (emailConfirmationPending(emailStep.data.user, parsed.data.email)) {
      return setSentTo(parsed.data.email);
    }
    router.replace("/painel");
    router.refresh();
  }

  if (sentTo) {
    return (
      <p role="status" className="mt-6 rounded-lg bg-ice px-4 py-3 text-sm text-n1">
        Enviamos um link de confirmação para <b>{sentTo}</b>. Clique nele para concluir a conta. O diagnóstico já está salvo neste acesso.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
      <div>
        <label className="block text-sm font-medium text-n1" htmlFor="email">
          E-mail
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={fieldClass}
          placeholder="voce@suaempresa.com.br"
        />
      </div>
      <PasswordField
        id="password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        hint="Mínimo de 8 caracteres."
      />
      <TurnstileField onToken={setCaptcha} />
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button type="submit" disabled={loading} className={buttonClass}>
        {loading ? "Salvando..." : "Salvar e continuar"}
      </button>
    </form>
  );
}
