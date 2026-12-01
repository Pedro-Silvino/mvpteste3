import { z } from "zod";
import base12 from "./base12.json";
import { isValidCnpj, onlyDigits } from "./cnpj";
import { PRO_OFFERED } from "./plans";

export const VENDOR_TOKEN_RE = /^vnd_[a-f0-9]{64}$/;
export const isVendorToken = (t: string) => VENDOR_TOKEN_RE.test(t);

export const VENDOR_OPTIONS = [
  { value: "sim", label: "Sim" },
  { value: "parcial", label: "Em parte" },
  { value: "nao", label: "Não" },
  { value: "nao_sei", label: "Não sei" },
] as const;

export const VENDOR_CONTROLS = base12.controles.map((c) => ({ id: c.id, name: c.nome, question: c.pergunta, help: c.ajuda }));
const IDS = VENDOR_CONTROLS.map((c) => c.id);

// Keys limited to the 12 controls, values to the four answers the database function accepts.
export const vendorAnswersSchema = z.strictObject(
  Object.fromEntries(IDS.map((id) => [id, z.enum(["sim", "parcial", "nao", "nao_sei"]).optional()])) as Record<string, z.ZodOptional<z.ZodEnum<{ sim: "sim"; parcial: "parcial"; nao: "nao"; nao_sei: "nao_sei" }>>>,
);
export type VendorAnswers = z.infer<typeof vendorAnswersSchema>;

export const isComplete = (a: Record<string, string | undefined>) => IDS.every((id) => !!a[id]);

// Upload goes straight from the vendor's browser to the worker (no 4.5 MB Vercel limit); only https is allowed
// outside localhost, and the token and control are checked here so nothing odd is ever put into the URL.
export function workerEvidenceUrl(base: string | undefined, token: string, control: string): string | null {
  if (!base || !isVendorToken(token) || !/^C[0-9]{2}$/.test(control)) return null;
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
  return `${url.origin}/tprm/vendor/${token}/evidence?control=${control}`;
}

// Mirrors public.org_can_use_tprm (the database is the real gate).
export const canUseTprm = (plan: string | null | undefined) => PRO_OFFERED && plan === "scale";

export const CRITICALITY = ["baixa", "media", "alta"] as const;
export const CRITICALITY_LABEL = { baixa: "Baixa", media: "Média", alta: "Alta" } as const;

const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

// Form of the company that registers a vendor. Normalised here; the database function validates again.
export const vendorFormSchema = z.object({
  name: z.string().trim().min(2).max(160),
  cnpj: z
    .string()
    .refine(isValidCnpj, "CNPJ inválido")
    .transform(onlyDigits),
  email: z.string().trim().toLowerCase().max(254).regex(/^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/),
  domain: z.string().trim().toLowerCase().regex(DOMAIN_RE),
  criticality: z.enum(CRITICALITY),
});
export type VendorForm = z.infer<typeof vendorFormSchema>;

// Chain score: average of the vendors' TPRM scores weighted by criticality (same rule as worker/app/tprm/scoring.py).
const WEIGHT = { baixa: 1, media: 2, alta: 3 } as const;
export function chainScore(vendors: { tprm_score: number | null; criticality: string }[]): number | null {
  let total = 0;
  let got = 0;
  for (const v of vendors) {
    if (v.tprm_score === null) continue;
    const w = WEIGHT[v.criticality as keyof typeof WEIGHT] ?? 2;
    total += w;
    got += w * v.tprm_score;
  }
  return total ? Math.round(got / total) : null;
}

export function inviteLink(appUrl: string, token: string): string {
  if (!isVendorToken(token)) throw new Error("invalid_vendor_token");
  return `${appUrl.replace(/\/+$/, "")}/fornecedor/${token}`;
}
