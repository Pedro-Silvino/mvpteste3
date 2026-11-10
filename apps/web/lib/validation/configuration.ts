import { z } from "zod";
import { isValidCnpj, onlyDigits } from "../cnpj";
import { EMPLOYEE_RANGES, SECTORS } from "./organization";

// Quick setup after the account exists. CNPJ is checked digit by digit here AND in the database (is_valid_cnpj).
export const configurationSchema = z.object({
  cnpj: z
    .string()
    .trim()
    .refine((v) => isValidCnpj(v), "CNPJ inválido. Confira os números.")
    .transform(onlyDigits),
  legalName: z.string().trim().max(160, "Razão social muito longa.").optional().default(""),
  employeesRange: z.enum(EMPLOYEE_RANGES, { message: "Escolha a faixa de funcionários." }),
  sector: z.enum(SECTORS.map((s) => s.value) as [string, ...string[]], { message: "Escolha o setor." }),
});
export type ConfigurationInput = z.infer<typeof configurationSchema>;
