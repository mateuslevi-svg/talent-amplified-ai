import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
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
    const detail: any = { id: q.id, text: q.text, type: q.type, competency: q.competency, answered: !!userAnswer };
    if (q.type === "practical") {
      practicalTotal++;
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
    practical_percent: practicalTotal > 0 ? Math.round((practicalCorrect / practicalTotal) * 100) : null,
    situational_percent: behavioralTotal > 0 ? Math.round(behavioralScore / behavioralTotal) : null,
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

    const { participation_id } = await req.json();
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

    // Idempotent: already done, just return the stored report.
    if (evaluation.status === "report_ready") {
      return new Response(JSON.stringify({ success: true, already_done: true, report: evaluation.report }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Atomic claim to avoid concurrent duplicate analysis of the same evaluation.
    const { data: claimed, error: claimError } = await supabase
      .from("team_test_participations")
      .update({ status: "analyzing", analysis_locked_at: new Date().toISOString(), analysis_error: null })
      .eq("id", participation_id)
      .in("status", ["responses_completed", "analysis_failed"])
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

    const snapshot = {
      job_profile_version_id: claimed.job_profile_version_id,
      behavioral_attempt_id: claimed.behavioral_attempt_id,
      technical_quiz: claimed.technical_quiz,
      self_assessment: selfAssessment,
      experience_confirmation: experienceConfirmation,
      interests,
      candidate_experience_snapshot: experience,
      candidate_education_snapshot: education,
      candidate_skills_snapshot: skills,
      behavioral_result_snapshot: behavioralResult,
      snapshotted_at: new Date().toISOString(),
    };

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

AUTOAVALIAÇÃO DE COMPETÊNCIAS (autodeclaração do colaborador — trate como autodeclaração, não como evidência objetiva):
${JSON.stringify(selfAssessment)}

QUESTIONÁRIO TÉCNICO E SITUACIONAL (evidência de respostas a questões práticas/situações de trabalho):
${quizGrading.details.map((d: any) => `[${d.type}] ${d.competency}: ${d.answered ? (d.type === "practical" ? (d.is_correct ? "correta" : "incorreta") : `score ${d.score}/100`) : "não respondida"}`).join("\n")}
Percentual técnico (objetivo): ${quizGrading.practical_percent ?? "N/D"}% | Percentual situacional: ${quizGrading.situational_percent ?? "N/D"}%

AVALIAÇÃO COMPORTAMENTAL (instrumento próprio da empresa, inspirado em DISC — índices 0-100, dimensões independentes, não há "perfil predominante"):
${behavioralResult ? `D=${behavioralResult.index_d} I=${behavioralResult.index_i} S=${behavioralResult.index_s} C=${behavioralResult.index_c}` : "Não disponível (instrumento não publicado ou avaliação não realizada) — trate como 'não avaliado'"}

INTERESSES PROFISSIONAIS (relato do colaborador):
${JSON.stringify(interests)}

REGRAS CRÍTICAS:
1. Toda conclusão relevante deve indicar sua base: "autodeclaracao" (autoavaliação/relato), "experiencia_informada", "questoes_praticas", "situacoes_trabalho" (quiz situacional), "avaliacao_comportamental", ou "nao_avaliado" quando a evidência for insuficiente.
2. NÃO invente percentuais de compatibilidade ou confiança que não vieram dos dados fornecidos.
3. O resultado comportamental é uma hipótese para explorar na entrevista, nunca um veredito.
4. Cargos alternativos sugeridos pela IA devem ser identificados como "source": "ia" (nunca apresente como vaga disponível) — você pode sugerir pelo nome, sem exigir catálogo prévio da empresa.
5. A recomendação pode ser a permanência no próprio cargo atual quando fizer sentido.
6. Se a evidência disponível for insuficiente para concluir algo, diga isso explicitamente (não force uma conclusão).
7. Gere no máximo 3 cargos alternativos, e APENAS quando houver fundamento nos dados.

Retorne via tool calling.`;

    const tools = [{
      type: "function",
      function: {
        name: "team_evaluation_analysis",
        description: "Análise comparativa do colaborador frente ao cargo atual",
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
            development_needs: { type: "array", items: { type: "string" } },
            evidence_limitations: { type: "array", items: { type: "string" } },
            validation_questions: { type: "array", items: { type: "string" } },
            recommendation: { type: "string", enum: ["permanencia", "permanencia_com_plano", "explorar_outra_funcao", "evidencia_insuficiente"] },
            recommendation_justification: { type: "string" },
            alternative_roles: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  core_activities: { type: "array", items: { type: "string" } },
                  reasons: { type: "string" },
                  evidence: { type: "array", items: { type: "string" } },
                  transferable_skills: { type: "array", items: { type: "string" } },
                  gaps: { type: "array", items: { type: "string" } },
                  next_steps: { type: "array", items: { type: "string" } },
                },
                required: ["name", "core_activities", "reasons", "evidence", "transferable_skills", "gaps", "next_steps"],
              },
            },
          },
          required: ["summary_exec", "adherence_current_role", "hard_skills_assessment", "soft_skills_assessment", "behavioral_notes", "interests_notes", "strengths", "development_needs", "evidence_limitations", "validation_questions", "recommendation", "recommendation_justification", "alternative_roles"],
          additionalProperties: false,
        },
      },
    }];

    const analysis = await callAI(
      "Você é um analista de RH especializado em desenvolvimento de pessoas. Baseie toda conclusão nos dados fornecidos, sem inventar informações ou percentuais, e distinga claramente autodeclaração de evidência observada.",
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

    const report = {
      ...analysis,
      quiz_scores: { practical_percent: quizGrading.practical_percent, situational_percent: quizGrading.situational_percent, details: quizGrading.details },
      behavioral_indices: behavioralResult
        ? { index_d: behavioralResult.index_d, index_i: behavioralResult.index_i, index_s: behavioralResult.index_s, index_c: behavioralResult.index_c }
        : null,
      member_full_name: member?.full_name,
      role_title_evaluated: version?.role_title_input,
      generated_at: new Date().toISOString(),
    };

    await supabase.from("team_test_participations").update({
      status: "report_ready",
      report,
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
