import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ═══════════════════════════════════════════════
// FALLBACK: Predefined questions when AI fails
// ═══════════════════════════════════════════════
function getFallbackQuestions(job: any): any[] {
  const title = job.title || "a vaga";
  const area = job.area || "Geral";
  return [
    { id: 1, text: `Descreva uma situação em que você precisou resolver um problema complexo na área de ${area}.`, type: "behavioral", options: [{ label: "Analisei o problema, identifiquei a causa raiz e implementei uma solução estruturada", value: "a" }, { label: "Pedi ajuda a um colega mais experiente", value: "b" }, { label: "Tentei várias abordagens até encontrar uma que funcionou", value: "c" }, { label: "Escalei para meu gestor resolver", value: "d" }], answer_weights: { a: 100, b: 60, c: 70, d: 30 } },
    { id: 2, text: "Como você lida com prazos apertados e múltiplas demandas simultâneas?", type: "behavioral", options: [{ label: "Priorizo por impacto e urgência, comunicando expectativas", value: "a" }, { label: "Trabalho mais horas para entregar tudo", value: "b" }, { label: "Foco na tarefa mais urgente e vou para a próxima", value: "c" }, { label: "Peço extensão dos prazos", value: "d" }], answer_weights: { a: 100, b: 50, c: 70, d: 40 } },
    { id: 3, text: "Como você reage ao receber feedback negativo sobre seu trabalho?", type: "behavioral", options: [{ label: "Reflito sobre o feedback, peço exemplos e crio um plano de melhoria", value: "a" }, { label: "Aceito e tento melhorar sem questionar", value: "b" }, { label: "Defendo meu ponto de vista e explico minhas escolhas", value: "c" }, { label: "Fico desmotivado por um tempo", value: "d" }], answer_weights: { a: 100, b: 60, c: 70, d: 20 } },
    { id: 4, text: "Descreva como você contribui para o trabalho em equipe.", type: "behavioral", options: [{ label: "Compartilho conhecimento, ajudo colegas e busco alinhamento contínuo", value: "a" }, { label: "Faço minha parte e entrego no prazo", value: "b" }, { label: "Assumo a liderança quando necessário", value: "c" }, { label: "Prefiro trabalhar de forma independente", value: "d" }], answer_weights: { a: 100, b: 60, c: 80, d: 30 } },
    { id: 5, text: "Como você se mantém atualizado na sua área de atuação?", type: "behavioral", options: [{ label: "Cursos, certificações, comunidades e prática constante", value: "a" }, { label: "Leio artigos e notícias quando posso", value: "b" }, { label: "Aprendo conforme a demanda do trabalho", value: "c" }, { label: "Dependo da empresa fornecer treinamento", value: "d" }], answer_weights: { a: 100, b: 60, c: 50, d: 20 } },
    { id: 6, text: `Qual é o aspecto mais importante para ter sucesso na posição de ${title}?`, type: "practical", options: [{ label: "Domínio técnico e capacidade de resolver problemas", value: "a" }, { label: "Bom relacionamento interpessoal", value: "b" }, { label: "Capacidade de aprender rápido", value: "c" }, { label: "Experiência prévia na função", value: "d" }], correct_answer: "a" },
    { id: 7, text: "Qual abordagem é mais eficaz para resolver problemas em projetos?", type: "practical", options: [{ label: "Identificar a causa raiz antes de propor soluções", value: "a" }, { label: "Implementar a primeira solução que parecer viável", value: "b" }, { label: "Reunir a equipe para brainstorming", value: "c" }, { label: "Pesquisar soluções semelhantes em outros projetos", value: "d" }], correct_answer: "a" },
    { id: 8, text: "O que define a qualidade de uma entrega profissional?", type: "practical", options: [{ label: "Atender requisitos, ser bem documentada e testada", value: "a" }, { label: "Ser entregue no prazo", value: "b" }, { label: "Superar as expectativas do cliente", value: "c" }, { label: "Usar as tecnologias mais modernas", value: "d" }], correct_answer: "a" },
    { id: 9, text: "Como você organiza seu trabalho diário?", type: "practical", options: [{ label: "Lista de prioridades com metas claras e revisão ao final do dia", value: "a" }, { label: "Faço o que aparece primeiro", value: "b" }, { label: "Sigo a agenda definida pelo gestor", value: "c" }, { label: "Trabalho no que me motiva mais", value: "d" }], correct_answer: "a" },
    { id: 10, text: `Em relação à área de ${area}, qual competência é mais valorizada?`, type: "practical", options: [{ label: "Pensamento analítico e resolução de problemas", value: "a" }, { label: "Comunicação verbal", value: "b" }, { label: "Conhecimento teórico", value: "c" }, { label: "Networking profissional", value: "d" }], correct_answer: "a" },
  ];
}

// ═══════════════════════════════════════════════
// AI call with Lovable AI Gateway (Gemini)
// ═══════════════════════════════════════════════
async function callAI(systemPrompt: string, userPrompt: string, tools: any[], toolChoice: any, timeoutMs = 45000): Promise<any | null> {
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

    const { job_id } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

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
6. As perguntas devem ser respondíveis em 6 segundos cada.
7. Evite perguntas triviais ou óbvias.
8. Adapte a complexidade ao nível da vaga (${job.experience_level || "pleno"}).

Retorne usando tool calling.`;

    const tools = [{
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
                  id: { type: "number" },
                  text: { type: "string" },
                  type: { type: "string", enum: ["behavioral", "practical"] },
                  options: { type: "array", items: { type: "object", properties: { label: { type: "string" }, value: { type: "string", enum: ["a", "b", "c", "d"] } }, required: ["label", "value"] } },
                  correct_answer: { type: "string" },
                  answer_weights: { type: "object", properties: { a: { type: "number" }, b: { type: "number" }, c: { type: "number" }, d: { type: "number" } } },
                },
                required: ["id", "text", "type", "options"],
              },
            },
          },
          required: ["questions"],
          additionalProperties: false,
        },
      },
    }];

    const result = await callAI(
      "Você é um especialista em avaliação de candidatos. Gere perguntas relevantes, específicas e práticas.",
      prompt,
      tools,
      { type: "function", function: { name: "generate_quiz_questions" } },
    );

    if (result && result.questions && result.questions.length >= 5) {
      return new Response(JSON.stringify({ success: true, questions: result.questions }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fallback: predefined questions
    console.log("AI failed or returned invalid data, using fallback questions");
    const fallbackQuestions = getFallbackQuestions(job);
    return new Response(JSON.stringify({ success: true, questions: fallbackQuestions, fallback: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-assessment error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
