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
// Identificador ÚNICO da versão do modelo. Toda gravação de relatório
// (análise inicial, reanálise, backfill) usa este valor via buildScoring, e o
// front compara com ele para saber se um relatório está atualizado.
export const SCORING_VERSION = 2;

export const SCORING_WEIGHTS_V2 = {
  version: SCORING_VERSION,
  technical_knowledge: 0.3,
  practical_application: 0.3,
  role_performance: 0.4,
  required: ["role_performance"],
  note: "Pesos do modelo (versão 2). O componente C (desempenho no cargo) é obrigatório para existir um índice composto — sem ele, mostra-se cada componente disponível separadamente, nunca um número de 'aderência ao cargo'.",
};
// Só para leitura de relatórios antigos (v1) — nunca usado para calcular.
export const SCORING_WEIGHTS_V1 = {
  version: 1,
  technical_knowledge: 0.3,
  practical_application: 0.3,
  role_performance: 0.4,
  note: "Pesos iniciais (versão 1, descontinuados). Faltando C, A e B eram renormalizados e o consolidado era marcado como preliminar.",
};
export const SCORING_WEIGHTS_CURRENT = SCORING_WEIGHTS_V2;

// Estado de versão de um bloco "scoring" persistido:
//  absent   -> relatório sem scoring (nunca calculado)
//  invalid  -> scoring existe mas sem versão legível (dado corrompido/formato desconhecido)
//  outdated -> calculado por uma versão anterior da fórmula
//  newer    -> versão maior que a conhecida por este código (função/front desatualizado)
//  current  -> versão atual
export function scoringVersionState(scoring: any): "absent" | "invalid" | "outdated" | "newer" | "current" {
  if (!scoring) return "absent";
  const v = scoring.weights?.version ?? scoring.formula_version;
  if (typeof v !== "number") return "invalid";
  if (v < SCORING_VERSION) return "outdated";
  if (v > SCORING_VERSION) return "newer";
  return "current";
}

// Procura o peso da alternativa escolhida. Aceita número ou string numérica
// ("80") e variação de caixa da chave ("A" vs "a") — formatos que geradores
// de IA produzem de forma inconsistente. Nunca inventa valor: se não achar,
// devolve null e a questão fica "Pontuação indisponível".
function lookupWeight(q: any, chosen: string): number | null {
  const weights = q?.answer_weights;
  if (!weights || typeof weights !== "object") return null;
  const raw = weights[chosen] ?? weights[String(chosen).toLowerCase()] ?? weights[String(chosen).toUpperCase()];
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "" && Number.isFinite(Number(raw))) return Number(raw);
  return null;
}

export function gradeQuiz(quiz: any) {
  const questions = quiz?.questions || [];
  const answers = quiz?.answers || {};
  let practicalCorrect = 0, practicalTotal = 0, practicalScorable = 0;
  let behavioralScore = 0, behavioralTotal = 0, behavioralScorable = 0;
  let answeredTotal = 0;

  const details = questions.map((q: any) => {
    const chosen = answers[q.id];
    const answered = chosen !== undefined && chosen !== null && chosen !== "";
    if (answered) answeredTotal++;
    const optionValues: string[] = (q.options || []).map((o: any) => o.value);
    const chosenOption = (q.options || []).find((o: any) => o.value === chosen);
    const detail: any = {
      id: q.id, text: q.text, type: q.type, competency: q.competency,
      answered, user_answer: answered ? chosen : null,
      chosen_label: chosenOption?.label ?? null,
      criterion: q.grading_criteria ?? null,
    };

    if (q.type === "practical") {
      practicalTotal++;
      detail.correct_answer = q.correct_answer ?? null;
      detail.possible = 1;
      if (!answered) {
        detail.status = "unanswered"; detail.points = null; detail.is_correct = false;
        detail.reason = "Questão sem resposta";
      } else if (!q.correct_answer || (optionValues.length > 0 && !optionValues.includes(q.correct_answer))) {
        detail.status = "unscorable"; detail.points = null; detail.is_correct = false;
        detail.reason = "Pontuação indisponível: gabarito ausente ou inválido";
      } else {
        practicalScorable++;
        detail.status = "scored";
        detail.is_correct = chosen === q.correct_answer;
        detail.points = detail.is_correct ? 1 : 0;
        if (detail.is_correct) practicalCorrect++;
      }
    } else {
      behavioralTotal++;
      detail.possible = 100;
      if (!answered) {
        detail.status = "unanswered"; detail.points = null; detail.score = null;
        detail.reason = "Questão sem resposta";
      } else if (optionValues.length > 0 && !optionValues.includes(chosen)) {
        detail.status = "unscorable"; detail.points = null; detail.score = null;
        detail.reason = "Pontuação indisponível: alternativa escolhida não existe nesta questão";
      } else {
        // Peso ausente != peso zero: só um peso numérico definido pontua; um
        // peso 0 explícito vale zero e entra na média.
        const weight = lookupWeight(q, chosen);
        if (weight === null) {
          detail.status = "unscorable"; detail.points = null; detail.score = null;
          detail.reason = "Pontuação indisponível: a questão não tem peso definido para a alternativa escolhida";
        } else {
          behavioralScorable++;
          behavioralScore += weight;
          detail.status = "scored"; detail.points = weight; detail.score = weight;
        }
      }
    }
    return detail;
  });

  return {
    details,
    questions_total: questions.length,
    questions_answered: answeredTotal,
    practical_correct: practicalCorrect,
    practical_total: practicalTotal,
    practical_scorable: practicalScorable,
    situational_total: behavioralTotal,
    situational_scorable: behavioralScorable,
    practical_percent: practicalScorable > 0 ? Math.round((practicalCorrect / practicalScorable) * 100) : null,
    situational_percent: behavioralScorable > 0 ? Math.round(behavioralScore / behavioralScorable) : null,
  };
}

