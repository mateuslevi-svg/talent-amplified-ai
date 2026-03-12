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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get application with job and candidate data
    const { data: app, error: appError } = await supabase
      .from("applications")
      .select("*, jobs(title, description, requirements, responsibilities, skills, experience_level, area)")
      .eq("id", application_id)
      .single();

    if (appError || !app) throw new Error("Application not found");

    // Get candidate profile, skills, experience, education
    const [profileRes, skillsRes, expRes, eduRes, certsRes] = await Promise.all([
      supabase.from("profiles").select("full_name, bio, city, linkedin_url").eq("id", app.candidate_id).single(),
      supabase.from("candidate_skills").select("skill_name, proficiency_level").eq("user_id", app.candidate_id),
      supabase.from("candidate_experience").select("title, company_name, description, start_date, end_date, is_current").eq("user_id", app.candidate_id),
      supabase.from("candidate_education").select("degree, institution, field_of_study, start_date, end_date").eq("user_id", app.candidate_id),
      supabase.from("candidate_certifications").select("name, issuing_organization").eq("user_id", app.candidate_id),
    ]);

    const job = (app as any).jobs;
    const profile = profileRes.data;
    const skills = skillsRes.data || [];
    const experience = expRes.data || [];
    const education = eduRes.data || [];
    const certifications = certsRes.data || [];

    const prompt = `Você é um analista de RH especialista em recrutamento. Analise o candidato abaixo em relação à vaga e retorne uma avaliação estruturada.

VAGA:
- Título: ${job.title}
- Área: ${job.area || "Não especificada"}
- Nível: ${job.experience_level || "Não especificado"}
- Descrição: ${job.description || "Não disponível"}
- Requisitos: ${job.requirements?.join(", ") || "Não especificados"}
- Responsabilidades: ${job.responsibilities?.join(", ") || "Não especificadas"}
- Habilidades desejadas: ${job.skills?.join(", ") || "Não especificadas"}

CANDIDATO:
- Nome: ${profile?.full_name || "Não informado"}
- Cidade: ${profile?.city || "Não informada"}
- Bio: ${profile?.bio || "Não disponível"}
- Carta de apresentação: ${app.cover_letter || "Não enviada"}
- Habilidades: ${skills.map(s => `${s.skill_name} (${s.proficiency_level || "nível não informado"})`).join(", ") || "Nenhuma cadastrada"}
- Experiência: ${experience.map(e => `${e.title} na ${e.company_name}${e.is_current ? " (atual)" : ""} - ${e.description || ""}`).join("; ") || "Nenhuma cadastrada"}
- Formação: ${education.map(e => `${e.degree} em ${e.field_of_study || ""} - ${e.institution}`).join("; ") || "Nenhuma cadastrada"}
- Certificações: ${certifications.map(c => `${c.name} (${c.issuing_organization || ""})`).join(", ") || "Nenhuma"}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "Você é um analista de RH. Responda SEMPRE usando tool calling." },
          { role: "user", content: prompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "candidate_analysis",
              description: "Retorna a análise estruturada do candidato",
              parameters: {
                type: "object",
                properties: {
                  score: { type: "number", description: "Score de compatibilidade 0-100" },
                  summary: { type: "string", description: "Resumo da análise em 2-3 frases" },
                  strengths: {
                    type: "array",
                    items: { type: "string" },
                    description: "Lista de 3-5 pontos fortes do candidato para esta vaga",
                  },
                  gaps: {
                    type: "array",
                    items: { type: "string" },
                    description: "Lista de 2-4 lacunas ou pontos de atenção",
                  },
                  recommendation: {
                    type: "string",
                    enum: ["fortemente_recomendado", "recomendado", "considerar", "nao_recomendado"],
                    description: "Recomendação geral",
                  },
                },
                required: ["score", "summary", "strengths", "gaps", "recommendation"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "candidate_analysis" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em alguns instantes." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos insuficientes para análise IA." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const text = await response.text();
      console.error("AI error:", response.status, text);
      throw new Error("AI gateway error");
    }

    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call in AI response");

    const analysis = JSON.parse(toolCall.function.arguments);

    // Save to database
    const { error: updateError } = await supabase
      .from("applications")
      .update({
        ai_score: analysis.score,
        ai_analysis: analysis,
        updated_at: new Date().toISOString(),
      })
      .eq("id", application_id);

    if (updateError) throw updateError;

    return new Response(JSON.stringify({ success: true, analysis }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-candidate error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
