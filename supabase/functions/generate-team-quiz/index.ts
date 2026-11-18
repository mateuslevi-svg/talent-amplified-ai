import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function fallbackQuestions(roleTitle: string): any[] {
  return [
    { id: 1, text: `Descreva como você organiza suas prioridades em uma semana típica como ${roleTitle}.`, type: "behavioral", competency: "Organização", grading_criteria: "Resposta estruturada, cita critérios de priorização claros.", options: [{ label: "Priorizo por impacto e prazo, revisando ao longo da semana", value: "a" }, { label: "Sigo a ordem em que as tarefas chegam", value: "b" }, { label: "Faço o que é mais urgente no momento", value: "c" }, { label: "Dependo de orientação do gestor a cada tarefa", value: "d" }], answer_weights: { a: 100, b: 50, c: 70, d: 30 } },
    { id: 2, text: "Conte sobre uma situação de trabalho em que algo não saiu como planejado. Como você reagiu?", type: "behavioral", competency: "Resolução de problemas", grading_criteria: "Identifica causa, age com autonomia e comunica o ocorrido.", options: [{ label: "Identifiquei a causa, ajustei o plano e comuniquei os envolvidos", value: "a" }, { label: "Esperei orientação antes de agir", value: "b" }, { label: "Resolvi sozinho sem informar ninguém", value: "c" }, { label: "Ainda não enfrentei uma situação assim", value: "d" }], answer_weights: { a: 100, b: 50, c: 60, d: 20 } },
    { id: 3, text: "O que normalmente garante a qualidade de uma entrega na sua função?", type: "practical", competency: "Qualidade técnica", grading_criteria: "Reconhece revisão/validação como parte do processo.", options: [{ label: "Seguir os critérios combinados e revisar antes de entregar", value: "a" }, { label: "Entregar o mais rápido possível", value: "b" }, { label: "Confiar que vai dar certo", value: "c" }, { label: "Pedir para outra pessoa revisar sempre", value: "d" }], correct_answer: "a" },
    { id: 4, text: "Qual das opções abaixo melhor descreve uma boa comunicação de status de trabalho?", type: "practical", competency: "Comunicação", grading_criteria: "Reconhece comunicação proativa e clara.", options: [{ label: "Informar proativamente progresso, riscos e prazos", value: "a" }, { label: "Só informar quando perguntado", value: "b" }, { label: "Enviar apenas quando terminar tudo", value: "c" }, { label: "Deixar outra pessoa comunicar por você", value: "d" }], correct_answer: "a" },
  ];
}

