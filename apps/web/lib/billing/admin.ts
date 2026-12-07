import { createClient } from "@supabase/supabase-js";

// Cliente com a chave service role: SÓ no servidor (webhooks e ações de cobrança). Nunca no navegador, nunca com
// prefixo NEXT_PUBLIC_. Ignora o RLS, por isso toda ação que o usa confere antes, com a sessão do usuário, quem está pedindo.
export function adminClient() {
  if (typeof window !== "undefined") throw new Error("admin client is server-only");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (see .env.example)");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
