import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ═══════════════════════════════════════════════
// STAGE 0: Resume text extraction utilities
// ═══════════════════════════════════════════════

function tryBasicTextExtraction(bytes: Uint8Array, fileName: string): string {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (fileName.endsWith(".docx") || text.startsWith("PK")) return "";
  if (text.startsWith("%PDF")) {
    const parts: string[] = [];
    for (const block of (text.match(/BT[\s\S]*?ET/g) || [])) {
      for (const tj of (block.match(/\(([^)]*)\)/g) || [])) {
        const clean = tj.slice(1, -1).replace(/\\[nrt]/g, " ").replace(/\\\(/g, "(").replace(/\\\)/g, ")").replace(/\\\\/g, "\\").trim();
        if (clean.length > 1) parts.push(clean);
      }
    }
    return parts.join(" ").trim();
  }
  const ratio = (text.match(/[a-zA-ZÀ-ÿ0-9\s,.;:!?@\-]/g) || []).length / Math.max(text.length, 1);
  return ratio > 0.7 ? text.substring(0, 10000).trim() : "";
}

async function extractTextWithAI(fileBytes: Uint8Array, mimeType: string, apiKey: string): Promise<{ text: string; success: boolean }> {
  try {
    const base64 = btoa(String.fromCharCode(...fileBytes));
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [{
          role: "user",
          content: [
            { type: "text", text: `Extraia TODO o texto deste currículo/documento. Retorne APENAS o texto puro extraído, sem formatação adicional, sem comentários, sem explicações. Preserve a estrutura (seções, parágrafos, listas). Se contiver imagens com texto, faça OCR. Se não conseguir extrair nenhum texto, responda exatamente: "EXTRACTION_FAILED"` },
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
          ],
        }],
        max_tokens: 8000,
      }),
    });
    if (!response.ok) return { text: "", success: false };
    const data = await response.json();
    const extracted = data.choices?.[0]?.message?.content?.trim() || "";
    if (extracted === "EXTRACTION_FAILED" || extracted.length < 20) return { text: "", success: false };
    return { text: extracted.substring(0, 10000), success: true };
  } catch (e) {
    console.error("AI text extraction error:", e);
    return { text: "", success: false };
  }
}

function getMimeType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  return { pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }[ext] || "application/octet-stream";
}

function validateExtractedText(text: string): { isValid: boolean; wordCount: number } {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(w => w.length > 1);
  const kws = ["experiência","formação","educação","habilidade","objetivo","profissional","cargo","empresa","graduação","curso","certificação","contato","competência","trabalho","resumo","perfil","idioma","experience","education","skills","professional"];
  const lower = text.toLowerCase();
  return { isValid: words.length >= 15 && kws.some(k => lower.includes(k)), wordCount: words.length };
}

// ═══════════════════════════════════════════════
// FALLBACK: Save application without AI analysis
// ═══════════════════════════════════════════════
async function savePendingAnalysis(supabase: any, applicationId: string, reason: string) {
  const pendingAnalysis = {
    type: "ai_comprehensive",
    version: "enterprise_v2",
    score: 0,
    score_experience: 0,
    score_required_skills: 0,
    score_seniority: 0,
    score_resume_context: 0,
    score_desired_skills: 0,
    score_skills: 0,
    score_education: 0,
    score_behavioral: 0,
    summary: "Análise pendente — a IA externa não estava disponível no momento da candidatura.",
    strengths: [],
    gaps: [],
    risks: [],
    recommendation: "considerar",
    resume_parse_status: "not_available",
    resume_text_extracted: false,
    extraction_method: "none",
    analysis_type: "pending",
    pending_reason: reason,
    processed_at: new Date().toISOString(),
  };

  await supabase
    .from("applications")
    .update({ ai_score: null, ai_analysis: pendingAnalysis, updated_at: new Date().toISOString() })
    .eq("id", applicationId);

  return pendingAnalysis;
}

