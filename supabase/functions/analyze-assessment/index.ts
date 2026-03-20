import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { application_id } = await req.json();
    if (!application_id) throw new Error("application_id is required");

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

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

    // Calculate basic scores
    let practicalCorrect = 0;
    let practicalTotal = 0;
    let behavioralScore = 0;
    let behavioralTotal = 0;

    const questionDetails = questions.map((q: any) => {
      const userAnswer = answers[q.id];
      const detail: any = {
        id: q.id,
        text: q.text,
        type: q.type,
        options: q.options,
        user_answer: userAnswer || null,
        answered: !!userAnswer,
      };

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

    // AI analysis of the responses
    const prompt = `Analise as respostas de um candidato à vaga "${job.title}" (área: ${job.area || "geral"}, nível: ${job.experience_level || "pleno"}).

RESULTADO:
- Perguntas respondidas: ${answeredCount}/10
- Tempo usado: ${timeUsed}s de 60s
- Status: ${evalData.status === "timeout" ? "Tempo esgotado" : "Finalizado"}
- Score comportamental: ${behavioralPercent}%
- Score prático: ${practicalPercent}%
- Score pressão: ${pressureScore}%

DETALHES DAS RESPOSTAS:
${questionDetails.map((q: any) => {
  const selectedOpt = q.options?.find((o: any) => o.value === q.user_answer);
  let detail = `Q${q.id} (${q.type}): "${q.text}"`;
  detail += `\n  Resposta: ${selectedOpt ? selectedOpt.label : "Não respondida"}`;
  if (q.type === "practical") detail += `\n  ${q.is_correct ? "✓ Correta" : "✗ Incorreta"}`;
  if (q.type === "behavioral") detail += `\n  Score: ${q.answer_score}/100`;
  return detail;
}).join("\n\n")}

Retorne uma análise via tool calling.`;

    let aiAnalysis = null;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout

      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [
            { role: "system", content: "Você é um analista de RH enterprise. Analise respostas de avaliação e gere insights específicos e acionáveis. Seja objetivo." },
            { role: "user", content: prompt },
          ],
          tools: [{
            type: "function",
            function: {
              name: "assessment_analysis",
              description: "Análise da avaliação rápida do candidato",
              parameters: {
                type: "object",
                properties: {
                  summary: { type: "string", description: "Resumo de 2-3 frases sobre o desempenho" },
                  strengths: { type: "array", items: { type: "string" }, description: "2-4 pontos fortes" },
                  weaknesses: { type: "array", items: { type: "string" }, description: "2-4 pontos de atenção" },
                  recommendation: {
                    type: "string",
                    enum: ["forte_para_entrevista", "bom_potencial", "perfil_promissor", "baixa_aderencia"],
                  },
                  recommendation_text: { type: "string", description: "Texto da recomendação em 1 frase" },
                },
                required: ["summary", "strengths", "weaknesses", "recommendation", "recommendation_text"],
                additionalProperties: false,
              },
            },
          }],
          tool_choice: { type: "function", function: { name: "assessment_analysis" } },
        }),
      });

      clearTimeout(timeout);

      if (response.ok) {
        const aiData = await response.json();
        const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
        if (toolCall) {
          aiAnalysis = JSON.parse(toolCall.function.arguments);
        }
      } else {
        console.error("OpenAI API error in assessment analysis:", response.status);
      }
    } catch (aiError) {
      console.error("AI analysis failed (non-blocking):", aiError);
      // Continue without AI analysis — scores are still saved
    }

    // Build final evaluation data
    const finalEvalData = {
      ...evalData,
      question_details: questionDetails,
      scores: {
        total: totalScore,
        behavioral: behavioralPercent,
        practical: practicalPercent,
        pressure: pressureScore,
      },
      practical_correct: practicalCorrect,
      practical_total: practicalTotal,
      ai_analysis: aiAnalysis,
      analyzed_at: new Date().toISOString(),
    };

    // Update application
    const { error: updateError } = await supabase
      .from("applications")
      .update({
        evaluation_data: finalEvalData,
        updated_at: new Date().toISOString(),
      })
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
