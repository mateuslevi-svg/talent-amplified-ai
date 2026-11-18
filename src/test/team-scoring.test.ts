import { describe, it, expect } from "vitest";
import { gradeQuiz, groupQuizByCompetency, computeRoleScoreFromManager, computeConsolidatedScore, buildScoring, scoringVersionState, SCORING_VERSION } from "../../supabase/functions/_shared/team-scoring.ts";

const sampleQuiz = {
  questions: [
    { id: 1, text: "Q1", type: "practical", competency: "Qualificação de leads", correct_answer: "a" },
    { id: 2, text: "Q2", type: "practical", competency: "Qualificação de leads", correct_answer: "b" },
    { id: 3, text: "Q3", type: "situational", competency: "Follow-up", answer_weights: { a: 100, b: 40 } },
  ],
  answers: { 1: "a", 2: "a", 3: "b" },
};

describe("gradeQuiz", () => {
  it("grades practical and situational questions separately", () => {
    const grading = gradeQuiz(sampleQuiz);
    expect(grading.practical_total).toBe(2);
    expect(grading.practical_correct).toBe(1);
    expect(grading.practical_percent).toBe(50);
    expect(grading.situational_total).toBe(1);
    expect(grading.situational_percent).toBe(40);
  });

  it("never fabricates a score for an unanswered question", () => {
    const grading = gradeQuiz({ questions: sampleQuiz.questions, answers: {} });
    expect(grading.practical_correct).toBe(0);
    expect(grading.details.every((d: any) => d.answered === false)).toBe(true);
  });
});

describe("groupQuizByCompetency", () => {
  it("groups by exactly the competencies present, flagging small samples", () => {
    const grading = gradeQuiz(sampleQuiz);
    const byCompetency = groupQuizByCompetency(grading.details);
    const competencies = byCompetency.map((c) => c.competency).sort();
    expect(competencies).toEqual(["Follow-up", "Qualificação de leads"]);
    const leads = byCompetency.find((c) => c.competency === "Qualificação de leads")!;
    expect(leads.practical_total).toBe(2);
    expect(leads.practical_correct).toBe(1);
    expect(leads.low_sample).toBe(true); // 2 questions
  });
});

describe("computeRoleScoreFromManager", () => {
  it("returns null with an explicit basis when there is no manager rating", () => {
    const result = computeRoleScoreFromManager(null);
    expect(result.score).toBeNull();
    expect(result.status).toBe("missing");
    expect(result.basis).toMatch(/aguardando avaliação do gestor/i);
  });

  it("uses the manager's overall_rating when present", () => {
    const result = computeRoleScoreFromManager({ overall_rating: 72 });
    expect(result.score).toBe(72);
  });
});

describe("computeConsolidatedScore (v2 — role_performance é obrigatório)", () => {
  it("A=100,B=100,C ausente: consolidado pendente, cobertura ponderada 60% (pesos 30/30/40)", () => {
    const result = computeConsolidatedScore(100, 100, null);
    expect(result.status).toBe("pending");
    expect(result.score).toBeNull();
    expect(result.missing_required).toEqual(["role_performance"]);
    expect(result.weighted_coverage).toBeCloseTo(0.6);
    expect(result.components_available).toBe(2);
    expect(result.components_total).toBe(3);
    // A média parcial existe só como referência de detalhe, nunca como score.
    expect(result.partial_average).toBeCloseTo(100);
  });

  it("A=100,B=100,C=40: índice composto 76", () => {
    const result = computeConsolidatedScore(100, 100, 40);
    expect(result.status).toBe("complete");
    expect(result.score).toBeCloseTo(76);
    expect(result.weighted_coverage).toBe(1);
  });

  it("C=0 é incluído no cálculo (zero é um valor válido, não 'ausente')", () => {
    const result = computeConsolidatedScore(100, 100, 0);
    expect(result.status).toBe("complete");
    expect(result.score).toBeCloseTo(60); // 100*.3 + 100*.3 + 0*.4
    expect(result.missing_required).toEqual([]);
  });

  it("todos os componentes ausentes: sem nota e cobertura 0%", () => {
    const result = computeConsolidatedScore(null, null, null);
    expect(result.score).toBeNull();
    expect(result.status).toBe("pending");
    expect(result.weighted_coverage).toBe(0);
    expect(result.components_available).toBe(0);
    expect(result.partial_average).toBeNull();
  });

  it("A ausente, B e C presentes: ainda pendente seria incorreto (apenas C é obrigatório) — consolidado deve ser calculado", () => {
    const result = computeConsolidatedScore(null, 100, 50);
    expect(result.status).toBe("complete");
    expect(result.missing_required).toEqual([]);
    expect(result.weighted_coverage).toBeCloseTo(0.7);
    expect(result.score).toBeCloseTo(71.43, 1); // (100*.3 + 50*.4) / .7, renormalizado
  });
});

describe("buildScoring", () => {
  it("is deterministic for the same inputs (used by both live analysis and retroactive backfill)", () => {
    const a = buildScoring(sampleQuiz, { overall_rating: 65 });
    const b = buildScoring(sampleQuiz, { overall_rating: 65 });
    expect(a.scoring.consolidated.score).toBe(b.scoring.consolidated.score);
    expect(a.quizGrading.by_competency).toEqual(b.quizGrading.by_competency);
  });
});

