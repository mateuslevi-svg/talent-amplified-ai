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

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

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

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000); // 45s timeout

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

    clearTimeout(timeout);

    if (!response.ok) {
      const errText = await response.text();
      console.error("OpenAI API error:", response.status, errText);

      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições da API OpenAI excedido. Tente novamente." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402 || response.status === 403) {
        return new Response(JSON.stringify({ error: "Créditos/acesso insuficientes na API OpenAI." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call in AI response");

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify({ success: true, questions: result.questions }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") {
      console.error("OpenAI API timeout");
      return new Response(JSON.stringify({ error: "Timeout na geração de perguntas. Tente novamente." }), {
        status: 504, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    console.error("generate-assessment error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