// ═══════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { application_id } = await req.json();
    if (!application_id) throw new Error("application_id is required");

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Fetch application + job
    const { data: app, error: appError } = await supabase
      .from("applications")
      .select("*, jobs(title, description, requirements, responsibilities, skills, experience_level, area, contract_type, is_remote, location)")
      .eq("id", application_id)
      .single();
    if (appError || !app) throw new Error("Application not found");

    // Fetch all candidate data in parallel
    const [profileRes, skillsRes, expRes, eduRes, certsRes] = await Promise.all([
      supabase.from("profiles").select("full_name, bio, city, linkedin_url, portfolio_url").eq("id", app.candidate_id).single(),
      supabase.from("candidate_skills").select("skill_name, proficiency_level").eq("user_id", app.candidate_id),
      supabase.from("candidate_experience").select("title, company_name, description, start_date, end_date, is_current, location").eq("user_id", app.candidate_id),
      supabase.from("candidate_education").select("degree, institution, field_of_study, start_date, end_date, description").eq("user_id", app.candidate_id),
      supabase.from("candidate_certifications").select("name, issuing_organization, issue_date").eq("user_id", app.candidate_id),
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
    // STAGE 0: Resume extraction
    // ═══════════════════════════════════
    let resumeText = "";
    let resumeParseStatus = "not_available";
    let resumeTextExtracted = false;
    let extractionMethod = "none";
    const resumePath = (app as any).resume_snapshot_url;

    if (resumePath) {
      try {
        let filePath = resumePath;
        if (filePath.includes("/resumes/")) filePath = filePath.split("/resumes/").pop() || filePath;

        const { data: fileData, error: fileError } = await supabase.storage.from("resumes").download(filePath);

        if (fileError || !fileData) {
          resumeParseStatus = "download_failed";
        } else {
          const fileBytes = new Uint8Array(await fileData.arrayBuffer());
          const mimeType = getMimeType(filePath);

          // Try basic extraction first
          const basicText = tryBasicTextExtraction(fileBytes, filePath);
          const basicVal = validateExtractedText(basicText);

          if (basicVal.isValid && basicVal.wordCount >= 30) {
            resumeText = basicText.substring(0, 8000);
            resumeParseStatus = "parsed";
            resumeTextExtracted = true;
            extractionMethod = "basic_text";
          } else {
            // Fallback: AI multimodal extraction (OCR, DOCX, complex PDFs)
            const aiResult = await extractTextWithAI(fileBytes, mimeType, OPENAI_API_KEY);
            if (aiResult.success && validateExtractedText(aiResult.text).isValid) {
              resumeText = aiResult.text.substring(0, 8000);
              resumeParseStatus = "parsed";
              resumeTextExtracted = true;
              extractionMethod = "ai_multimodal";
            } else if (aiResult.text.length > 0) {
              resumeText = aiResult.text.substring(0, 8000);
              resumeParseStatus = "low_quality";
              extractionMethod = "ai_multimodal_low_quality";
            } else {
              resumeParseStatus = "parse_failed";
              extractionMethod = "failed";
            }
          }
        }
      } catch (e) {
        console.error("Resume parse error:", e);
        resumeParseStatus = "parse_error";
      }
    }

    // Format skill responses
    const levelMap: Record<string, string> = {
      nenhum: "Sem conhecimento", iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado",
      baixo: "Baixo", medio: "Médio", alto: "Alto", muito_alto: "Muito alto",
    };
    const skillResponsesText = skillResponses.length > 0
      ? skillResponses.map((sr: any) => `${sr.skill_name} (${sr.skill_type === "behavioral" ? "comportamental" : "técnica"}): ${levelMap[sr.skill_level] || sr.skill_level}`).join(", ")
      : "Nenhuma resposta";

    // Build resume section
    let resumeSection: string;
    if (resumeTextExtracted && resumeText.length > 0) {
      resumeSection = `TEXTO EXTRAÍDO DO CURRÍCULO (método: ${extractionMethod}):\n${resumeText}`;
    } else if (resumeParseStatus === "parse_failed" || resumeParseStatus === "parse_error") {
      resumeSection = `⚠️ FALHA NA LEITURA DO CURRÍCULO. O arquivo existe mas não pôde ser lido. NÃO interprete como "sem experiência". Avalie com dados do perfil cadastrado.`;
    } else if (resumeParseStatus === "download_failed") {
      resumeSection = `⚠️ FALHA NO DOWNLOAD DO CURRÍCULO. NÃO interprete como "sem experiência". Avalie com dados do perfil.`;
    } else if (resumeParseStatus === "low_quality") {
      resumeSection = `⚠️ EXTRAÇÃO PARCIAL (qualidade baixa):\n${resumeText}\n\nPode haver mais informações não capturadas.`;
    } else {
      resumeSection = `Currículo não anexado. Avalie com dados do perfil cadastrado.`;
    }

    // ═══════════════════════════════════════════════════════════
    // ENTERPRISE 4-STAGE PROMPT
    // ═══════════════════════════════════════════════════════════
    const prompt = `Você é um sistema de IA enterprise para triagem e análise de candidatos. Execute TODAS as 4 etapas abaixo de forma rigorosa e estruturada.

═══════════════════════════════════
ETAPA 1: PARSER DE CURRÍCULO
═══════════════════════════════════
Analise o currículo e os dados do perfil cadastrado para extrair:
- Lista de experiências profissionais com cargo, empresa, duração estimada e área
- Senioridade estimada do candidato (junior, pleno, senior, gestor, executivo)
- Área principal de atuação do candidato
- Skills e ferramentas detectadas no currículo
- Tempo total de experiência estimado
- Formação acadêmica e certificações

REGRAS OBRIGATÓRIAS DE INTERPRETAÇÃO:
1. Cargos como CEO, Fundador, Sócio, Cofundador, Diretor, Owner, Proprietário, Consultor, Freelancer = experiência VÁLIDA e de ALTO NÍVEL
2. Experiência empreendedora (fundou/liderou empresa ou projeto) = habilidades avançadas de gestão, liderança, tomada de decisão
3. NÃO penalizar ausência de CLT formal. Projetos, freelance, consultoria, empreendedorismo são igualmente válidos
4. Avalie O QUE o candidato fez e OS RESULTADOS, não o tipo de contrato
5. Se a leitura do currículo falhou, NÃO assuma ausência de experiência. Use dados do perfil cadastrado.

═══════════════════════════════════
ETAPA 2: PARSER DA VAGA
═══════════════════════════════════
Interprete a vaga para extrair:
- Área principal da vaga
- Senioridade esperada
- Skills obrigatórias (derivadas de requirements + skills cadastradas)
- Skills desejáveis (derivadas da descrição e responsabilidades)
- Nível de experiência esperado
- Contexto e setor da vaga

═══════════════════════════════════
ETAPA 3: ENGINE DE MATCH
═══════════════════════════════════
Compare candidato vs vaga em 5 dimensões:

1. EXPERIÊNCIA PROFISSIONAL (peso 30%):
   - Experiência diretamente aderente à área da vaga = 80-100
   - Experiência parcialmente aderente = 50-79
   - Sem experiência aderente = 0-49
   - Experiência empreendedora na área = pontuação ALTA
   - Considere tempo de experiência vs nível exigido

2. SKILLS OBRIGATÓRIAS (peso 25%):
   - Cada skill obrigatória impacta FORTEMENTE o score
   - Compare com autoavaliação do candidato E skills detectadas no currículo
   - Avançado/Alto = 100, Intermediário/Médio = 66, Iniciante/Baixo = 33, Sem conhecimento = 0

3. SENIORIDADE (peso 20%):
   - Candidato >= vaga = score alto (80-100)
   - Candidato 1 nível abaixo = moderado (50-70)
   - Candidato muito abaixo = baixo (0-49)
   - Escala: junior < pleno < senior < gestor < executivo

4. CONTEXTO DO CURRÍCULO (peso 15%):
   - Ferramentas, softwares, termos técnicos, resultados, palavras-chave
   - Compatibilidade de setor/indústria
   - Se currículo indisponível, avalie pelo perfil cadastrado

5. SKILLS DESEJÁVEIS (peso 10%):
   - Impacto menor que obrigatórias
   - Soft skills, habilidades complementares, diferenciais

═══════════════════════════════════
ETAPA 4: EXPLICAÇÃO INTELIGENTE
═══════════════════════════════════
Gere análise ESPECÍFICA e ACIONÁVEL:
- Resumo: 2-3 frases objetivas sobre a compatibilidade
- Pontos fortes: Evidências concretas do perfil
- Pontos de atenção: Lacunas reais identificadas
- Riscos: Fatores que podem impactar a contratação
- Recomendação: Decisão clara e justificada

NÃO gere texto genérico. Cada ponto deve citar DADOS REAIS do candidato.

═══════════════════════════════════
DADOS DA VAGA
═══════════════════════════════════
- Título: ${job.title}
- Área: ${job.area || "Não especificada"}
- Nível: ${job.experience_level || "Não especificado"}
- Tipo contrato: ${job.contract_type || "Não especificado"}
- Remoto: ${job.is_remote ? "Sim" : "Não"}
- Local: ${job.location || "Não especificado"}
- Descrição: ${job.description || "Não disponível"}
- Requisitos: ${job.requirements?.join("; ") || "Não especificados"}
- Responsabilidades: ${job.responsibilities?.join("; ") || "Não especificadas"}
- Skills exigidas: ${job.skills?.join(", ") || "Não especificadas"}

═══════════════════════════════════
DADOS DO CANDIDATO
═══════════════════════════════════
- Nome: ${profile?.full_name || "Não informado"}
- Cidade: ${profile?.city || "Não informada"}
- Bio: ${profile?.bio || "Não disponível"}
- LinkedIn: ${profile?.linkedin_url || "Não informado"}
- Portfólio: ${profile?.portfolio_url || "Não informado"}

═══════════════════════════════════
AUTOAVALIAÇÃO DE SKILLS
═══════════════════════════════════
${skillResponsesText}

═══════════════════════════════════
CARTA DE APRESENTAÇÃO
═══════════════════════════════════
${coverLetter || "Não enviada"}

═══════════════════════════════════
PERFIL CADASTRADO
═══════════════════════════════════
- Habilidades: ${skills.map(s => `${s.skill_name} (${s.proficiency_level || "N/I"})`).join(", ") || "Nenhuma"}
- Experiência: ${experience.map(e => `${e.title} na ${e.company_name}${e.is_current ? " (atual)" : ""} [${e.start_date || "?"} - ${e.end_date || "atual"}] - ${e.description || "sem descrição"}`).join("; ") || "Nenhuma cadastrada"}
- Formação: ${education.map(e => `${e.degree}${e.field_of_study ? " em " + e.field_of_study : ""} - ${e.institution} [${e.start_date || "?"} - ${e.end_date || "?"}]`).join("; ") || "Nenhuma cadastrada"}
- Certificações: ${certifications.map(c => `${c.name} (${c.issuing_organization || ""}${c.issue_date ? ", " + c.issue_date : ""})`).join(", ") || "Nenhuma"}

═══════════════════════════════════
CURRÍCULO
═══════════════════════════════════
${resumeSection}

═══════════════════════════════════
CRITÉRIOS ÉTICOS
═══════════════════════════════════
- NÃO considere idade, gênero, raça, religião, estado civil, foto, endereço ou qualquer atributo sensível
- Foque APENAS em critérios profissionais
- Se o currículo teve falha de leitura, NÃO penalize o candidato

Execute as 4 etapas e retorne a análise estruturada via tool calling.`;

    // ═══════════════════════════════════
    // AI CALL — OpenAI API (external)
    // ═══════════════════════════════════
    let fullAnalysis: any;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000); // 60s timeout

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
            { role: "system", content: "Você é um sistema enterprise de análise de candidatos. Execute análises rigorosas em 4 etapas. Responda SEMPRE usando tool calling com dados estruturados. Seja específico — cite dados reais do candidato em cada ponto." },
            { role: "user", content: prompt },
          ],
          tools: [
            {
              type: "function",
              function: {
                name: "enterprise_candidate_analysis",
                description: "Análise enterprise completa do candidato em 4 etapas com scores, parsing estruturado e explicação inteligente",
                parameters: {
                  type: "object",
                  properties: {
                    parsed_candidate: {
                      type: "object",
                      description: "Dados estruturados extraídos do candidato (Etapa 1)",
                      properties: {
                        detected_area: { type: "string", description: "Área principal de atuação do candidato" },
                        detected_seniority: { type: "string", enum: ["junior", "pleno", "senior", "gestor", "executivo"], description: "Senioridade estimada" },
                        estimated_years: { type: "number", description: "Anos de experiência estimados" },
                        detected_skills: { type: "array", items: { type: "string" }, description: "Skills e ferramentas detectadas no currículo/perfil" },
                        key_experiences: { type: "array", items: { type: "string" }, description: "Experiências mais relevantes (cargo + empresa + contexto)" },
                        has_entrepreneurial_exp: { type: "boolean", description: "Candidato tem experiência como fundador/CEO/sócio/consultor" },
                      },
                      required: ["detected_area", "detected_seniority", "estimated_years", "detected_skills", "key_experiences", "has_entrepreneurial_exp"],
                    },
                    parsed_job: {
                      type: "object",
                      description: "Dados estruturados da vaga (Etapa 2)",
                      properties: {
                        job_area: { type: "string", description: "Área principal da vaga" },
                        expected_seniority: { type: "string", enum: ["junior", "pleno", "senior", "gestor", "executivo"], description: "Senioridade esperada" },
                        required_skills: { type: "array", items: { type: "string" }, description: "Skills obrigatórias" },
                        desired_skills: { type: "array", items: { type: "string" }, description: "Skills desejáveis" },
                      },
                      required: ["job_area", "expected_seniority", "required_skills", "desired_skills"],
                    },
                    score_total: { type: "number", description: "Score final ponderado (0-100)" },
                    score_experience: { type: "number", description: "Score experiência profissional (0-100, peso 30%)" },
                    score_required_skills: { type: "number", description: "Score skills obrigatórias (0-100, peso 25%)" },
                    score_seniority: { type: "number", description: "Score match de senioridade (0-100, peso 20%)" },
                    score_resume_context: { type: "number", description: "Score contexto currículo (0-100, peso 15%)" },
                    score_desired_skills: { type: "number", description: "Score skills desejáveis (0-100, peso 10%)" },
                    summary: { type: "string", description: "Resumo de 2-3 frases com dados específicos do candidato" },
                    strengths: { type: "array", items: { type: "string" }, description: "3-5 pontos fortes com evidências concretas" },
                    gaps: { type: "array", items: { type: "string" }, description: "2-4 lacunas ou pontos de atenção" },
                    risks: { type: "array", items: { type: "string" }, description: "1-3 riscos para a contratação" },
                    recommendation: {
                      type: "string",
                      enum: ["fortemente_recomendado", "recomendado", "considerar", "nao_recomendado"],
                      description: "fortemente_recomendado (>=85), recomendado (70-84), considerar (50-69), nao_recomendado (<50)",
                    },
                  },
                  required: [
                    "parsed_candidate", "parsed_job",
                    "score_total", "score_experience", "score_required_skills", "score_seniority", "score_resume_context", "score_desired_skills",
                    "summary", "strengths", "gaps", "risks", "recommendation"
                  ],
                  additionalProperties: false,
                },
              },
            },
          ],
          tool_choice: { type: "function", function: { name: "enterprise_candidate_analysis" } },
        }),
      });

      clearTimeout(timeout);

      if (!response.ok) {
        const errText = await response.text();
        console.error("OpenAI API error:", response.status, errText);

        if (response.status === 429) {
          return new Response(JSON.stringify({ error: "Limite de requisições da API OpenAI excedido. Tente novamente em alguns instantes." }), {
            status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (response.status === 402 || response.status === 403) {
          return new Response(JSON.stringify({ error: "Créditos/acesso insuficientes na API OpenAI." }), {
            status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Fallback: save as pending
        const pending = await savePendingAnalysis(supabase, application_id, `OpenAI API error: ${response.status}`);
        return new Response(JSON.stringify({ success: true, analysis: pending, fallback: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const aiData = await response.json();
      const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
      if (!toolCall) {
        const pending = await savePendingAnalysis(supabase, application_id, "No tool call in AI response");
        return new Response(JSON.stringify({ success: true, analysis: pending, fallback: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const analysis = JSON.parse(toolCall.function.arguments);

      // Verify score calculation
      const calculatedTotal = Math.round(
        (analysis.score_experience * 0.30) +
        (analysis.score_required_skills * 0.25) +
        (analysis.score_seniority * 0.20) +
        (analysis.score_resume_context * 0.15) +
        (analysis.score_desired_skills * 0.10)
      );
      const finalScore = Math.min(100, analysis.score_total || calculatedTotal);

      fullAnalysis = {
        type: "ai_comprehensive",
        version: "enterprise_v2",
        score: finalScore,
        score_experience: analysis.score_experience,
        score_required_skills: analysis.score_required_skills,
        score_seniority: analysis.score_seniority,
        score_resume_context: analysis.score_resume_context,
        score_desired_skills: analysis.score_desired_skills,
        score_skills: analysis.score_required_skills,
        score_education: Math.round((analysis.score_resume_context + analysis.score_desired_skills) / 2),
        score_behavioral: analysis.score_desired_skills,
        parsed_candidate: analysis.parsed_candidate,
        parsed_job: analysis.parsed_job,
        summary: analysis.summary,
        strengths: analysis.strengths,
        gaps: analysis.gaps,
        risks: analysis.risks || [],
        recommendation: analysis.recommendation,
        resume_parse_status: resumeParseStatus,
        resume_text_extracted: resumeTextExtracted,
        extraction_method: extractionMethod,
        analysis_type: "partial_analysis",
        processed_at: new Date().toISOString(),
      };

      if (resumeTextExtracted && skillResponses.length > 0) {
        fullAnalysis.analysis_type = "full_analysis";
      } else if (resumeTextExtracted || skillResponses.length > 0) {
        fullAnalysis.analysis_type = "partial_analysis";
      } else {
        fullAnalysis.analysis_type = "profile_only";
      }

      // Save to database
      const { error: updateError } = await supabase
        .from("applications")
        .update({ ai_score: finalScore, ai_analysis: fullAnalysis, updated_at: new Date().toISOString() })
        .eq("id", application_id);

      if (updateError) throw updateError;

    } catch (aiError) {
      // Fallback: if AI fails completely, save as pending
      if (aiError instanceof DOMException && aiError.name === "AbortError") {
        console.error("OpenAI API timeout");
        fullAnalysis = await savePendingAnalysis(supabase, application_id, "API timeout after 60s");
      } else {
        console.error("AI call failed:", aiError);
        fullAnalysis = await savePendingAnalysis(supabase, application_id, aiError instanceof Error ? aiError.message : "Unknown AI error");
      }
      return new Response(JSON.stringify({ success: true, analysis: fullAnalysis, fallback: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, analysis: fullAnalysis }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-candidate error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