async function callAI(systemPrompt: string, userPrompt: string, tools: any[], toolChoice: any, timeoutMs = 45000): Promise<any | null> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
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
      .from("team_test_participations")
      .select("id, company_id, collaborator_user_id, job_profile_version_id, technical_quiz")
      .eq("id", participation_id)
      .single();
    if (evalError || !evaluation) throw new Error("Evaluation not found");

    // Authorization: either the collaborator who owns this evaluation, or RH staff of the same company.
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

    const { data: profileVersion, error: pvError } = await supabase
      .from("team_job_profile_versions")
      .select("role_title_input, reviewed_profile")
      .eq("id", evaluation.job_profile_version_id)
      .single();
    if (pvError || !profileVersion) throw new Error("Job profile version not found");

    const reviewed: any = profileVersion.reviewed_profile || {};
    const hardSkills = (reviewed.hard_skills || []).map((s: any) => `${s.name} (${s.importance || "N/E"}): ${s.observable_criterion || ""}`).join("\n");
    const softSkills = (reviewed.soft_skills || []).map((s: any) => `${s.name} (${s.importance || "N/E"}): ${s.observable_criterion || ""}`).join("\n");
    const tools = (reviewed.tools_knowledge || []).join(", ");

    const prompt = `Gere um questionário técnico e situacional para avaliar um colaborador no cargo "${profileVersion.role_title_input}", com base no perfil de referência abaixo.

PERFIL APROVADO:
Objetivo do cargo: ${reviewed.objective || "N/D"}
Responsabilidades: ${(reviewed.responsibilities || []).join("; ") || "N/D"}
Hard skills (com critério observável):
${hardSkills || "Nenhuma listada"}
Soft skills (com critério observável):
${softSkills || "Nenhuma listada"}
Ferramentas/conhecimentos: ${tools || "N/D"}

REGRAS:
1. Gere EXATAMENTE 8 perguntas de múltipla escolha (4 alternativas a/b/c/d cada).
2. 5 perguntas "practical" (técnicas, objetivas, com "correct_answer").
3. 3 perguntas "behavioral" (situacionais, sem resposta certa única). OBRIGATÓRIO: cada uma deve trazer "answer_weights" com os quatro pesos NUMÉRICOS (a, b, c, d) de 0 a 100 — sem esse campo a questão é descartada. Cada pergunta "practical" deve trazer "correct_answer" ("a", "b", "c" ou "d").
4. Cada pergunta deve indicar em "competency" qual competência do perfil ela avalia (use o nome exato de uma hard ou soft skill listada, quando aplicável) e em "grading_criteria" o que diferencia uma resposta forte de uma fraca.
5. As perguntas devem ser específicas ao cargo e às atividades descritas, não genéricas.
6. Evite perguntas triviais ou com resposta óbvia.

Retorne via tool calling.`;

    const toolsSchema = [{
      type: "function",
      function: {
        name: "generate_team_quiz",
        description: "Gera questionário técnico/situacional para avaliação de colaborador",
        parameters: {
          type: "object",
          properties: {
            questions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "number" },
                  text: { type: "string" },
                  type: { type: "string", enum: ["behavioral", "practical"] },
                  competency: { type: "string" },
                  grading_criteria: { type: "string" },
                  options: { type: "array", items: { type: "object", properties: { label: { type: "string" }, value: { type: "string", enum: ["a", "b", "c", "d"] } }, required: ["label", "value"] } },
                  correct_answer: { type: "string" },
                  answer_weights: { type: "object", properties: { a: { type: "number" }, b: { type: "number" }, c: { type: "number" }, d: { type: "number" } } },
                },
                required: ["id", "text", "type", "competency", "grading_criteria", "options"],
              },
            },
          },
          required: ["questions"],
          additionalProperties: false,
        },
      },
    }];

    const result = await callAI(
      "Você é um especialista em avaliação técnica de colaboradores. Gere perguntas relevantes, específicas ao cargo e com critérios de correção claros.",
      prompt, toolsSchema, { type: "function", function: { name: "generate_team_quiz" } },
    );

    // Só aceita questões que o motor de correção consegue pontuar: técnica
    // precisa de gabarito entre as alternativas; situacional precisa de peso
    // numérico para TODAS as alternativas. Sem isso o score viraria 0
    // fabricado (ou ficaria impossível de calcular) depois da resposta.
    const isScorable = (q: any) => {
      const values = (q?.options || []).map((o: any) => o.value);
      if (values.length < 2) return false;
      if (q.type === "practical") return values.includes(q.correct_answer);
      return values.every((v: string) => typeof q.answer_weights?.[v] === "number");
    };
    const validQuestions = Array.isArray(result?.questions) ? result.questions.filter(isScorable) : [];
    const useAi = validQuestions.length >= 5 && validQuestions.some((q: any) => q.type !== "practical");
    const questions = useAi ? validQuestions : fallbackQuestions(profileVersion.role_title_input);
    const quizPayload = {
      questions,
      answers: evaluation.technical_quiz?.answers || {},
      generated_at: new Date().toISOString(),
      fallback: !useAi,
    };

    const { error: updateError } = await supabase
      .from("team_test_participations")
      .update({ technical_quiz: quizPayload, updated_at: new Date().toISOString() })
      .eq("id", participation_id);
    if (updateError) throw updateError;

    return new Response(JSON.stringify({ success: true, technical_quiz: quizPayload }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-team-quiz error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
