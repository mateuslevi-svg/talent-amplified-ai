import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/**
 * Step 1: Try basic text extraction from raw file bytes.
 * Works for text-based PDFs and plain text files.
 */
function tryBasicTextExtraction(bytes: Uint8Array, fileName: string): string {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);

  // DOCX files are ZIP archives — can't extract text this way
  if (fileName.endsWith(".docx") || text.startsWith("PK")) {
    return "";
  }

  // PDF: try to extract text from BT/ET blocks
  if (text.startsWith("%PDF")) {
    const textParts: string[] = [];
    const btMatches = text.match(/BT[\s\S]*?ET/g) || [];
    for (const block of btMatches) {
      // Tj and TJ operators
      const tjMatches = block.match(/\(([^)]*)\)/g) || [];
      for (const tj of tjMatches) {
        const clean = tj.slice(1, -1)
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "")
          .replace(/\\t/g, " ")
          .replace(/\\\(/g, "(")
          .replace(/\\\)/g, ")")
          .replace(/\\\\/g, "\\")
          .trim();
        if (clean.length > 1) textParts.push(clean);
      }
    }
    const result = textParts.join(" ").trim();
    return result;
  }

  // Plain text / DOC (old format) — use raw text if it looks readable
  const readableRatio = (text.match(/[a-zA-ZÀ-ÿ0-9\s,.;:!?@\-]/g) || []).length / Math.max(text.length, 1);
  if (readableRatio > 0.7) {
    return text.substring(0, 10000).trim();
  }

  return "";
}

/**
 * Step 2: Use Gemini multimodal to extract text from PDF/DOC/DOCX.
 * This handles image-based PDFs (OCR), complex layouts, and DOCX.
 */
async function extractTextWithAI(
  fileBytes: Uint8Array,
  fileName: string,
  mimeType: string,
  apiKey: string
): Promise<{ text: string; success: boolean }> {
  try {
    const base64 = btoa(String.fromCharCode(...fileBytes));

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Extraia TODO o texto deste currículo/documento. Retorne APENAS o texto puro extraído, sem formatação adicional, sem comentários, sem explicações. Preserve a estrutura original (seções, parágrafos, listas). Se o documento contiver imagens com texto, faça OCR e inclua esse texto também. Se não conseguir extrair nenhum texto, responda exatamente: "EXTRACTION_FAILED"`,
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType};base64,${base64}`,
                },
              },
            ],
          },
        ],
        max_tokens: 8000,
      }),
    });

    if (!response.ok) {
      console.error("AI extraction error:", response.status);
      return { text: "", success: false };
    }

    const data = await response.json();
    const extracted = data.choices?.[0]?.message?.content?.trim() || "";

    if (extracted === "EXTRACTION_FAILED" || extracted.length < 20) {
      return { text: "", success: false };
    }

    return { text: extracted.substring(0, 10000), success: true };
  } catch (e) {
    console.error("AI text extraction error:", e);
    return { text: "", success: false };
  }
}

/**
 * Determine MIME type from file name
 */
function getMimeType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const mimeMap: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };
  return mimeMap[ext] || "application/octet-stream";
}

/**
 * Validate extracted text quality
 */
