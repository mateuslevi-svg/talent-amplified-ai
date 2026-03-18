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
    const { job_id } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: job, error: jobError } = await supabase
      .from("jobs")
      .select("title, area, description, requirements, responsibilities, skills, experience_level")
      .eq("id", job_id)
      .single();

    if (jobError || !job) throw new Error("Job not found");

    const prompt = `Gere exatamente 10 perguntas para uma avaliação rápida de candidatos para a vaga descrita abaixo.

VAGA:
- Título: ${job.title}
- Área: ${job.area || "Geral"}
- Nível: ${job.experience_level || "Não especificado"}
- Descrição: ${job.description || "Não disponível"}
- Requisitos: ${(job.requirements || []).join("; ") || "Não especificados"}
- Responsabilidades: ${(job.responsibilities || []).join("; ") || "Não especificadas"}
- Skills: ${(job.skills || []).join(", ") || "Não especificadas"}

REGRAS:
1. Gere EXATAMENTE 5 perguntas COMPORTAMENTAIS/SITUACIONAIS (type: "behavioral") e 5 perguntas PRÁTICAS/TÉCNICAS (type: "practical").
2. Cada pergunta deve ter 4 alternativas (a, b, c, d).
3. Para perguntas PRÁTICAS: indique a resposta correta em "correct_answer".
4. Para perguntas COMPORTAMENTAIS: atribua pesos de 0-100 em "answer_weights" para cada alternativa, onde 100 = melhor resposta e 0 = pior.
5. As perguntas devem ser ESPECÍFICAS para a vaga, NÃO genéricas.
6. As perguntas devem ser respondíveis em 6 segundos cada (candidato tem 1 minuto total).
7. Evite perguntas triviais ou óbvias.
8. Adapte a complexidade ao nível da vaga (${job.experience_level || "pleno"}).
9. Perguntas comportamentais devem simular cenários reais de trabalho na função.
10. Perguntas práticas devem testar conhecimento aplicado da área.

Retorne usando tool calling.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "Você é um especialista em avaliação de candidatos. Gere perguntas relevantes, específicas e práticas." },
          { role: "user", content: prompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "generate_quiz_questions",
              description: "Gera 10 perguntas para avaliação rápida de candidato",
              parameters: {
                type: "object",
                properties: {
                  questions: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "number", description: "ID da pergunta (1-10)" },
                        text: { type: "string", description: "Enunciado da pergunta" },
                        type: { type: "string", enum: ["behavioral", "practical"] },
                        options: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              label: { type: "string" },
                              value: { type: "string", enum: ["a", "b", "c", "d"] },
                            },
                            required: ["label", "value"],
                          },
                        },
                        correct_answer: { type: "string", description: "Resposta correta (a/b/c/d) para perguntas práticas" },
                        answer_weights: {
                          type: "object",
                          description: "Peso de cada alternativa (0-100) para perguntas comportamentais",
                          properties: {
                            a: { type: "number" },
                            b: { type: "number" },
                            c: { type: "number" },
                            d: { type: "number" },
                          },
                        },
                      },
                      required: ["id", "text", "type", "options"],
                    },
                  },
                },
                required: ["questions"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "generate_quiz_questions" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições excedido. Tente novamente." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos insuficientes." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error("AI gateway error");
    }

    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call in AI response");

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify({ success: true, questions: result.questions }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-assessment error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
