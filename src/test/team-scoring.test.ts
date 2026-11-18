import { describe, it, expect } from "vitest";
import { gradeQuiz, groupQuizByCompetency, computeRoleScoreFromManager, computeConsolidatedScore, buildScoring } from "../../supabase/functions/_shared/team-scoring.ts";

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
    expect(result.basis).toMatch(/não avaliado/i);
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
