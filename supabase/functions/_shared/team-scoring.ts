// Motor de cálculo determinístico de scores da Análise de Equipe.
// Usado tanto na análise inicial/reanálise (analyze-team-evaluation) quanto
// no processamento retroativo (backfill-team-scores), para garantir que o
// cálculo seja idêntico e independente da geração de texto pela IA.

// Versão 2 do modelo (2026-11): o componente C (desempenho no cargo,
// avaliação do gestor) passou a ser OBRIGATÓRIO para existir um "índice
// composto da avaliação". Na v1, faltando C, o sistema ainda calculava um
// número (renormalizando A/B) e chamava isso de "score consolidado" — o que
// fazia uma nota 100% baseada em questionário de múltipla escolha aparecer
// como se fosse adequação comprovada ao cargo. Na v2, faltando C, não existe
// índice consolidado: mostra-se "Consolidado pendente", os componentes
// disponíveis individualmente, e — só nos detalhes, nunca como "aderência" —
// uma média parcial explicitamente rotulada como tal.
export const SCORING_WEIGHTS_V2 = {
  version: 2,
  technical_knowledge: 0.3,
  practical_application: 0.3,
  role_performance: 0.4,
  required: ["role_performance"],
  note: "Pesos do modelo (versão 2). O componente C (desempenho no cargo) é obrigatório para existir um índice composto — sem ele, mostra-se cada componente disponível separadamente, nunca um número de 'aderência ao cargo'.",
};
// Mantido só para leitura de relatórios antigos que ainda carregam a v1 no
// histórico (report_history) — nunca usado para calcular um relatório novo.
export const SCORING_WEIGHTS_V1 = {
  version: 1,
  technical_knowledge: 0.3,
  practical_application: 0.3,
  role_performance: 0.4,
  note: "Pesos iniciais (versão 1, descontinuados), propostos pelo produto e sujeitos a revisão do gestor da empresa. Quando o componente C (desempenho no cargo) não estiver disponível, A e B eram renormalizados e o consolidado era marcado como preliminar.",
};
export const SCORING_WEIGHTS_CURRENT = SCORING_WEIGHTS_V2;

export function gradeQuiz(quiz: any) {
  const questions = quiz?.questions || [];
  const answers = quiz?.answers || {};
  let practicalCorrect = 0, practicalTotal = 0, behavioralScore = 0, behavioralTotal = 0, behavioralScorable = 0;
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
      // Peso ausente != peso zero: se a questão não tem peso definido para a
      // alternativa escolhida (ex.: a IA que gerou o questionário omitiu
      // answer_weights), a questão não é pontuável — fica de fora da média
      // em vez de virar um 0 fabricado. Um peso 0 explícito continua valendo.
      const weight = userAnswer ? q.answer_weights?.[userAnswer] : undefined;
      if (typeof weight === "number") {
        detail.score = weight;
        behavioralScore += weight;
        behavioralScorable++;
      } else {
        detail.score = null;
        detail.unscorable_reason = userAnswer ? "sem peso definido para a alternativa escolhida" : "não respondida";
      }
    }
    return detail;
  });
  return {
    details,
    practical_correct: practicalCorrect,
    practical_total: practicalTotal,
    situational_total: behavioralTotal,
    situational_scorable: behavioralScorable,
    practical_percent: practicalTotal > 0 ? Math.round((practicalCorrect / practicalTotal) * 100) : null,
    situational_percent: behavioralScorable > 0 ? Math.round(behavioralScore / behavioralScorable) : null,
  };
}

