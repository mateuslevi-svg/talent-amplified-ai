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

describe("computeConsolidatedScore", () => {
  it("marks the consolidated score preliminary when role performance is missing", () => {
    const result = computeConsolidatedScore(80, 60, null);
    expect(result.preliminary).toBe(true);
    expect(result.coverage).toBeCloseTo(2 / 3);
    expect(result.score).not.toBeNull();
  });

  it("is not preliminary once all three components are available", () => {
    const result = computeConsolidatedScore(80, 60, 50);
    expect(result.preliminary).toBe(false);
    expect(result.coverage).toBe(1);
  });

  it("returns null (never zero) when no component is available", () => {
    const result = computeConsolidatedScore(null, null, null);
    expect(result.score).toBeNull();
    expect(result.coverage).toBe(0);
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
