import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function callAI(systemPrompt: string, userPrompt: string, tools: any[], toolChoice: any, timeoutMs = 30000): Promise<any | null> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools,
        tool_choice: toolChoice,
      }),
    });

    clearTimeout(timeout);
    if (!response.ok) {
      const errText = await response.text();
      console.error("AI Gateway error:", response.status, errText);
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

    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { application_id } = await req.json();
    if (!application_id) throw new Error("application_id is required");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: app, error: appError } = await supabase
      .from("applications")
      .select("evaluation_data, job_id, candidate_id, jobs(title, area, experience_level)")
      .eq("id", application_id)
      .single();

    if (appError || !app) throw new Error("Application not found");

    const evalData = (app as any).evaluation_data;
    if (!evalData || !evalData.questions) throw new Error("No evaluation data found");

    const job = (app as any).jobs;
    const questions = evalData.questions;
    const answers = evalData.answers || {};

    // Calculate scores locally
    let practicalCorrect = 0, practicalTotal = 0, behavioralScore = 0, behavioralTotal = 0;

    const questionDetails = questions.map((q: any) => {
      const userAnswer = answers[q.id];
      const detail: any = { id: q.id, text: q.text, type: q.type, options: q.options, user_answer: userAnswer || null, answered: !!userAnswer };

      if (q.type === "practical") {
        practicalTotal++;
        detail.correct_answer = q.correct_answer;
        detail.is_correct = userAnswer === q.correct_answer;
        if (detail.is_correct) practicalCorrect++;
      } else {
        behavioralTotal++;
        const weights = q.answer_weights || {};
        const score = userAnswer ? (weights[userAnswer] || 0) : 0;
        detail.answer_score = score;
        behavioralScore += score;
      }
      return detail;
    });

    const practicalPercent = practicalTotal > 0 ? Math.round((practicalCorrect / practicalTotal) * 100) : 0;
    const behavioralPercent = behavioralTotal > 0 ? Math.round(behavioralScore / behavioralTotal) : 0;
    const answeredCount = Object.keys(answers).length;
    const timeUsed = evalData.time_used_seconds || 60;
    const pressureScore = answeredCount >= 8 ? Math.min(100, Math.round((answeredCount / 10) * 100 * (timeUsed <= 55 ? 1 : 0.9))) : Math.round((answeredCount / 10) * 80);
    const totalScore = Math.round(behavioralPercent * 0.4 + practicalPercent * 0.4 + pressureScore * 0.2);

    // AI qualitative analysis (non-blocking)
    const prompt = `Analise as respostas de um candidato à vaga "${job.title}" (área: ${job.area || "geral"}, nível: ${job.experience_level || "pleno"}).

RESULTADO:
- Perguntas respondidas: ${answeredCount}/10
- Tempo: ${timeUsed}s de 60s
- Score comportamental: ${behavioralPercent}%
- Score prático: ${practicalPercent}%
- Score pressão: ${pressureScore}%

DETALHES:
${questionDetails.map((q: any) => {
  const opt = q.options?.find((o: any) => o.value === q.user_answer);
  let d = `Q${q.id} (${q.type}): "${q.text}" → ${opt ? opt.label : "Não respondida"}`;
  if (q.type === "practical") d += ` [${q.is_correct ? "✓" : "✗"}]`;
  if (q.type === "behavioral") d += ` [${q.answer_score}/100]`;
  return d;
}).join("\n")}

Retorne análise via tool calling.`;

    const aiAnalysis = await callAI(
      "Você é um analista de RH. Analise respostas de avaliação e gere insights específicos e acionáveis.",
      prompt,
      [{
        type: "function",
        function: {
          name: "assessment_analysis",
          description: "Análise da avaliação do candidato",
          parameters: {
            type: "object",
            properties: {
              summary: { type: "string" },
              strengths: { type: "array", items: { type: "string" } },
              weaknesses: { type: "array", items: { type: "string" } },
              recommendation: { type: "string", enum: ["forte_para_entrevista", "bom_potencial", "perfil_promissor", "baixa_aderencia"] },
              recommendation_text: { type: "string" },
            },
            required: ["summary", "strengths", "weaknesses", "recommendation", "recommendation_text"],
            additionalProperties: false,
          },
        },
      }],
      { type: "function", function: { name: "assessment_analysis" } },
    );

    const finalEvalData = {
      ...evalData,
      question_details: questionDetails,
      scores: { total: totalScore, behavioral: behavioralPercent, practical: practicalPercent, pressure: pressureScore },
      practical_correct: practicalCorrect,
      practical_total: practicalTotal,
      ai_analysis: aiAnalysis, // null if AI failed — scores still saved
      analyzed_at: new Date().toISOString(),
    };

    const { error: updateError } = await supabase
      .from("applications")
      .update({ evaluation_data: finalEvalData, updated_at: new Date().toISOString() })
      .eq("id", application_id);

    if (updateError) throw updateError;

    return new Response(JSON.stringify({ success: true, evaluation: finalEvalData }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-assessment error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
