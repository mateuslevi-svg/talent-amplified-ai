import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Pesos por importância do requisito — mesmo princípio dos scores de
// avaliação (pesos explícitos, versionados), aplicado à cobertura de
// competências de uma comparação de cargo.
const COMPARISON_WEIGHTS_V1 = {
  version: 1,
  essencial: 2,
  desejavel: 1,
  match_level_value: { evidenciada: 100, parcial: 60, autodeclarada: 40, lacuna: 0 },
  note: "Pesos iniciais (versão 1): requisitos essenciais pesam o dobro dos desejáveis na aderência e na cobertura. Competências 'não avaliadas' não entram no cálculo de aderência, só reduzem a cobertura.",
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

function computeAdherenceAndCoverage(crosswalk: any[]) {
  const weightOf = (importance: string) => (importance === "essencial" ? COMPARISON_WEIGHTS_V1.essencial : COMPARISON_WEIGHTS_V1.desejavel);
  const totalWeight = crosswalk.reduce((s, c) => s + weightOf(c.importance), 0);
  const evaluated = crosswalk.filter((c) => c.match_level !== "nao_avaliado");
  const evaluatedWeight = evaluated.reduce((s, c) => s + weightOf(c.importance), 0);

  const coverage = totalWeight > 0 ? evaluatedWeight / totalWeight : 0;

  let adherence: number | null = null;
  if (evaluatedWeight > 0) {
    const sum = evaluated.reduce((s, c) => {
      const val = (COMPARISON_WEIGHTS_V1.match_level_value as any)[c.match_level] ?? 0;
      return s + val * weightOf(c.importance);
    }, 0);
    adherence = sum / evaluatedWeight;
  }

  const essentials = crosswalk.filter((c) => c.importance === "essencial");
  const essentialEvaluated = essentials.filter((c) => c.match_level !== "nao_avaliado").length;
  const essentialGaps = essentials.filter((c) => c.match_level === "lacuna" || c.match_level === "nao_avaliado").map((c) => c.requirement);

  return {
    adherence_score: adherence,
    coverage,
    essential_total: essentials.length,
    essential_evaluated: essentialEvaluated,
    essential_gaps: essentialGaps,
    weights: COMPARISON_WEIGHTS_V1,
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

    const { comparison_id } = await req.json();
    if (!comparison_id) throw new Error("comparison_id is required");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: comparison, error: compError } = await supabase.from("team_role_comparisons").select("*").eq("id", comparison_id).single();
    if (compError || !comparison) throw new Error("Comparison not found");

    // Only company staff (RH/gestor) uses this tool — never the collaborator.
    const { data: profile } = await userClient.from("profiles").select("company_id").eq("id", user.id).single();
    if (!profile?.company_id || profile.company_id !== comparison.company_id) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!comparison.job_profile_version_id) {
      return new Response(JSON.stringify({ error: "profile_not_approved" }), {
        status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Atomic claim to avoid duplicate concurrent processing / overwritten results.
    const { data: claimed, error: claimError } = await supabase
      .from("team_role_comparisons")
      .update({ status: "analyzing", analysis_locked_at: new Date().toISOString(), analysis_error: null })
      .eq("id", comparison_id)
      .in("status", ["profile_ready", "calculated", "analysis_failed"])
      .select()
      .maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) {
      return new Response(JSON.stringify({ error: "not_ready_or_already_running", status: comparison.status }), {
        status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [participationRes, profileVersionRes, expRes, eduRes, skillsRes] = await Promise.all([
      supabase.from("team_test_participations").select("*").eq("id", claimed.participation_id).single(),
      supabase.from("team_job_profile_versions").select("role_title_input, reviewed_profile").eq("id", claimed.job_profile_version_id).single(),
      Promise.resolve(null as any),
      Promise.resolve(null as any),
      Promise.resolve(null as any),
    ]);

    const participation = participationRes.data;
    if (!participation) throw new Error("Participation not found");

    const [currentProfileRes, candidateExpRes, candidateEduRes, candidateSkillsRes, behavioralResultRes] = await Promise.all([
      supabase.from("team_job_profile_versions").select("role_title_input, reviewed_profile").eq("id", participation.job_profile_version_id).single(),
      supabase.from("candidate_experience").select("title, company_name, description, start_date, end_date, is_current").eq("user_id", participation.collaborator_user_id),
      supabase.from("candidate_education").select("degree, institution, field_of_study").eq("user_id", participation.collaborator_user_id),
      supabase.from("candidate_skills").select("skill_name, proficiency_level").eq("user_id", participation.collaborator_user_id),
      participation.behavioral_attempt_id
        ? supabase.from("behavioral_assessment_results").select("index_d, index_i, index_s, index_c").eq("attempt_id", participation.behavioral_attempt_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const targetProfile: any = profileVersionRes.data?.reviewed_profile || {};
    const targetCompetencies = [
      ...(targetProfile.hard_skills || []).map((s: any) => ({ ...s, kind: "hard" })),
      ...(targetProfile.soft_skills || []).map((s: any) => ({ ...s, kind: "soft" })),
    ];

    const currentProfile: any = currentProfileRes.data?.reviewed_profile || {};
    const behavioralResult = behavioralResultRes.data as any;

    const experience = candidateExpRes.data || [];
    const education = candidateEduRes.data || [];
    const skills = candidateSkillsRes.data || [];
    const selfAssessment = participation.self_assessment || {};
    const interests = participation.interests || {};
    const managerAssessment = participation.manager_assessment || null;
    const technicalQuiz = participation.technical_quiz || {};

    const prompt = `Você vai comparar um colaborador ATUAL de uma empresa (avaliado originalmente para o cargo "${currentProfileRes.data?.role_title_input || "N/D"}") com um cargo DIFERENTE e desejado pelo gestor: "${claimed.compared_role_title}"${claimed.segment ? ` (segmento: ${claimed.segment})` : ""}${claimed.seniority ? ` (senioridade: ${claimed.seniority})` : ""}.

REGRA MAIS IMPORTANTE: evidências do cargo ATUAL só valem para o cargo COMPARADO quando forem de fato pertinentes. Uma nota técnica sobre o cargo atual (ex.: SDR) NÃO pode virar automaticamente uma nota técnica do cargo comparado (ex.: Social Media) — avalie item a item se aquela evidência realmente diz algo sobre a competência do NOVO cargo.

PERFIL DE REFERÊNCIA DO CARGO COMPARADO (aprovado pelo gestor):
Objetivo: ${targetProfile.objective || "N/D"}
Responsabilidades: ${(targetProfile.responsibilities || []).join("; ") || "N/D"}
Competências (com critério observável):
${targetCompetencies.map((c: any) => `- [${c.importance}] ${c.name}: ${c.observable_criterion || "N/D"}`).join("\n")}

EVIDÊNCIAS DISPONÍVEIS DO COLABORADOR:

1) Questionário técnico/situacional respondido para o cargo ATUAL (só use se algum item for genuinamente transferível para o cargo comparado — explique por quê):
${JSON.stringify((technicalQuiz.questions || []).map((q: any) => ({ competency: q.competency, type: q.type, text: q.text, correct: technicalQuiz.answers?.[q.id] === q.correct_answer })))}

2) Autoavaliação de competências (autodeclaração, cargo atual): ${JSON.stringify(selfAssessment)}

3) Experiência profissional: ${experience.map((e: any) => `${e.title} @ ${e.company_name}`).join("; ") || "Nenhuma"}
Formação: ${education.map((e: any) => `${e.degree} - ${e.institution}`).join("; ") || "Nenhuma"}
Habilidades cadastradas no perfil: ${skills.map((s: any) => s.skill_name).join(", ") || "Nenhuma"}

4) Avaliação comportamental (índices D/I/S/C, 0-100, hipótese de preferência — nunca competência técnica): ${behavioralResult ? `D=${behavioralResult.index_d} I=${behavioralResult.index_i} S=${behavioralResult.index_s} C=${behavioralResult.index_c}` : "Não disponível"}

5) Interesses profissionais declarados: ${JSON.stringify(interests)}

6) Avaliação do gestor sobre o desempenho no cargo ATUAL (evidência operacional, pode ou não ser pertinente ao cargo comparado):
${managerAssessment ? JSON.stringify(managerAssessment) : "Não registrada"}

TAREFA: para CADA competência do cargo comparado listada acima, produza uma linha de cruzamento com:
- requirement: o nome da competência
- importance: "essencial" ou "desejavel" (copie do perfil)
- evidence_found: o que foi encontrado nas evidências acima (ou "" se nada pertinente)
- evidence_origin: uma das opções: "questoes_praticas", "autoavaliacao", "experiencia_informada", "avaliacao_gestor", "avaliacao_comportamental", "interesse_declarado", "nao_avaliado"
- match_level: "evidenciada" (execução real observada e pertinente), "parcial" (indício teórico/parcial pertinente), "autodeclarada" (só autoavaliação, sem confirmação), "lacuna" (evidência mostra ausência/dificuldade pertinente ao requisito), ou "nao_avaliado" (nenhuma evidência pertinente disponível — NÃO é o mesmo que lacuna, e não deve ser tratado como deficiência)
- gap_or_missing: o que falta para avaliar com confiança, se houver
- justification: por que você classificou assim, citando a evidência específica

REGRAS:
1. Seja rigoroso sobre pertinência — não force uma evidência do cargo atual a "servir" para o cargo novo.
2. "nao_avaliado" é o padrão quando não há nada genuinamente pertinente — não invente.
3. Interesse declarado em uma função é "interesse_declarado", nunca evidência de competência.
4. Preferência comportamental nunca justifica "evidenciada" ou "lacuna" de uma hard skill.
5. Além do cruzamento, produza um resumo executivo da comparação, atividades do cargo comparado com suporte nas evidências, atividades que exigem desenvolvimento, atividades que exigem avaliação adicional, e próximos passos concretos para o gestor verificar a possibilidade.

Retorne via tool calling.`;

    const tools = [{
      type: "function",
      function: {
        name: "role_comparison_crosswalk",
        description: "Cruzamento de competências entre o colaborador e o cargo comparado",
        parameters: {
          type: "object",
          properties: {
            summary: { type: "string" },
            crosswalk: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  requirement: { type: "string" },
                  importance: { type: "string", enum: ["essencial", "desejavel"] },
                  evidence_found: { type: "string" },
                  evidence_origin: { type: "string", enum: ["questoes_praticas", "autoavaliacao", "experiencia_informada", "avaliacao_gestor", "avaliacao_comportamental", "interesse_declarado", "nao_avaliado"] },
                  match_level: { type: "string", enum: ["evidenciada", "parcial", "autodeclarada", "lacuna", "nao_avaliado"] },
                  gap_or_missing: { type: "string" },
                  justification: { type: "string" },
                },
                required: ["requirement", "importance", "evidence_found", "evidence_origin", "match_level", "gap_or_missing", "justification"],
              },
            },
            transferable_skills: { type: "array", items: { type: "string" } },
            unique_requirements: { type: "array", items: { type: "string" } },
            activities_supported: { type: "array", items: { type: "string" } },
            activities_needing_development: { type: "array", items: { type: "string" } },
            activities_needing_further_assessment: { type: "array", items: { type: "string" } },
            next_steps: { type: "array", items: { type: "string" } },
          },
          required: ["summary", "crosswalk", "transferable_skills", "unique_requirements", "activities_supported", "activities_needing_development", "activities_needing_further_assessment", "next_steps"],
          additionalProperties: false,
        },
      },
    }];

    const aiResult = await callAI(
      "Você é um analista de RH rigoroso que compara colaboradores com cargos diferentes do atual. Nunca reaproveita evidências de um cargo para outro sem justificar a pertinência. Trata interesse declarado e preferência comportamental como complementares, nunca como prova de competência técnica.",
      prompt, tools, { type: "function", function: { name: "role_comparison_crosswalk" } },
    );

    if (!aiResult) {
      await supabase.from("team_role_comparisons").update({
        status: "analysis_failed",
        analysis_error: "Serviço de IA temporariamente indisponível. Tente novamente — nada foi perdido.",
        analysis_locked_at: null,
      }).eq("id", comparison_id);
      return new Response(JSON.stringify({ error: "AI_SERVICE_UNAVAILABLE" }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const scoring = computeAdherenceAndCoverage(aiResult.crosswalk);
    const hasAnyEvidence = aiResult.crosswalk.some((c: any) => c.match_level !== "nao_avaliado");

    const newVersion = (claimed.comparison_version || 0) + 1;
    const result = {
      ...aiResult,
      scoring: hasAnyEvidence ? scoring : { ...scoring, adherence_score: null, note: "Sem base para calcular — nenhuma evidência pertinente encontrada para as competências deste cargo. Gere uma avaliação complementar." },
      current_role_title: currentProfileRes.data?.role_title_input || null,
      compared_role_title: claimed.compared_role_title,
      behavioral_indices: behavioralResult
        ? { index_d: behavioralResult.index_d, index_i: behavioralResult.index_i, index_s: behavioralResult.index_s, index_c: behavioralResult.index_c }
        : null,
      comparison_version: newVersion,
      generated_at: new Date().toISOString(),
    };

    const existingHistory = Array.isArray(claimed.comparison_history) ? claimed.comparison_history : [];
    const newHistory = claimed.comparison_result && claimed.comparison_version > 0
      ? [...existingHistory, { version: claimed.comparison_version, result: claimed.comparison_result, generated_at: claimed.comparison_result?.generated_at }]
      : existingHistory;

    await supabase.from("team_role_comparisons").update({
      status: hasAnyEvidence ? "calculated" : "analysis_failed",
      analysis_error: hasAnyEvidence ? null : "Sem base para calcular — gere uma avaliação complementar.",
      comparison_result: result,
      comparison_version: newVersion,
      comparison_history: newHistory,
      analysis_locked_at: null,
    }).eq("id", comparison_id);

    return new Response(JSON.stringify({ success: true, result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("compare-team-role error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
