import { supabase } from "@/integrations/supabase/client";

export interface ProfileCheckResult {
  isComplete: boolean;
  percentage: number;
  missingFields: string[];
}

const REQUIRED_FIELDS: { key: string; label: string }[] = [
  { key: "full_name", label: "Nome completo" },
  { key: "email", label: "E-mail" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "instagram", label: "Instagram" },
  { key: "city", label: "Cidade / Localização" },
  { key: "bio", label: "Resumo profissional" },
];

const REQUIRED_RELATIONS = [
  { key: "education", label: "Formação acadêmica" },
  { key: "experience", label: "Experiência profissional" },
];

// Total checkable items
const TOTAL_ITEMS = REQUIRED_FIELDS.length + REQUIRED_RELATIONS.length; // 8

export async function checkProfileCompleteness(userId: string): Promise<ProfileCheckResult> {
  const missing: string[] = [];

  // Fetch profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, whatsapp, instagram, city, bio, resume_url")
    .eq("id", userId)
    .single();

  if (!profile) {
    return {
      isComplete: false,
      percentage: 0,
      missingFields: REQUIRED_FIELDS.map((f) => f.label).concat(REQUIRED_RELATIONS.map((r) => r.label)),
    };
  }

  // Check required profile fields
  for (const field of REQUIRED_FIELDS) {
    const value = (profile as any)[field.key];
    if (!value || (typeof value === "string" && value.trim() === "")) {
      missing.push(field.label);
    }
  }

  // Check education
  const { count: eduCount } = await supabase
    .from("candidate_education")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (!eduCount || eduCount === 0) {
    missing.push("Formação acadêmica");
  }

  // Check experience
  const { count: expCount } = await supabase
    .from("candidate_experience")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (!expCount || expCount === 0) {
    missing.push("Experiência profissional");
  }

  const filledCount = TOTAL_ITEMS - missing.length;
  const percentage = Math.round((filledCount / TOTAL_ITEMS) * 100);

  return {
    isComplete: missing.length === 0,
    percentage,
    missingFields: missing,
  };
}
