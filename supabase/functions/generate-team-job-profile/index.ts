import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function fallbackProfile(roleTitle: string) {
  return {
    title_interpreted: roleTitle,
    objective: `Perfil de referência gerado automaticamente para o cargo "${roleTitle}". Revise e complete manualmente antes de aprovar.`,
    responsibilities: [],
    hard_skills: [],
    soft_skills: [],
    tools_knowledge: [],
    expected_experience: "",
    observable_criteria_note: "",
    clarifying_questions: [
      `Quais são as 3 principais entregas esperadas de quem ocupa o cargo "${roleTitle}"?`,
      "Quais ferramentas ou sistemas são usados no dia a dia dessa função?",
    ],
    assumptions: ["Perfil gerado sem IA disponível (serviço indisponível) — revise manualmente todos os campos antes de aprovar."],
    fallback: true,
  };
}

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
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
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
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

    const { role_title, sector, time_in_role, activities_description, context_notes, test_share_token } = await req.json();
    if (!role_title || typeof role_title !== "string" || !role_title.trim()) {
      return new Response(JSON.stringify({ error: "role_title é obrigatório" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let companyId: string | null = null;
    // Two callers use this function: RH preparing a "fixed role" test (derives
    // the company from their own profile), and a participant typing their own
    // role for a "self_reported" test (derives the company from the test
    // itself — they don't need to belong to that company's staff).
    if (test_share_token) {
      const serviceClient = createClient(SUPABASE_URL, SERVICE_KEY);
      const { data: test } = await serviceClient
        .from("team_tests" as any).select("company_id, role_mode, status").eq("share_token", test_share_token).single() as any;
      if (!test || test.role_mode !== "self_reported" || test.status !== "active") {
        return new Response(JSON.stringify({ error: "Teste inválido ou não aceita cargo autoinformado" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      companyId = test.company_id;
    } else {
      const { data: profile } = await userClient.from("profiles").select("company_id").eq("id", user.id).single();
      if (!profile?.company_id) {
        return new Response(JSON.stringify({ error: "Usuário não pertence a nenhuma empresa" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      companyId = profile.company_id;
    }

    const serviceClient = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: company } = await serviceClient
      .from("companies").select("name, industry, employee_count").eq("id", companyId).single();

    const prompt = `Gere uma proposta de perfil de referência para o cargo informado por um gestor de RH, para uso em uma avaliação de um colaborador ATUAL da empresa (não é uma vaga aberta).

CARGO INFORMADO (texto livre do gestor): "${role_title}"
Setor/área: ${sector || "Não informado"}
Tempo da pessoa no cargo: ${time_in_role || "Não informado"}
Descrição das atividades reais (se houver): ${activities_description || "Não informado"}
Contexto adicional (porte da operação, equipe, responsabilidades): ${context_notes || "Não informado"}

CONTEXTO DA EMPRESA:
Nome: ${company?.name || "Não informado"} | Setor: ${company?.industry || "Não informado"} | Porte: ${company?.employee_count || "Não informado"}

REGRAS:
1. Interprete o título do cargo (pode estar em linguagem informal) e produza um título claro.
2. Liste responsabilidades plausíveis para esse cargo NESTA empresa, priorizando o que foi descrito em "atividades reais" quando houver.
3. Separe hard skills e soft skills. Para CADA competência, marque "importance" como "essencial" ou "desejavel", e escreva um "observable_criterion": um comportamento ou evidência observável que permite avaliar se a pessoa demonstra essa competência.
4. NÃO invente requisitos específicos e incomuns da empresa que não possam ser inferidos do que foi informado — quando faltar informação, registre uma suposição em "assumptions" em vez de inventar.
5. Liste de 2 a 4 "clarifying_questions": perguntas que o gestor poderia responder para tornar o perfil mais preciso.
6. "expected_experience": descreva em 1-2 frases a experiência tipicamente associada a essas atividades (não um número rígido de anos, a menos que o contexto sugira).
7. Seja conciso e use linguagem de gestão de pessoas, direta e sem jargão.

Retorne via tool calling.`;

    const tools = [{
      type: "function",
      function: {
        name: "generate_job_profile",
        description: "Gera proposta de perfil de referência para um cargo",
        parameters: {
          type: "object",
          properties: {
            title_interpreted: { type: "string" },
            objective: { type: "string" },
            responsibilities: { type: "array", items: { type: "string" } },
            hard_skills: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  importance: { type: "string", enum: ["essencial", "desejavel"] },
                  observable_criterion: { type: "string" },
                },
                required: ["name", "importance", "observable_criterion"],
              },
            },
            soft_skills: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  importance: { type: "string", enum: ["essencial", "desejavel"] },
                  observable_criterion: { type: "string" },
                },
                required: ["name", "importance", "observable_criterion"],
              },
            },
            tools_knowledge: { type: "array", items: { type: "string" } },
            expected_experience: { type: "string" },
            clarifying_questions: { type: "array", items: { type: "string" } },
            assumptions: { type: "array", items: { type: "string" } },
          },
          required: ["title_interpreted", "objective", "responsibilities", "hard_skills", "soft_skills", "tools_knowledge", "expected_experience", "clarifying_questions", "assumptions"],
          additionalProperties: false,
        },
      },
    }];

    const result = await callAI(
      "Você é um especialista em gestão de pessoas e descrição de cargos. Seja preciso, evite inventar informações específicas da empresa que não foram fornecidas, e distinga claramente requisitos essenciais de desejáveis.",
      prompt, tools, { type: "function", function: { name: "generate_job_profile" } },
    );

    if (result) {
      return new Response(JSON.stringify({ success: true, profile: result }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, profile: fallbackProfile(role_title) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-team-job-profile error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
