import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Versão 1 dos pesos do score consolidado — proposta inicial para revisão do
// gestor, não uma verdade absoluta. Documentado também dentro do relatório.
const SCORING_WEIGHTS_V1 = {
  version: 1,
  technical_knowledge: 0.3,  // A — questões técnicas objetivas (gabarito)
  practical_application: 0.3, // B — questões situacionais (critério explícito de pesos por alternativa)
  role_performance: 0.4,     // C — avaliação do gestor (indicadores operacionais)
  note: "Pesos iniciais (versão 1), propostos pelo produto e sujeitos a revisão do gestor da empresa. Quando o componente C (desempenho no cargo) não estiver disponível, A e B são renormalizados e o consolidado é marcado como preliminar.",
};

async function callAI(systemPrompt: string, userPrompt: string, tools: any[], toolChoice: any, timeoutMs = 120000): Promise<any | null> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    console.error("LOVABLE_API_KEY not configured");
    return null;
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
        tools, tool_choice: toolChoice,
      }),
    });
    clearTimeout(timeout);
    if (!response.ok) {
      console.error("AI Gateway error:", response.status, await response.text());
      return null;
    }
    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) return null;
    return JSON.parse(toolCall.function.arguments);
  } catch (e) {
    console.error("AI call failed:", e);
    return null;
  }
}

