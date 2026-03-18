import { z } from "zod";

const urlOrEmpty = z
  .string()
  .trim()
  .refine((v) => !v || /^https?:\/\/.+/.test(v), { message: "URL inválida (deve começar com https://)" });

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, "Nome deve ter pelo menos 3 caracteres")
    .max(100, "Nome deve ter no máximo 100 caracteres"),
  phone: z
    .string()
    .trim()
    .refine((v) => !v || /^[\d\s()+-]{8,20}$/.test(v), { message: "Telefone inválido" })
    .optional()
    .or(z.literal("")),
  city: z
    .string()
    .trim()
    .min(2, "Cidade deve ter pelo menos 2 caracteres")
    .max(100, "Cidade deve ter no máximo 100 caracteres"),
  linkedinUrl: urlOrEmpty.optional().or(z.literal("")),
  portfolioUrl: urlOrEmpty.optional().or(z.literal("")),
  whatsapp: z
    .string()
    .trim()
    .min(8, "WhatsApp deve ter pelo menos 8 dígitos")
    .max(20, "WhatsApp deve ter no máximo 20 caracteres")
    .refine((v) => /^[\d\s()+-]{8,20}$/.test(v), { message: "WhatsApp inválido" }),
  instagram: z
    .string()
    .trim()
    .min(2, "Instagram deve ter pelo menos 2 caracteres")
    .max(50, "Instagram deve ter no máximo 50 caracteres"),
  bio: z
    .string()
    .trim()
    .min(10, "O resumo profissional deve ter pelo menos 10 caracteres")
    .max(2000, "O resumo profissional deve ter no máximo 2000 caracteres"),
});

export type ProfileFormErrors = Partial<Record<keyof z.infer<typeof profileSchema>, string>>;

export function validateProfile(data: z.infer<typeof profileSchema>): {
  success: boolean;
  errors: ProfileFormErrors;
} {
  const result = profileSchema.safeParse(data);
  if (result.success) return { success: true, errors: {} };

  const errors: ProfileFormErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof ProfileFormErrors;
    if (!errors[key]) errors[key] = issue.message;
  }
  return { success: false, errors };
}
