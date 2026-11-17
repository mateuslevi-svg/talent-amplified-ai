// Motor de cálculo determinístico de scores da Análise de Equipe.
// Usado tanto na análise inicial/reanálise (analyze-team-evaluation) quanto
// no processamento retroativo (backfill-team-scores), para garantir que o
// cálculo seja idêntico e independente da geração de texto pela IA.

export const SCORING_WEIGHTS_V1 = {
  version: 1,
  technical_knowledge: 0.3,
  practical_application: 0.3,
  role_performance: 0.4,
  note: "Pesos iniciais (versão 1), propostos pelo produto e sujeitos a revisão do gestor da empresa. Quando o componente C (desempenho no cargo) não estiver disponível, A e B são renormalizados e o consolidado é marcado como preliminar.",
};

export function gradeQuiz(quiz: any) {
  const questions = quiz?.questions || [];
  const answers = quiz?.answers || {};
  let practicalCorrect = 0, practicalTotal = 0, behavioralScore = 0, behavioralTotal = 0;
  const details = questions.map((q: any) => {
    const userAnswer = answers[q.id];
    const detail: any = { id: q.id, text: q.text, type: q.type, competency: q.competency, answered: !!userAnswer, user_answer: userAnswer ?? null };
    if (q.type === "practical") {
      practicalTotal++;
      detail.correct_answer = q.correct_answer;
      detail.is_correct = userAnswer === q.correct_answer;
      if (detail.is_correct) practicalCorrect++;
    } else {
      behavioralTotal++;
      const score = userAnswer ? (q.answer_weights?.[userAnswer] ?? 0) : 0;
      detail.score = score;
      behavioralScore += score;
    }
    return detail;
  });
  return {
    details,
    practical_correct: practicalCorrect,
    practical_total: practicalTotal,
    situational_total: behavioralTotal,
    practical_percent: practicalTotal > 0 ? Math.round((practicalCorrect / practicalTotal) * 100) : null,
    situational_percent: behavioralTotal > 0 ? Math.round(behavioralScore / behavioralTotal) : null,
  };
}

// Agrupa os detalhes já corrigidos do questionário por competência, para
// alimentar a análise por competência (seção "Análise do questionário") sem
// que a IA precise recalcular nada — ela só narra o que já foi apurado aqui.
export function groupQuizByCompetency(details: any[]) {
  const byCompetency = new Map<string, { competency: string; practical_total: number; practical_correct: number; situational_total: number; situational_score_sum: number; questions: any[] }>();
  for (const d of details || []) {
    const key = d.competency || "Não especificada";
    if (!byCompetency.has(key)) {
      byCompetency.set(key, { competency: key, practical_total: 0, practical_correct: 0, situational_total: 0, situational_score_sum: 0, questions: [] });
    }
    const entry = byCompetency.get(key)!;
    entry.questions.push({ text: d.text, type: d.type, answered: d.answered });
    if (d.type === "practical") {
      entry.practical_total++;
      if (d.is_correct) entry.practical_correct++;
    } else {
      entry.situational_total++;
      entry.situational_score_sum += d.score || 0;
    }
  }
  return Array.from(byCompetency.values()).map((e) => ({
    competency: e.competency,
    question_count: e.questions.length,
    practical_total: e.practical_total,
    practical_correct: e.practical_total > 0 ? e.practical_correct : null,
    practical_percent: e.practical_total > 0 ? Math.round((e.practical_correct / e.practical_total) * 100) : null,
    situational_total: e.situational_total,
    situational_percent: e.situational_total > 0 ? Math.round(e.situational_score_sum / e.situational_total) : null,
    low_sample: e.questions.length <= 2,
  }));
}

export function computeRoleScoreFromManager(managerAssessment: any): { score: number | null; basis: string } {
  const rating = managerAssessment?.overall_rating;
  if (typeof rating === "number" && rating >= 0 && rating <= 100) {
    return { score: rating, basis: "Nota geral atribuída pelo gestor na avaliação estruturada, com base nos indicadores e exemplos registrados." };
  }
  return { score: null, basis: "Não avaliado — nenhuma avaliação estruturada do gestor com nota geral foi registrada." };
}

export function computeConsolidatedScore(technical: number | null, practical: number | null, roleScore: number | null) {
  const components: { key: string; value: number; weight: number }[] = [];
  if (technical !== null) components.push({ key: "technical_knowledge", value: technical, weight: SCORING_WEIGHTS_V1.technical_knowledge });
  if (practical !== null) components.push({ key: "practical_application", value: practical, weight: SCORING_WEIGHTS_V1.practical_application });
  if (roleScore !== null) components.push({ key: "role_performance", value: roleScore, weight: SCORING_WEIGHTS_V1.role_performance });

  if (components.length === 0) {
    return { score: null, preliminary: true, components_used: [] as any[], coverage: 0 };
  }
  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const normalized = components.map((c) => ({ ...c, normalized_weight: c.weight / totalWeight }));
  const raw = normalized.reduce((s, c) => s + c.value * c.normalized_weight, 0);
  const coverage = components.length / 3;
  return {
    score: raw,
    preliminary: roleScore === null,
    components_used: normalized.map((c) => ({ key: c.key, value: c.value, weight: c.normalized_weight })),
    coverage,
  };
}

// Monta o bloco "scoring" completo (A/B/C/D) a partir dos dados brutos já
// salvos de uma participação — puramente determinístico, sem IA.
export function buildScoring(technicalQuiz: any, managerAssessment: any) {
  const quizGrading: any = gradeQuiz(technicalQuiz);
  quizGrading.by_competency = groupQuizByCompetency(quizGrading.details);
  const roleScore = computeRoleScoreFromManager(managerAssessment);
  const consolidated = computeConsolidatedScore(quizGrading.practical_percent, quizGrading.situational_percent, roleScore.score);

  return {
    quizGrading,
    scoring: {
      weights: SCORING_WEIGHTS_V1,
      technical_knowledge: {
        score: quizGrading.practical_percent,
        basis: quizGrading.practical_total > 0
          ? `Acertou ${quizGrading.practical_correct} de ${quizGrading.practical_total} questões técnicas com gabarito objetivo.`
          : "Não avaliado — nenhuma questão técnica com gabarito foi respondida.",
      },
      practical_application: {
        score: quizGrading.situational_percent,
        basis: quizGrading.situational_total > 0
          ? `Média ponderada de ${quizGrading.situational_total} questões situacionais (alternativas com peso 0-100 definido previamente).`
          : "Não avaliado — nenhuma questão situacional foi respondida.",
      },
      role_performance: roleScore,
      consolidated: {
        score: consolidated.score,
        preliminary: consolidated.preliminary,
        coverage: consolidated.coverage,
        components_used: consolidated.components_used,
        note: consolidated.preliminary
          ? "Preliminar: calculado só com os componentes disponíveis (conhecimento técnico e/ou aplicação prática). Falta a avaliação do gestor (desempenho no cargo) para o score consolidado deixar de ser preliminar."
          : "Calculado com os três componentes disponíveis.",
      },
      calculated_at: new Date().toISOString(),
    },
  };
}