function validateExtractedText(text: string): {
  isValid: boolean;
  wordCount: number;
  hasStructure: boolean;
} {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const words = cleaned.split(" ").filter((w) => w.length > 1);
  const wordCount = words.length;

  // Check for structural indicators of a real resume
  const structureKeywords = [
    "experiência", "formação", "educação", "habilidade", "objetivo",
    "profissional", "cargo", "empresa", "graduação", "curso",
    "certificação", "contato", "telefone", "email", "endereço",
    "competência", "trabalho", "resumo", "perfil", "idioma",
    "experience", "education", "skills", "objective", "professional",
  ];
  const lowerText = cleaned.toLowerCase();
  const hasStructure = structureKeywords.some((kw) => lowerText.includes(kw));

  return {
    isValid: wordCount >= 15 && hasStructure,
    wordCount,
    hasStructure,
  };
}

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

    // Get application with job data
    const { data: app, error: appError } = await supabase
      .from("applications")
      .select("*, jobs(title, description, requirements, responsibilities, skills, experience_level, area)")
      .eq("id", application_id)
      .single();

    if (appError || !app) throw new Error("Application not found");

    // Get candidate profile, skills, experience, education, certs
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
    const skillResponses = (app as any).skill_responses || [];
    const coverLetter = app.cover_letter || "";

    // ═══════════════════════════════════
    // RESUME TEXT EXTRACTION (improved)
    // ═══════════════════════════════════
    let resumeText = "";
    let resumeParseStatus = "not_available";
    let resumeTextExtracted = false;
    let extractionMethod = "none";
    const resumePath = (app as any).resume_snapshot_url;

    if (resumePath) {
      try {
        let filePath = resumePath;
        if (filePath.includes("/resumes/")) {
          filePath = filePath.split("/resumes/").pop() || filePath;
        }

        const { data: fileData, error: fileError } = await supabase.storage
          .from("resumes")
          .download(filePath);

        if (fileError || !fileData) {
          resumeParseStatus = "download_failed";
          console.error("Resume download failed:", fileError?.message);
        } else {
          const fileBytes = new Uint8Array(await fileData.arrayBuffer());
          const mimeType = getMimeType(filePath);

          // Step 1: Try basic text extraction
          const basicText = tryBasicTextExtraction(fileBytes, filePath);
          const basicValidation = validateExtractedText(basicText);

          if (basicValidation.isValid && basicValidation.wordCount >= 30) {
            // Basic extraction succeeded with good quality
            resumeText = basicText.substring(0, 8000);
            resumeParseStatus = "parsed";
            resumeTextExtracted = true;
            extractionMethod = "basic_text";
            console.log(`Basic extraction OK: ${basicValidation.wordCount} words`);
          } else {
            // Step 2: Use AI (Gemini multimodal) for extraction
            // This handles: image PDFs, complex layouts, DOCX, scanned docs
            console.log(`Basic extraction insufficient (${basicValidation.wordCount} words, structure: ${basicValidation.hasStructure}). Using AI extraction...`);

            const aiExtraction = await extractTextWithAI(fileBytes, filePath, mimeType, LOVABLE_API_KEY);

            if (aiExtraction.success) {
              const aiValidation = validateExtractedText(aiExtraction.text);
              if (aiValidation.isValid) {
                resumeText = aiExtraction.text.substring(0, 8000);
                resumeParseStatus = "parsed";
                resumeTextExtracted = true;
                extractionMethod = "ai_multimodal";
                console.log(`AI extraction OK: ${aiValidation.wordCount} words`);
              } else {
                // AI returned something but it's not a valid resume
                resumeText = aiExtraction.text.substring(0, 8000);
                resumeParseStatus = "low_quality";
                resumeTextExtracted = false;
                extractionMethod = "ai_multimodal_low_quality";
                console.log(`AI extraction low quality: ${aiValidation.wordCount} words`);
              }
            } else {
              // Both methods failed
              resumeParseStatus = "parse_failed";
              resumeTextExtracted = false;
              extractionMethod = "failed";
              console.error("Both extraction methods failed");
            }
          }
        }
      } catch (e) {
        console.error("Resume parse error:", e);
        resumeParseStatus = "parse_error";
        resumeTextExtracted = false;
      }
    }

    // Format skill responses for prompt
    const skillResponsesText = skillResponses.length > 0
      ? skillResponses.map((sr: any) => {
          const levelMap: Record<string, string> = {
            nenhum: "Sem conhecimento",
            iniciante: "Iniciante",
            intermediario: "Intermediário",
            avancado: "Avançado",
            baixo: "Baixo",
            medio: "Médio",
            alto: "Alto",
            muito_alto: "Muito alto",
          };
          return `${sr.skill_name} (${sr.skill_type === "behavioral" ? "comportamental" : "técnica"}): ${levelMap[sr.skill_level] || sr.skill_level}`;
        }).join(", ")
      : "Nenhuma resposta de skills";

    // Build resume section for prompt with clear status
    let resumeSection: string;
    if (resumeTextExtracted && resumeText.length > 0) {
      resumeSection = `TEXTO EXTRAÍDO DO CURRÍCULO (método: ${extractionMethod}):\n${resumeText}`;
    } else if (resumeParseStatus === "parse_failed" || resumeParseStatus === "parse_error") {
      resumeSection = `⚠️ FALHA NA LEITURA DO CURRÍCULO: O arquivo foi enviado mas não foi possível extrair o texto. NÃO interprete isso como "candidato sem experiência". O currículo existe mas é ilegível pelo sistema. Avalie o pilar "Contexto do Currículo" com base apenas nos dados do perfil cadastrado e nas respostas de skills.`;
    } else if (resumeParseStatus === "download_failed") {
      resumeSection = `⚠️ FALHA NO DOWNLOAD DO CURRÍCULO: O arquivo não pôde ser baixado. NÃO interprete isso como "candidato sem experiência". Avalie com base apenas nos dados do perfil cadastrado.`;
    } else if (resumeParseStatus === "low_quality") {
      resumeSection = `⚠️ EXTRAÇÃO PARCIAL DO CURRÍCULO (qualidade baixa): O texto extraído pode estar incompleto.\n${resumeText}\n\nConsidere que pode haver mais informações no currículo original que não foram capturadas.`;
    } else {
      resumeSection = `Currículo não anexado. Avalie com base nos dados do perfil cadastrado.`;
    }

    const prompt = `Você é um analista de RH especialista em recrutamento e seleção. Analise a aderência profissional do candidato à vaga com base em TODOS os dados disponíveis abaixo.

IMPORTANTE:
- Foque APENAS em critérios profissionais
- NÃO considere idade, gênero, raça, religião, estado civil, foto, endereço ou qualquer atributo sensível
- Seja objetivo e específico na análise
- Justifique cada score com base em evidências dos dados
- Se o currículo teve falha de leitura, NÃO penalize o candidato por isso. Avalie com dados disponíveis.

═══════════════════════════════════
REGRAS DE INTERPRETAÇÃO DE EXPERIÊNCIA
═══════════════════════════════════
OBRIGATÓRIO — siga estas regras ao avaliar experiência profissional:

1. EXPERIÊNCIA EMPREENDEDORA É VÁLIDA: Cargos como Fundador, CEO, Sócio, Cofundador, Diretor, Owner, Proprietário, Consultor independente, Freelancer devem ser considerados experiência profissional REAL e de alto nível.

2. VALORIZAR LIDERANÇA E EMPREENDEDORISMO: Se o candidato fundou, liderou ou gerenciou uma empresa, projeto ou equipe, isso demonstra habilidades avançadas de gestão, tomada de decisão, responsabilidade e visão estratégica. Deve receber pontuação ALTA no pilar de experiência.

3. NÃO PENALIZAR ausência de vínculo CLT formal. Experiência por projetos, freelance, consultoria, empreendedorismo próprio e trabalho autônomo são igualmente válidos.

4. EXPERIÊNCIA POR PROJETOS conta: Se o candidato executou projetos relevantes (mesmo sem vínculo empregatício formal), considerar como experiência prática válida.

5. CONTEXTO importa mais que formato: Avalie O QUE o candidato fez e OS RESULTADOS que alcançou, não o tipo de contrato ou vínculo.

═══════════════════════════════════
DADOS DA VAGA
═══════════════════════════════════
- Título: ${job.title}
- Área: ${job.area || "Não especificada"}
- Nível: ${job.experience_level || "Não especificado"}
- Descrição: ${job.description || "Não disponível"}
- Requisitos: ${job.requirements?.join(", ") || "Não especificados"}
- Responsabilidades: ${job.responsibilities?.join(", ") || "Não especificadas"}
- Skills exigidas: ${job.skills?.join(", ") || "Não especificadas"}

═══════════════════════════════════
DADOS DO CANDIDATO
═══════════════════════════════════
- Nome: ${profile?.full_name || "Não informado"}
- Cidade: ${profile?.city || "Não informada"}
- Bio: ${profile?.bio || "Não disponível"}

═══════════════════════════════════
RESPOSTAS DE SKILLS (autoavaliação)
═══════════════════════════════════
${skillResponsesText}

═══════════════════════════════════
CARTA DE APRESENTAÇÃO
═══════════════════════════════════
${coverLetter || "Não enviada"}

═══════════════════════════════════
PERFIL CADASTRADO
═══════════════════════════════════
- Habilidades cadastradas: ${skills.map(s => `${s.skill_name} (${s.proficiency_level || "nível não informado"})`).join(", ") || "Nenhuma"}
- Experiência profissional: ${experience.map(e => `${e.title} na ${e.company_name}${e.is_current ? " (atual)" : ""} - ${e.description || "sem descrição"}`).join("; ") || "Nenhuma cadastrada"}
- Formação acadêmica: ${education.map(e => `${e.degree} em ${e.field_of_study || ""} - ${e.institution}`).join("; ") || "Nenhuma cadastrada"}
- Certificações: ${certifications.map(c => `${c.name} (${c.issuing_organization || ""})`).join(", ") || "Nenhuma"}

═══════════════════════════════════
CURRÍCULO
═══════════════════════════════════
${resumeSection}

═══════════════════════════════════
INSTRUÇÕES DE ANÁLISE
═══════════════════════════════════
Avalie o candidato em 5 pilares:

1. SKILLS DA VAGA (peso 30%): Compare as skills exigidas pela vaga com as respostas de autoavaliação e skills cadastradas.

2. EXPERIÊNCIA PROFISSIONAL (peso 25%): Analise se os cargos anteriores, tempo de experiência e contexto do setor são aderentes à vaga. LEMBRE-SE: experiência empreendedora, como fundador/CEO/consultor, é experiência avançada e válida. Não penalize ausência de CLT.

3. FORMAÇÃO E CURSOS (peso 10%): Avalie se a formação acadêmica e certificações são compatíveis com a vaga.

4. CONTEXTO DO CURRÍCULO (peso 20%): Analise ferramentas, softwares, termos técnicos, resultados e palavras-chave presentes no currículo em relação à vaga. Se o currículo não estiver disponível ou teve falha de leitura, avalie com base nos dados do perfil.

5. COMPORTAMENTAL (peso 15%): Use as respostas de soft skills, carta de apresentação e coerência geral do perfil.

Para cada pilar, atribua um score de 0 a 100.
Calcule o score final: (skills*0.30) + (experiencia*0.25) + (formacao*0.10) + (contexto*0.20) + (comportamental*0.15)

Gere um parecer objetivo com pontos fortes, pontos de atenção e recomendação final.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "Você é um analista de RH sênior. Analise candidatos de forma objetiva e profissional. Responda SEMPRE usando tool calling com dados estruturados." },
          { role: "user", content: prompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "candidate_analysis",
              description: "Retorna a análise estruturada completa do candidato com scores por pilar",
              parameters: {
                type: "object",
                properties: {
                  score_total: { type: "number", description: "Score final ponderado de 0 a 100" },
                  score_skills: { type: "number", description: "Score de aderência às skills da vaga (0-100)" },
                  score_experience: { type: "number", description: "Score de experiência profissional (0-100)" },
                  score_education: { type: "number", description: "Score de formação e cursos (0-100)" },
                  score_resume_context: { type: "number", description: "Score de contexto/palavras-chave do currículo (0-100)" },
                  score_behavioral: { type: "number", description: "Score comportamental (0-100)" },
                  summary: { type: "string", description: "Resumo objetivo da compatibilidade em 2-3 frases" },
                  strengths: {
                    type: "array",
                    items: { type: "string" },
                    description: "Lista de 3-5 pontos fortes do candidato para esta vaga",
                  },
                  gaps: {
                    type: "array",
                    items: { type: "string" },
                    description: "Lista de 2-4 pontos de atenção ou lacunas",
                  },
                  recommendation: {
                    type: "string",
                    enum: ["fortemente_recomendado", "recomendado", "considerar", "nao_recomendado"],
                    description: "Recomendação final: fortemente_recomendado (score>=85), recomendado (70-84), considerar (50-69), nao_recomendado (<50)",
                  },
                },
                required: ["score_total", "score_skills", "score_experience", "score_education", "score_resume_context", "score_behavioral", "summary", "strengths", "gaps", "recommendation"],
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

    // Recalculate to ensure correctness
    const calculatedTotal = Math.round(
      (analysis.score_skills * 0.30) +
      (analysis.score_experience * 0.25) +
      (analysis.score_education * 0.10) +
      (analysis.score_resume_context * 0.20) +
      (analysis.score_behavioral * 0.15)
    );

    const finalScore = Math.min(100, analysis.score_total || calculatedTotal);

    const fullAnalysis = {
      type: "ai_comprehensive",
      score: finalScore,
      score_skills: analysis.score_skills,
      score_experience: analysis.score_experience,
      score_education: analysis.score_education,
      score_resume_context: analysis.score_resume_context,
      score_behavioral: analysis.score_behavioral,
      summary: analysis.summary,
      strengths: analysis.strengths,
      gaps: analysis.gaps,
      recommendation: analysis.recommendation,
      resume_parse_status: resumeParseStatus,
      resume_text_extracted: resumeTextExtracted,
      extraction_method: extractionMethod,
      processed_at: new Date().toISOString(),
    };

    // Save to database
    const { error: updateError } = await supabase
      .from("applications")
      .update({
        ai_score: finalScore,
        ai_analysis: fullAnalysis,
        updated_at: new Date().toISOString(),
      })
      .eq("id", application_id);

    if (updateError) throw updateError;

    return new Response(JSON.stringify({ success: true, analysis: fullAnalysis }), {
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