describe("gradeQuiz — peso ausente nunca vira zero", () => {
  const quiz = {
    questions: [
      { id: 1, type: "behavioral", competency: "X", options: [{ value: "a" }, { value: "b" }] },
      { id: 2, type: "behavioral", competency: "X", answer_weights: { a: 0, b: 80 } },
    ],
    answers: { 1: "a", 2: "a" },
  };
  it("questão sem answer_weights fica fora da média; peso 0 explícito vale zero", () => {
    const g = gradeQuiz(quiz);
    expect(g.situational_total).toBe(2);
    expect(g.situational_scorable).toBe(1);
    expect(g.situational_percent).toBe(0); // só a questão 2 (peso 0 explícito)
    expect(g.details[0].score).toBeNull();
  });
  it("todas sem peso: situacional null (Não avaliado), não 0", () => {
    const g = gradeQuiz({ questions: [quiz.questions[0]], answers: { 1: "a" } });
    expect(g.situational_percent).toBeNull();
    expect(buildScoring({ questions: [quiz.questions[0]], answers: { 1: "a" } }, null).scoring.practical_application.score).toBeNull();
  });
});

describe("situacional: memória de cálculo e casos de dado", () => {
  const q = (id: number, weights: any, extra: any = {}) => ({ id, type: "behavioral", competency: "X", grading_criteria: "crit", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], answer_weights: weights, ...extra });

  it("resposta com peso 0 explícito vale zero (não null) e cobertura B conta como válida", () => {
    const g = gradeQuiz({ questions: [q(1, { a: 0, b: 100 })], answers: { 1: "a" } });
    expect(g.situational_percent).toBe(0);
    expect(g.details[0].status).toBe("scored");
    expect(g.details[0].points).toBe(0);
    expect(g.details[0].possible).toBe(100);
    const sc = buildScoring({ questions: [q(1, { a: 0, b: 100 })], answers: { 1: "a" } }, null).scoring;
    expect(sc.practical_application.score).toBe(0);
    expect(sc.consolidated.components_available).toBe(1);
    expect(sc.consolidated.weighted_coverage).toBeCloseTo(0.3);
  });

  it("peso como string numérica e chave em maiúscula são lidos, sem inventar valor", () => {
    expect(gradeQuiz({ questions: [q(1, { a: "80", b: "20" })], answers: { 1: "a" } }).situational_percent).toBe(80);
    expect(gradeQuiz({ questions: [q(1, { A: 60, B: 10 })], answers: { 1: "a" } }).situational_percent).toBe(60);
  });

  it("critério ausente: status explícito 'unscorable' com motivo, sem nota máxima de fallback", () => {
    const g = gradeQuiz({ questions: [q(1, undefined)], answers: { 1: "a" } });
    expect(g.details[0].status).toBe("unscorable");
    expect(g.details[0].reason).toMatch(/Pontuação indisponível/);
    expect(g.situational_percent).toBeNull();
  });

  it("questão sem resposta não conta como respondida nem como zero", () => {
    const g = gradeQuiz({ questions: [q(1, { a: 100, b: 0 })], answers: {} });
    expect(g.details[0].status).toBe("unanswered");
    expect(g.questions_answered).toBe(0);
    expect(g.situational_percent).toBeNull();
  });

  it("alternativa escolhida inexistente é sinalizada, não pontuada", () => {
    const g = gradeQuiz({ questions: [q(1, { a: 100, b: 0 })], answers: { 1: "z" } });
    expect(g.details[0].status).toBe("unscorable");
  });
});

describe("cobertura e componente C", () => {
  it("cobertura 30% -> 60% -> 100% conforme os componentes válidos", () => {
    expect(computeConsolidatedScore(100, null, null).weighted_coverage).toBeCloseTo(0.3);
    expect(computeConsolidatedScore(100, 50, null).weighted_coverage).toBeCloseTo(0.6);
    expect(computeConsolidatedScore(100, 50, 40).weighted_coverage).toBeCloseTo(1);
  });

  it("avaliação do gestor: ausente, incompleta e completa são estados distintos", () => {
    expect(computeRoleScoreFromManager(null).status).toBe("missing");
    expect(computeRoleScoreFromManager({ strengths: "boa entrega" }).status).toBe("incomplete");
    expect(computeRoleScoreFromManager({ strengths: "boa", overall_rating: 55 })).toMatchObject({ status: "complete", score: 55 });
    expect(computeRoleScoreFromManager({ overall_rating: 0 })).toMatchObject({ status: "complete", score: 0 });
  });

  it("avaliação do gestor salva muda o card C e o consolidado", () => {
    const quiz = { questions: [{ id: 1, type: "practical", correct_answer: "a", options: [{ value: "a" }, { value: "b" }] }, { id: 2, type: "behavioral", options: [{ value: "a" }], answer_weights: { a: 100 } }], answers: { 1: "a", 2: "a" } };
    const before = buildScoring(quiz, null).scoring;
    const after = buildScoring(quiz, { overall_rating: 40 }).scoring;
    expect(before.consolidated.status).toBe("pending");
    expect(after.consolidated.status).toBe("complete");
    expect(after.consolidated.score).toBeCloseTo(76);
    expect(after.consolidated.weighted_coverage).toBe(1);
  });
});

describe("versão da fórmula", () => {
  it("buildScoring já nasce com a versão atual e scoringVersionState distingue os casos", () => {
    const sc = buildScoring({ questions: [], answers: {} }, null).scoring;
    expect(sc.formula_version).toBe(SCORING_VERSION);
    expect(scoringVersionState(sc)).toBe("current");
    expect(scoringVersionState(undefined)).toBe("absent");
    expect(scoringVersionState({ weights: { version: 1 } })).toBe("outdated");
    expect(scoringVersionState({ weights: { version: SCORING_VERSION + 1 } })).toBe("newer");
    expect(scoringVersionState({ weights: {} })).toBe("invalid");
  });
});
