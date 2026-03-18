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
    return { score_total: 100, score_tecnico: 0, score_comportamental: 0, score_base: 100, total_skills_avaliadas: 0 };
  }

  const technical = responses.filter((r) => r.skill_type === "technical");
  const behavioral = responses.filter((r) => r.skill_type === "behavioral");
  const hasTechnical = technical.length > 0;
  const hasBehavioral = behavioral.length > 0;

  const techAvg = hasTechnical
    ? technical.reduce((sum, r) => sum + (TECHNICAL_POINTS[r.skill_level] ?? 0), 0) / technical.length
    : 0;
  const behAvg = hasBehavioral
    ? behavioral.reduce((sum, r) => sum + (BEHAVIORAL_POINTS[r.skill_level] ?? 0), 0) / behavioral.length
    : 0;

  if (!hasTechnical && !hasBehavioral) {
    return { score_total: 100, score_tecnico: 0, score_comportamental: 0, score_base: 100, total_skills_avaliadas: 0 };
  }

  let techWeight = 50;
  let behWeight = 30;
  const baseWeight = 20;

  if (!hasTechnical) behWeight = 80;
  else if (!hasBehavioral) techWeight = 80;

  const scoreTecnico = Math.round(techAvg * techWeight);
  const scoreComportamental = Math.round(behAvg * behWeight);
  const scoreTotal = Math.min(100, scoreTecnico + scoreComportamental + baseWeight);

  return {
    score_total: scoreTotal,
    score_tecnico: hasTechnical ? Math.round(techAvg * 100) : 0,
    score_comportamental: hasBehavioral ? Math.round(behAvg * 100) : 0,
    score_base: baseWeight,
    total_skills_avaliadas: responses.length,
  };
}

export function getScoreBadge(score: number): { label: string; className: string } {
  if (score >= 85) return { label: "Excelente", className: "bg-[hsl(142,71%,45%)]/15 text-[hsl(142,71%,45%)] border-[hsl(142,71%,45%)]/30" };
  if (score >= 70) return { label: "Bom", className: "bg-[hsl(38,92%,50%)]/15 text-[hsl(38,92%,50%)] border-[hsl(38,92%,50%)]/30" };
  if (score >= 50) return { label: "Regular", className: "bg-[hsl(25,95%,53%)]/15 text-[hsl(25,95%,53%)] border-[hsl(25,95%,53%)]/30" };
  return { label: "Baixo", className: "bg-destructive/15 text-destructive border-destructive/30" };
}

// Enterprise AI Analysis types (v2)
export interface ParsedCandidate {
  detected_area: string;
  detected_seniority: "junior" | "pleno" | "senior" | "gestor" | "executivo";
  estimated_years: number;
  detected_skills: string[];
  key_experiences: string[];
  has_entrepreneurial_exp: boolean;
}

export interface ParsedJob {
  job_area: string;
  expected_seniority: "junior" | "pleno" | "senior" | "gestor" | "executivo";
  required_skills: string[];
  desired_skills: string[];
}

export interface AiComprehensiveAnalysis {
  type: "ai_comprehensive";
  version?: string;
  score: number;
  // Enterprise v2 scores
  score_experience: number;
  score_required_skills: number;
  score_seniority: number;
  score_resume_context: number;
  score_desired_skills: number;
  // Legacy compatibility
  score_skills: number;
  score_education: number;
  score_behavioral: number;
  // Parsed data
  parsed_candidate?: ParsedCandidate;
  parsed_job?: ParsedJob;
  // Explanation
  summary: string;
  strengths: string[];
  gaps: string[];
  risks?: string[];
  recommendation: "fortemente_recomendado" | "recomendado" | "considerar" | "nao_recomendado";
  // Metadata
  resume_parse_status: string;
  resume_text_extracted: boolean;
  extraction_method: string;
  analysis_type?: string;
  processed_at: string;
}

export function isAiComprehensive(analysis: any): analysis is AiComprehensiveAnalysis {
  return analysis?.type === "ai_comprehensive";
}

export function isEnterpriseV2(analysis: AiComprehensiveAnalysis): boolean {
  return analysis.version === "enterprise_v2";
}

const SENIORITY_LABELS: Record<string, string> = {
  junior: "Júnior",
  pleno: "Pleno",
  senior: "Sênior",
  gestor: "Gestor",
  executivo: "Executivo",
};

export function getSeniorityLabel(seniority: string): string {
  return SENIORITY_LABELS[seniority] || seniority;
}

export function getAnalysisTypeLabel(type: string): string {
  switch (type) {
    case "full_analysis": return "Análise completa";
    case "partial_analysis": return "Análise parcial";
    case "profile_only": return "Apenas perfil";
    default: return "Análise";
  }
}