// Agrupa os detalhes já corrigidos do questionário por competência, para
// alimentar a análise por competência (seção "Análise do questionário") sem
// que a IA precise recalcular nada — ela só narra o que já foi apurado aqui.
export function groupQuizByCompetency(details: any[]) {
  const byCompetency = new Map<string, { competency: string; practical_total: number; practical_correct: number; situational_total: number; situational_scorable: number; situational_score_sum: number; questions: any[] }>();
  for (const d of details || []) {
    const key = d.competency || "Não especificada";
    if (!byCompetency.has(key)) {
      byCompetency.set(key, { competency: key, practical_total: 0, practical_correct: 0, situational_total: 0, situational_scorable: 0, situational_score_sum: 0, questions: [] });
    }
    const entry = byCompetency.get(key)!;
    entry.questions.push({ text: d.text, type: d.type, answered: d.answered });
    if (d.type === "practical") {
      entry.practical_total++;
      if (d.is_correct) entry.practical_correct++;
    } else {
      entry.situational_total++;
      if (typeof d.score === "number") {
        entry.situational_scorable++;
        entry.situational_score_sum += d.score;
      }
    }
  }
  return Array.from(byCompetency.values()).map((e) => ({
    competency: e.competency,
    question_count: e.questions.length,
    practical_total: e.practical_total,
    practical_correct: e.practical_total > 0 ? e.practical_correct : null,
    practical_percent: e.practical_total > 0 ? Math.round((e.practical_correct / e.practical_total) * 100) : null,
    situational_total: e.situational_total,
    situational_scorable: e.situational_scorable,
    situational_percent: e.situational_scorable > 0 ? Math.round(e.situational_score_sum / e.situational_scorable) : null,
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

// technical/practical/roleScore: number quando avaliado (0 é um valor válido
// e DEVE ser tratado como tal, nunca como "ausente"), null quando não
// avaliado. Nunca passe 0 para significar "sem dado" — use null.
export function computeConsolidatedScore(technical: number | null, practical: number | null, roleScore: number | null) {
  const allComponents = [
    { key: "technical_knowledge", value: technical, weight: SCORING_WEIGHTS_V2.technical_knowledge },
    { key: "practical_application", value: practical, weight: SCORING_WEIGHTS_V2.practical_application },
    { key: "role_performance", value: roleScore, weight: SCORING_WEIGHTS_V2.role_performance },
  ];
  const available = allComponents.filter((c) => c.value !== null) as { key: string; value: number; weight: number }[];
  const missingRequired = SCORING_WEIGHTS_V2.required.filter(
    (key) => allComponents.find((c) => c.key === key)?.value === null,
  );

  // Cobertura ponderada: soma dos pesos disponíveis sobre o total de pesos
  // previstos (sempre 1.0, já que A+B+C somam 100% do modelo) — nunca a
  // contagem de componentes (2 de 3 = 67% != 60% de peso quando C pesa 40%).
  const weightedCoverage = available.reduce((s, c) => s + c.weight, 0);
  const componentsAvailable = available.length;
  const componentsTotal = allComponents.length;

  // Média parcial: só para exibição em detalhes como "resultado parcial dos
  // instrumentos respondidos" — nunca apresentada como score de aderência.
  const partialAverage = available.length > 0
    ? available.reduce((s, c) => s + c.value * (c.weight / weightedCoverage), 0)
    : null;
  const componentsUsedPartial = available.map((c) => ({ key: c.key, value: c.value, weight: c.weight / weightedCoverage }));

  if (missingRequired.length > 0) {
    return {
      score: null,
      status: "pending" as const,
      missing_required: missingRequired,
      partial_average: partialAverage,
      components_used_partial: componentsUsedPartial,
      weighted_coverage: weightedCoverage,
      components_available: componentsAvailable,
      components_total: componentsTotal,
    };
  }

  // Todos os componentes obrigatórios presentes: o índice composto é a
  // mesma média ponderada (recalculada acima como partialAverage) — quando
  // os três componentes estão disponíveis, weighted_coverage é 1 e o
  // resultado já é exatamente a fórmula de pesos fixos (ex.: 100/100/40 com
  // pesos 30/30/40 = 76); só há renormalização se algum componente
  // OPCIONAL (não obrigatório) estiver ausente mesmo com C presente.
  return {
    score: partialAverage,
    status: "complete" as const,
    missing_required: [] as string[],
    partial_average: partialAverage,
    components_used_partial: componentsUsedPartial,
    weighted_coverage: weightedCoverage,
    components_available: componentsAvailable,
    components_total: componentsTotal,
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
      weights: SCORING_WEIGHTS_V2,
      technical_knowledge: {
        score: quizGrading.practical_percent,
        basis: quizGrading.practical_total > 0
          ? `Acertou ${quizGrading.practical_correct} de ${quizGrading.practical_total} questões técnicas com gabarito objetivo.`
          : "Não avaliado — nenhuma questão técnica com gabarito foi respondida.",
      },
      practical_application: {
        score: quizGrading.situational_percent,
        basis: quizGrading.situational_scorable > 0
          ? `Média ponderada de ${quizGrading.situational_scorable} de ${quizGrading.situational_total} questões situacionais (julgamento em cenários hipotéticos de múltipla escolha — não é execução prática comprovada).`
          : quizGrading.situational_total > 0
          ? `Não avaliado — as ${quizGrading.situational_total} questões situacionais não têm peso definido para as alternativas escolhidas (não é possível pontuá-las sem inventar valores).`
          : "Não avaliado — nenhuma questão situacional foi respondida.",
      },
      role_performance: roleScore,
      consolidated: {
        score: consolidated.score,
        status: consolidated.status,
        missing_required: consolidated.missing_required,
        partial_average: consolidated.partial_average,
        components_used_partial: consolidated.components_used_partial,
        weighted_coverage: consolidated.weighted_coverage,
        components_available: consolidated.components_available,
        components_total: consolidated.components_total,
        label: consolidated.status === "complete" ? "Índice composto da avaliação" : "Consolidado pendente",
        note: consolidated.status === "complete"
          ? "Índice interno do produto, calculado com os três componentes previstos pelo modelo. Não representa probabilidade de sucesso nem comprovação de adequação profissional."
          : "Falta a avaliação do gestor (desempenho no cargo), componente obrigatório para o índice composto. Sem ela, não se calcula um número de aderência — a média parcial dos instrumentos já respondidos fica disponível só como referência, nos detalhes.",
      },
      calculated_at: new Date().toISOString(),
    },
  };
}
