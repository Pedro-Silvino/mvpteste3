"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/staff";

const planSchema = z.object({ orgId: z.uuid(), plan: z.enum(["express", "core", "pro", "scale"]) });
const alertSchema = z.object({ alertId: z.uuid() });
const partnerSchema = z.object({ partnerId: z.uuid(), active: z.enum(["true", "false"]) });
const reviewSchema = z.object({
  assessmentId: z.uuid(),
  orgId: z.uuid(),
  controlId: z.string().regex(/^C[0-9]{2}$/),
  status: z.enum(["atende", "parcial", "nao_atende", "sem_dado"]),
  note: z.string().trim().max(500),
});

export async function setPlan(formData: FormData) {
  const { supabase } = await requireStaff();
  const parsed = planSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { error } = await supabase.rpc("staff_set_plan", { p_org: parsed.data.orgId, p_plan: parsed.data.plan });
  if (error) console.error("staff_set_plan failed", { code: error.code, message: error.message });
  revalidatePath("/staff", "layout");
}

export async function setPartnerActive(formData: FormData) {
  const { supabase } = await requireStaff();
  const parsed = partnerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { error } = await supabase.rpc("staff_set_partner_active", { p_partner: parsed.data.partnerId, p_active: parsed.data.active === "true" });
  if (error) console.error("staff_set_partner_active failed", { code: error.code, message: error.message });
  revalidatePath("/staff", "layout");
}

export async function resolveAlert(formData: FormData) {
  const { supabase } = await requireStaff();
  const parsed = alertSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { error } = await supabase.rpc("staff_resolve_alert", { p_alert: parsed.data.alertId });
  if (error) console.error("staff_resolve_alert failed", { code: error.code, message: error.message });
  revalidatePath("/staff", "layout");
}

export async function reviewControl(formData: FormData) {
  const { supabase } = await requireStaff();
  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { error } = await supabase.rpc("staff_review_control", {
    p_assessment: parsed.data.assessmentId,
    p_control: parsed.data.controlId,
    p_status: parsed.data.status,
    p_note: parsed.data.note,
  });
  if (error) console.error("staff_review_control failed", { code: error.code, message: error.message });
  revalidatePath(`/staff/org/${parsed.data.orgId}`);
}

const serviceSchema = z.object({
  orgId: z.uuid(),
  service: z.string().trim().min(2).max(80),
  amountReais: z.string().regex(/^\d{1,7}(,\d{1,2})?$/, "valor em reais, ex.: 1500 ou 1500,50"),
  note: z.string().trim().max(300).optional(),
});

// Only a record of a service sold to a referred company (D54): no charge is made. The commission shows up in the partner statement.
export async function registerServiceOrder(formData: FormData) {
  const { supabase } = await requireStaff();
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const [reais, cents = "0"] = parsed.data.amountReais.split(",");
  const amountCents = Number(reais) * 100 + Number(cents.padEnd(2, "0"));
  const { error } = await supabase.rpc("staff_register_service_order", {
    p_org: parsed.data.orgId,
    p_service: parsed.data.service,
    p_amount_cents: amountCents,
    p_note: parsed.data.note ?? undefined,
  });
  if (error) console.error("staff_register_service_order failed", { code: error.code, message: error.message });
  revalidatePath(`/staff/org/${parsed.data.orgId}`);
}