function gradeQuiz(quiz: any) {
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

// Score C: desempenho no cargo. Por ora, deriva diretamente da nota geral que
// o próprio gestor atribui (0-100) dentro da avaliação estruturada — os
// indicadores operacionais (leads, reuniões, conversões etc.) ficam
// registrados como evidência de apoio àquela nota, não como uma fórmula
// automática (metas/pesos desses indicadores variam por empresa e cargo e
// devem ser definidos por ela — ver seção de limitações no relatório).
function computeRoleScoreFromManager(managerAssessment: any): { score: number | null; basis: string } {
  const rating = managerAssessment?.overall_rating;
  if (typeof rating === "number" && rating >= 0 && rating <= 100) {
    return { score: rating, basis: "Nota geral atribuída pelo gestor na avaliação estruturada, com base nos indicadores e exemplos registrados." };
  }
  return { score: null, basis: "Não avaliado — nenhuma avaliação estruturada do gestor com nota geral foi registrada." };
}

function computeConsolidatedScore(technical: number | null, practical: number | null, roleScore: number | null) {
  const components: { key: string; value: number; weight: number }[] = [];
  if (technical !== null) components.push({ key: "technical_knowledge", value: technical, weight: SCORING_WEIGHTS_V1.technical_knowledge });
  if (practical !== null) components.push({ key: "practical_application", value: practical, weight: SCORING_WEIGHTS_V1.practical_application });
  if (roleScore !== null) components.push({ key: "role_performance", value: roleScore, weight: SCORING_WEIGHTS_V1.role_performance });

  if (components.length === 0) {
    return { score: null, preliminary: true, components_used: [], coverage: 0 };
  }
  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const normalized = components.map((c) => ({ ...c, normalized_weight: c.weight / totalWeight }));
  const raw = normalized.reduce((s, c) => s + c.value * c.normalized_weight, 0);
  const coverage = components.length / 3;
  return {
    score: raw, // precisão interna preservada; arredondar só na apresentação
    preliminary: roleScore === null,
    components_used: normalized.map((c) => ({ key: c.key, value: c.value, weight: c.normalized_weight })),
    coverage,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { participation_id, force } = await req.json();
    if (!participation_id) throw new Error("participation_id is required");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: evaluation, error: evalError } = await supabase
      .from("team_test_participations").select("*").eq("id", participation_id).single();
    if (evalError || !evaluation) throw new Error("Evaluation not found");

    // Authorization: the collaborator who answered, or RH staff of the same company.
    const isCollaborator = evaluation.collaborator_user_id === user.id;
    let isCompanyStaff = false;
    if (!isCollaborator) {
      const { data: profile } = await userClient.from("profiles").select("company_id").eq("id", user.id).single();
      isCompanyStaff = !!profile?.company_id && profile.company_id === evaluation.company_id;
    }
    if (!isCollaborator && !isCompanyStaff) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Reanálise explícita: só o RH da empresa pode forçar, mesmo já concluído.
    if (force && !isCompanyStaff) {
      return new Response(JSON.stringify({ error: "Apenas o RH da empresa pode solicitar reanálise" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Idempotent: already done and not a forced reanalysis — just return the stored report.
    if (evaluation.status === "report_ready" && !force) {
      return new Response(JSON.stringify({ success: true, already_done: true, report: evaluation.report }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Atomic claim to avoid concurrent duplicate analysis of the same evaluation.
    const claimableStatuses = force ? ["responses_completed", "analysis_failed", "report_ready"] : ["responses_completed", "analysis_failed"];
    const { data: claimed, error: claimError } = await supabase
      .from("team_test_participations")
      .update({ status: "analyzing", analysis_locked_at: new Date().toISOString(), analysis_error: null })
      .eq("id", participation_id)
      .in("status", claimableStatuses)
      .select()
      .maybeSingle();

    if (claimError) throw claimError;
    if (!claimed) {
      return new Response(JSON.stringify({ error: "not_ready_or_already_running", status: evaluation.status }), {
        status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [versionRes, expRes, eduRes, skillsRes, behavioralResultRes] = await Promise.all([
      supabase.from("team_job_profile_versions").select("role_title_input, reviewed_profile, generated_by, assumptions").eq("id", claimed.job_profile_version_id).single(),
      supabase.from("candidate_experience").select("title, company_name, description, start_date, end_date, is_current").eq("user_id", claimed.collaborator_user_id),
      supabase.from("candidate_education").select("degree, institution, field_of_study").eq("user_id", claimed.collaborator_user_id),
      supabase.from("candidate_skills").select("skill_name, proficiency_level").eq("user_id", claimed.collaborator_user_id),
      claimed.behavioral_attempt_id
        ? supabase.from("behavioral_assessment_results").select("index_d, index_i, index_s, index_c").eq("attempt_id", claimed.behavioral_attempt_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const member = { full_name: claimed.full_name, sector: claimed.sector };
    const version = versionRes.data;
    const reviewed: any = version?.reviewed_profile || {};
    const experience = expRes.data || [];
    const education = eduRes.data || [];
    const skills = skillsRes.data || [];
    const behavioralResult = behavioralResultRes.data as any;
    const quizGrading = gradeQuiz(claimed.technical_quiz);
    const selfAssessment = claimed.self_assessment || {};
    const interests = claimed.interests || {};
    const experienceConfirmation = claimed.experience_confirmation || {};
    const managerAssessment = claimed.manager_assessment || null;

    const roleScore = computeRoleScoreFromManager(managerAssessment);
    const consolidated = computeConsolidatedScore(quizGrading.practical_percent, quizGrading.situational_percent, roleScore.score);

    const scoring = {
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
    };

    const snapshot = {
      job_profile_version_id: claimed.job_profile_version_id,
      behavioral_attempt_id: claimed.behavioral_attempt_id,
      technical_quiz: claimed.technical_quiz,
      self_assessment: selfAssessment,
      experience_confirmation: experienceConfirmation,
      interests,
      manager_assessment: managerAssessment,
      scoring,
      candidate_experience_snapshot: experience,
      candidate_education_snapshot: education,
      candidate_skills_snapshot: skills,
      behavioral_result_snapshot: behavioralResult,
      snapshotted_at: new Date().toISOString(),
    };

    const managerSection = managerAssessment
      ? `AVALIAÇÃO DO GESTOR (observação real da rotina de trabalho — trate como evidência operacional, em geral mais forte que o questionário teórico quando houver conflito):
Período observado: ${managerAssessment.period_observed || "N/I"}
Responsabilidades esperadas: ${managerAssessment.expected_responsibilities || "N/I"}
Pontos fortes relatados: ${managerAssessment.strengths || "N/I"}
Dificuldades relatadas: ${managerAssessment.difficulties || "N/I"}
Exemplos concretos: ${managerAssessment.concrete_examples || "N/I"}
Feedbacks/treinamentos já realizados: ${managerAssessment.feedback_given || "N/I"}
Evolução observada: ${managerAssessment.observed_evolution || "N/I"}
Métricas/indicadores operacionais informados: ${JSON.stringify(managerAssessment.metrics || {})}
Contexto (origem/qualidade dos leads, tempo na função, oportunidades disponíveis): ${JSON.stringify(managerAssessment.context || {})}
Nota geral atribuída pelo gestor (0-100): ${managerAssessment.overall_rating ?? "não informada"}
Registrado por: ${managerAssessment.recorded_by_name || "N/I"} em ${managerAssessment.recorded_at || "N/I"}`
      : `AVALIAÇÃO DO GESTOR: ainda não registrada. Trate o desempenho real no cargo como "não avaliado" — NÃO infira desempenho operacional a partir do questionário teórico.`;

    const prompt = `Você vai analisar a avaliação de um colaborador ATUAL de uma empresa, comparando com o perfil de referência do cargo que ele ocupa, para apoiar RH/gestor com uma recomendação sobre permanência, desenvolvimento ou exploração de outra função.

CARGO ATUAL AVALIADO: ${version?.role_title_input || "N/D"}
Objetivo do cargo: ${reviewed.objective || "N/D"}
Responsabilidades esperadas: ${(reviewed.responsibilities || []).join("; ") || "N/D"}
Hard skills esperadas: ${(reviewed.hard_skills || []).map((s: any) => `${s.name} (${s.importance})`).join("; ") || "N/D"}
Soft skills esperadas: ${(reviewed.soft_skills || []).map((s: any) => `${s.name} (${s.importance})`).join("; ") || "N/D"}

COLABORADOR: ${member?.full_name || "N/I"} | Setor: ${member?.sector || "N/I"}

EXPERIÊNCIA (banco de perfil, reaproveitada e confirmada pelo colaborador):
${experience.map((e: any) => `${e.title} @ ${e.company_name}${e.is_current ? " (atual)" : ""}`).join("; ") || "Nenhuma registrada"}
Formação: ${education.map((e: any) => `${e.degree} - ${e.institution}`).join("; ") || "Nenhuma"}
Confirmação/observações do colaborador sobre a experiência: ${JSON.stringify(experienceConfirmation)}

AUTOAVALIAÇÃO DE COMPETÊNCIAS (autodeclaração do colaborador — NUNCA trate como competência demonstrada, só como autodeclaração):
${JSON.stringify(selfAssessment)}

QUESTIONÁRIO TÉCNICO E SITUACIONAL — ATENÇÃO: isto mede CONHECIMENTO TEÓRICO sobre o que é a resposta "certa" em alternativas de múltipla escolha, NÃO mede execução real no trabalho. Um acerto alto aqui significa apenas que a pessoa reconhece a resposta esperada quando apresentada entre 4 opções — isso NUNCA deve ser descrito como competência "demonstrada" na prática.
${quizGrading.details.map((d: any) => `[${d.type}] ${d.competency}: ${d.answered ? (d.type === "practical" ? (d.is_correct ? "correta" : "incorreta") : `score ${d.score}/100`) : "não respondida"}`).join("\n")}
Score A (conhecimento técnico, objetivo): ${quizGrading.practical_percent ?? "N/D"}% (${quizGrading.practical_correct}/${quizGrading.practical_total} questões)
Score B (aplicação prática/situacional, por critério de pesos): ${quizGrading.situational_percent ?? "N/D"}% (${quizGrading.situational_total} questões)
Total de questões por competência é tipicamente baixo (1-2) — NÃO generalize uma conclusão ampla de competência a partir de 1-2 questões; diga explicitamente quando a amostra for pequena.

${managerSection}

AVALIAÇÃO COMPORTAMENTAL (instrumento próprio da empresa, inspirado em DISC — índices 0-100, dimensões independentes, não há "perfil predominante". Serve para orientar HIPÓTESES de preferência comportamental e perguntas de entrevista, nunca para inferir competência técnica ou desempenho):
${behavioralResult ? `D=${behavioralResult.index_d} I=${behavioralResult.index_i} S=${behavioralResult.index_s} C=${behavioralResult.index_c}` : "Não disponível (instrumento não publicado ou avaliação não realizada) — trate como 'não avaliado'"}

INTERESSES PROFISSIONAIS (relato do colaborador):
${JSON.stringify(interests)}

SCORES JÁ CALCULADOS PELO SISTEMA (use-os, não recalcule por conta própria):
${JSON.stringify(scoring)}

REGRAS CRÍTICAS (violá-las é um erro grave):
1. Toda conclusão relevante deve indicar sua base: "autodeclaracao", "experiencia_informada", "questoes_praticas" (teórico), "situacoes_trabalho" (situacional teórico), "avaliacao_gestor" (evidência operacional real), "avaliacao_comportamental", ou "nao_avaliado".
2. NUNCA descreva acerto no questionário teórico como competência "demonstrada" na prática. "demonstrado" só pode ser usado quando a base for "avaliacao_gestor" (execução real observada) — para evidência só do questionário, use "parcial" (conhecimento teórico, execução não verificada) e deixe isso explícito na nota.
3. Se a avaliação do gestor relatar desempenho insatisfatório, isso DEVE pesar mais na recomendação do que um bom resultado teórico — explique essa divergência explicitamente no resumo executivo (summary_exec) e na justificativa da recomendação. NUNCA recomende permanência simples ("permanencia") quando houver relato negativo do gestor sem plano de desenvolvimento — use "permanencia_com_plano" ou, se a lacuna for grave, "explorar_outra_funcao".
4. NÃO invente percentuais de compatibilidade ou confiança que não vieram dos dados fornecidos.
5. Poucas questões (1-2) por competência NUNCA sustentam uma conclusão ampla — mencione isso em evidence_limitations quando aplicável.
6. Cargos alternativos sugeridos pela IA devem ser identificados como "source": "ia" (nunca como vaga disponível).
7. Liste contradições explícitas entre fontes (teste vs. autoavaliação vs. gestor vs. métricas) no campo "contradictions".
8. Liste o que ainda precisa ser verificado no campo "pending_verification".
9. Gere no máximo 3 cargos alternativos, e APENAS quando houver fundamento nos dados — interesse declarado pelo colaborador em outra área deve ser tratado como interesse profissional, não como evidência de aptidão.

Retorne via tool calling.`;

    const tools = [{
      type: "function",
      function: {
        name: "team_evaluation_analysis",
        description: "Análise crítica e comparativa do colaborador frente ao cargo atual",
        parameters: {
          type: "object",
          properties: {
            summary_exec: { type: "string" },
            adherence_current_role: { type: "string" },
            hard_skills_assessment: {
              type: "array",
              items: { type: "object", properties: { name: { type: "string" }, evidence_level: { type: "string", enum: ["demonstrado", "parcial", "nao_avaliado"] }, basis: { type: "string" }, note: { type: "string" } }, required: ["name", "evidence_level", "basis", "note"] },
            },
            soft_skills_assessment: {
              type: "array",
              items: { type: "object", properties: { name: { type: "string" }, evidence_level: { type: "string", enum: ["demonstrado", "parcial", "nao_avaliado"] }, basis: { type: "string" }, note: { type: "string" } }, required: ["name", "evidence_level", "basis", "note"] },
            },
            behavioral_notes: { type: "string" },
            interests_notes: { type: "string" },
            strengths: { type: "array", items: { type: "string" } },
            development_needs: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  area: { type: "string" },
                  evidence: { type: "string" },
                  possible_impact: { type: "string" },
                  development_action: { type: "string" },
                  how_to_verify_progress: { type: "string" },
                },
                required: ["area", "evidence", "possible_impact", "development_action", "how_to_verify_progress"],
              },
            },
            contradictions: { type: "array", items: { type: "string" } },
            evidence_limitations: { type: "array", items: { type: "string" } },
            pending_verification: { type: "array", items: { type: "string" } },
            validation_questions: { type: "array", items: { type: "string" } },
            recommendation: { type: "string", enum: ["permanencia", "permanencia_com_plano", "explorar_outra_funcao", "evidencia_insuficiente"] },
            recommendation_justification: { type: "string" },
            alternative_roles: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  source: { type: "string", enum: ["ia"] },
                  required_competencies: { type: "array", items: { type: "string" } },
                  core_activities: { type: "array", items: { type: "string" } },
                  reasons: { type: "string" },
                  evidence: { type: "array", items: { type: "string" } },
                  transferable_skills: { type: "array", items: { type: "string" } },
                  gaps: { type: "array", items: { type: "string" } },
                  next_steps: { type: "array", items: { type: "string" } },
                },
                required: ["name", "source", "required_competencies", "core_activities", "reasons", "evidence", "transferable_skills", "gaps", "next_steps"],
              },
            },
          },
          required: ["summary_exec", "adherence_current_role", "hard_skills_assessment", "soft_skills_assessment", "behavioral_notes", "interests_notes", "strengths", "development_needs", "contradictions", "evidence_limitations", "pending_verification", "validation_questions", "recommendation", "recommendation_justification", "alternative_roles"],
          additionalProperties: false,
        },
      },
    }];

    const analysis = await callAI(
      "Você é um analista de RH crítico e rigoroso. Nunca converte acerto em questionário teórico em competência demonstrada na prática. Dá peso maior à observação real do gestor do que a respostas de múltipla escolha. Sempre explicita a base de cada conclusão e assume lacunas de evidência explicitamente em vez de inventar certeza.",
      prompt, tools, { type: "function", function: { name: "team_evaluation_analysis" } },
    );

    if (!analysis) {
      await supabase.from("team_test_participations").update({
        status: "analysis_failed",
        analysis_error: "Serviço de IA temporariamente indisponível. Reprocesse quando disponível — as respostas já salvas serão reutilizadas.",
        analysis_locked_at: null,
      }).eq("id", participation_id);

      return new Response(JSON.stringify({ error: "AI_SERVICE_UNAVAILABLE" }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const newVersion = (claimed.report_version || 0) + 1;
    const report = {
      ...analysis,
      scoring,
      quiz_scores: { practical_percent: quizGrading.practical_percent, situational_percent: quizGrading.situational_percent, details: quizGrading.details },
      behavioral_indices: behavioralResult
        ? { index_d: behavioralResult.index_d, index_i: behavioralResult.index_i, index_s: behavioralResult.index_s, index_c: behavioralResult.index_c }
        : null,
      manager_assessment_used: !!managerAssessment,
      member_full_name: member?.full_name,
      role_title_evaluated: version?.role_title_input,
      report_version: newVersion,
      generated_at: new Date().toISOString(),
    };

    // Preserva a versão anterior no histórico antes de sobrescrever (reanálise).
    const existingHistory = Array.isArray(claimed.report_history) ? claimed.report_history : [];
    const newHistory = claimed.report && claimed.report_version > 0
      ? [...existingHistory, {
          version: claimed.report_version,
          report: claimed.report,
          report_input_snapshot: claimed.report_input_snapshot,
          generated_at: claimed.report_generated_at,
          trigger_reason: force ? "reanalysis" : "initial",
        }]
      : existingHistory;

    await supabase.from("team_test_participations").update({
      status: "report_ready",
      report,
      report_version: newVersion,
      report_history: newHistory,
      report_generated_at: new Date().toISOString(),
      report_input_snapshot: snapshot,
      analysis_error: null,
      analysis_locked_at: null,
    }).eq("id", participation_id);

    return new Response(JSON.stringify({ success: true, report }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-team-evaluation error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
