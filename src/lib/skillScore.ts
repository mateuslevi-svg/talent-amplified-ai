// Skill score calculation utility

interface SkillResponse {
  skill_name: string;
  skill_level: string;
  skill_type: "technical" | "behavioral";
}

interface ScoreBreakdown {
  score_total: number;
  score_tecnico: number;
  score_comportamental: number;
  score_base: number;
  total_skills_avaliadas: number;
}

const TECHNICAL_POINTS: Record<string, number> = {
  nenhum: 0,
  iniciante: 0.33,
  intermediario: 0.66,
  avancado: 1,
};

const BEHAVIORAL_POINTS: Record<string, number> = {
  baixo: 0.25,
  medio: 0.5,
  alto: 0.75,
  muito_alto: 1,
};

export function calculateSkillScore(responses: SkillResponse[]): ScoreBreakdown {
  if (!responses || responses.length === 0) {
    return {
      score_total: 100,
      score_tecnico: 0,
      score_comportamental: 0,
      score_base: 100,
      total_skills_avaliadas: 0,
    };
  }

  const technical = responses.filter((r) => r.skill_type === "technical");
  const behavioral = responses.filter((r) => r.skill_type === "behavioral");

  const hasTechnical = technical.length > 0;
  const hasBehavioral = behavioral.length > 0;

  // Calculate averages
  const techAvg = hasTechnical
    ? technical.reduce((sum, r) => sum + (TECHNICAL_POINTS[r.skill_level] ?? 0), 0) / technical.length
    : 0;

  const behAvg = hasBehavioral
    ? behavioral.reduce((sum, r) => sum + (BEHAVIORAL_POINTS[r.skill_level] ?? 0), 0) / behavioral.length
    : 0;

  // Determine weights with redistribution
  let techWeight = 50;
  let behWeight = 30;
  const baseWeight = 20;

  if (!hasTechnical && !hasBehavioral) {
    return {
      score_total: 100,
      score_tecnico: 0,
      score_comportamental: 0,
      score_base: 100,
      total_skills_avaliadas: 0,
    };
  }

  if (!hasTechnical) {
    // Redistribute technical weight to behavioral
    behWeight = 80; // 30 + 50
  } else if (!hasBehavioral) {
    // Redistribute behavioral weight to technical
    techWeight = 80; // 50 + 30
  }

  const scoreTecnico = Math.round(techAvg * techWeight);
  const scoreComportamental = Math.round(behAvg * behWeight);
  const scoreBase = baseWeight;

  const scoreTotal = Math.min(100, scoreTecnico + scoreComportamental + scoreBase);

  return {
    score_total: scoreTotal,
    score_tecnico: hasTechnical ? Math.round(techAvg * 100) : 0,
    score_comportamental: hasBehavioral ? Math.round(behAvg * 100) : 0,
    score_base: scoreBase,
    total_skills_avaliadas: responses.length,
  };
}

export function getScoreBadge(score: number): { label: string; className: string } {
  if (score >= 85) return { label: "Excelente", className: "bg-[hsl(142,71%,45%)]/15 text-[hsl(142,71%,45%)] border-[hsl(142,71%,45%)]/30" };
  if (score >= 70) return { label: "Bom", className: "bg-[hsl(38,92%,50%)]/15 text-[hsl(38,92%,50%)] border-[hsl(38,92%,50%)]/30" };
  if (score >= 50) return { label: "Regular", className: "bg-[hsl(25,95%,53%)]/15 text-[hsl(25,95%,53%)] border-[hsl(25,95%,53%)]/30" };
  return { label: "Baixo", className: "bg-destructive/15 text-destructive border-destructive/30" };
}

// AI Analysis types
export interface AiComprehensiveAnalysis {
  type: "ai_comprehensive";
  score: number;
  score_skills: number;
  score_experience: number;
  score_education: number;
  score_resume_context: number;
  score_behavioral: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  recommendation: "fortemente_recomendado" | "recomendado" | "considerar" | "nao_recomendado";
  resume_parse_status: string;
  resume_text_extracted: boolean;
  extraction_method: string;
  processed_at: string;
}

export function isAiComprehensive(analysis: any): analysis is AiComprehensiveAnalysis {
  return analysis?.type === "ai_comprehensive";
}