// Agrupa os detalhes já corrigidos do questionário por competência, para
// alimentar a análise por competência sem que a IA recalcule nada. Só
// questões corrigíveis (status "scored") entram nos percentuais.
export function groupQuizByCompetency(details: any[]) {
  const map = new Map<string, any>();
  for (const d of details || []) {
    const key = d.competency || "Não especificada";
    if (!map.has(key)) {
      map.set(key, { competency: key, question_count: 0, practical_total: 0, practical_scorable: 0, practical_correct: 0, situational_total: 0, situational_scorable: 0, situational_sum: 0 });
    }
    const e = map.get(key);
    e.question_count++;
    if (d.type === "practical") {
      e.practical_total++;
      if (d.status === "scored") { e.practical_scorable++; if (d.is_correct) e.practical_correct++; }
    } else {
      e.situational_total++;
      if (d.status === "scored") { e.situational_scorable++; e.situational_sum += d.points; }
    }
  }
  return Array.from(map.values()).map((e) => ({
    competency: e.competency,
    question_count: e.question_count,
    practical_total: e.practical_total,
    practical_scorable: e.practical_scorable,
    practical_correct: e.practical_scorable > 0 ? e.practical_correct : null,
    practical_percent: e.practical_scorable > 0 ? Math.round((e.practical_correct / e.practical_scorable) * 100) : null,
    situational_total: e.situational_total,
    situational_scorable: e.situational_scorable,
    situational_percent: e.situational_scorable > 0 ? Math.round(e.situational_sum / e.situational_scorable) : null,
    low_sample: e.question_count <= 2,
  }));
}

// Componente C. Três estados distintos (nunca confundir "não existe" com
// "existe mas incompleto"): missing | incomplete | complete.
export function computeRoleScoreFromManager(managerAssessment: any): { score: number | null; status: "missing" | "incomplete" | "complete"; basis: string } {
  const rating = managerAssessment?.overall_rating;
  if (typeof rating === "number" && Number.isFinite(rating) && rating >= 0 && rating <= 100) {
    return { score: rating, status: "complete", basis: "Nota geral atribuída pelo gestor na avaliação estruturada, com base nos indicadores e exemplos registrados." };
  }
  const hasContent = managerAssessment && typeof managerAssessment === "object" &&
    Object.entries(managerAssessment).some(([k, v]) => !["recorded_by", "recorded_by_name", "recorded_at", "overall_rating"].includes(k) && v !== null && v !== "" && !(typeof v === "object" && Object.keys(v as object).length === 0));
  if (hasContent) {
    return { score: null, status: "incomplete", basis: "Avaliação do gestor incompleta — há observações registradas, mas falta a nota geral (0 a 100) para calcular o desempenho observado." };
  }
  return { score: null, status: "missing", basis: "Aguardando avaliação do gestor — nenhuma avaliação estruturada foi registrada." };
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
      formula_version: SCORING_VERSION,
      weights: SCORING_WEIGHTS_V2,
      questions: {
        total: quizGrading.questions_total,
        answered: quizGrading.questions_answered,
        practical_scorable: quizGrading.practical_scorable,
        situational_scorable: quizGrading.situational_scorable,
      },
      technical_knowledge: {
        score: quizGrading.practical_percent,
        basis: quizGrading.practical_scorable > 0
          ? `Acertou ${quizGrading.practical_correct} de ${quizGrading.practical_scorable} questões técnicas corrigíveis com gabarito objetivo.`
          : quizGrading.practical_total > 0
          ? "Não avaliado — nenhuma questão técnica respondida e corrigível (resposta ou gabarito ausente)."
          : "Não avaliado — o questionário não tem questões técnicas com gabarito.",
      },
      practical_application: {
        score: quizGrading.situational_percent,
        basis: quizGrading.situational_scorable > 0
          ? `Média ponderada de ${quizGrading.situational_scorable} de ${quizGrading.situational_total} questões situacionais (julgamento em cenários hipotéticos de múltipla escolha — não é execução prática comprovada).`
          : quizGrading.situational_total > 0
          ? `Pontuação indisponível — nenhuma das ${quizGrading.situational_total} questões situacionais pôde ser corrigida (sem resposta ou sem peso definido para a alternativa escolhida). Não é falta de desempenho da pessoa e os pesos não são inventados retroativamente.`
          : "Não avaliado — o questionário não tem questões situacionais.",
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
          : `${roleScore.status === "incomplete" ? "A avaliação do gestor está incompleta" : "Aguardando avaliação do gestor"} (desempenho no cargo, componente obrigatório para o índice composto). Sem ela, não se calcula um número de aderência — a média parcial dos instrumentos já respondidos fica disponível só como referência, nos detalhes.`,
      },
      calculated_at: new Date().toISOString(),
    },
  };
}
