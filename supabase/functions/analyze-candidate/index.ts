import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import JSZip from "npm:jszip@3.10.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ═══════════════════════════════════════════════
// Resume text extraction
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

// DOCX extraction: unzip and pull text from document.xml + headers/footers
async function extractDocxText(bytes: Uint8Array): Promise<string> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const targets = Object.keys(zip.files).filter((name) =>
      name === "word/document.xml" ||
      /^word\/(header|footer)\d*\.xml$/.test(name)
    );
    if (targets.length === 0) return "";
    const parts: string[] = [];
    for (const name of targets) {
      const xml = await zip.files[name].async("string");
      // Convert paragraph/line breaks to spaces, then strip tags
      const withBreaks = xml
        .replace(/<w:tab[^>]*\/>/g, " ")
        .replace(/<w:br[^>]*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n");
      const stripped = withBreaks.replace(/<[^>]+>/g, "");
      const decoded = stripped
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_: string, n: string) => String.fromCharCode(parseInt(n, 10)));
      parts.push(decoded);
    }
    return parts.join("\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  } catch (e) {
    console.error("DOCX extraction failed:", e);
    return "";
  }
}

function validateExtractedText(text: string): { isValid: boolean; wordCount: number } {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(w => w.length > 1);
  const kws = ["experiência","formação","educação","habilidade","objetivo","profissional","cargo","empresa","graduação","curso","certificação","contato","competência","trabalho","resumo","perfil","idioma","experience","education","skills","professional"];
  const lower = text.toLowerCase();
  return { isValid: words.length >= 15 && kws.some(k => lower.includes(k)), wordCount: words.length };
}

function getMimeType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  return { pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }[ext] || "application/octet-stream";
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// Gemini multimodal extraction fallback (level 2)
async function extractWithGemini(bytes: Uint8Array, fileName: string, timeoutMs = 35000): Promise<string> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return "";
  const mime = getMimeType(fileName);
  if (mime === "application/octet-stream") return "";
  // Skip large files to avoid slow base64 + multimodal calls
  if (bytes.length > 4 * 1024 * 1024) {
    console.warn("Resume too large for Gemini fallback, skipping:", bytes.length);
    return "";
  }

  try {
    const base64 = bytesToBase64(bytes);
    const dataUrl = `data:${mime};base64,${base64}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        max_tokens: 2000,
        messages: [
          { role: "system", content: "Extraia o texto do currículo de forma resumida e estruturada (contato, resumo, experiências com cargo/empresa/datas, formação, skills). Seja conciso, sem comentários." },
          {
            role: "user",
            content: [
              { type: "text", text: "Extraia o texto deste currículo." },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });
    clearTimeout(timeout);
    if (!response.ok) {
      console.error("Gemini extraction error:", response.status, await response.text());
      return "";
    }
    const data = await response.json();
    return (data.choices?.[0]?.message?.content || "").trim();
  } catch (e) {
    console.error("Gemini extraction failed:", e);
    return "";
  }
}

// ═══════════════════════════════════════════════
// AI Gateway call helper
// ═══════════════════════════════════════════════
async function callAI(systemPrompt: string, userPrompt: string, tools: any[], toolChoice: any, timeoutMs = 120000): Promise<any | null> {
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

// ═══════════════════════════════════════════════
// Fallback: Save pending analysis
// ═══════════════════════════════════════════════
// ═══════════════════════════════════════════════
// Local scoring fallback when AI is unavailable
// ═══════════════════════════════════════════════
function localScoring(
  job: any, profile: any, skills: any[], experience: any[], education: any[],
  skillResponses: any[], resumeTextExtracted: boolean, resumeParseStatus: string, extractionMethod: string,
) {
  const jobSkills = (job.skills || []).map((s: string) => s.toLowerCase());
  const candidateSkills = skills.map(s => s.skill_name.toLowerCase());
  const matchedSkills = jobSkills.filter((js: string) => candidateSkills.some(cs => cs.includes(js) || js.includes(cs)));
  const scoreRequiredSkills = jobSkills.length > 0 ? Math.round((matchedSkills.length / jobSkills.length) * 100) : 50;

  const totalYears = experience.reduce((sum: number, e: any) => {
    const start = e.start_date ? new Date(e.start_date).getTime() : 0;
    const end = e.is_current ? Date.now() : (e.end_date ? new Date(e.end_date).getTime() : Date.now());
    return sum + Math.max(0, (end - start) / (365.25 * 24 * 60 * 60 * 1000));
  }, 0);
  const scoreExperience = Math.min(100, Math.round(totalYears * 15));

  const seniorityMap: Record<string, number> = { Estagio: 1, Junior: 2, Pleno: 3, Senior: 4, Especialista: 5, Gestor: 5 };
  const jobLevel = seniorityMap[job.experience_level] || 3;
  const candidateLevel = totalYears <= 1 ? 1 : totalYears <= 3 ? 2 : totalYears <= 6 ? 3 : totalYears <= 10 ? 4 : 5;
  const scoreSeniority = Math.max(0, 100 - Math.abs(jobLevel - candidateLevel) * 25);

  const scoreResumeContext = resumeTextExtracted ? 70 : (experience.length > 0 ? 50 : 20);
  const scoreDesiredSkills = Math.min(100, candidateSkills.length * 15);

  const total = Math.round(
    scoreExperience * 0.30 + scoreRequiredSkills * 0.25 +
    scoreSeniority * 0.20 + scoreResumeContext * 0.15 + scoreDesiredSkills * 0.10
  );

  const strengths: string[] = [];
  const gaps: string[] = [];
  if (matchedSkills.length > 0) strengths.push(`Skills compatíveis: ${matchedSkills.join(", ")}`);
  if (experience.length > 0) strengths.push(`${experience.length} experiência(s) profissional(is)`);
  if (education.length > 0) strengths.push(`Formação acadêmica registrada`);
  const missingSkills = jobSkills.filter((js: string) => !matchedSkills.includes(js));
  if (missingSkills.length > 0) gaps.push(`Skills não encontradas: ${missingSkills.join(", ")}`);

  const rec = total >= 80 ? "recomendado" : total >= 50 ? "considerar" : "nao_recomendado";

  return {
    type: "ai_comprehensive",
    version: "enterprise_v2",
    score: total,
    score_experience: scoreExperience,
    score_required_skills: scoreRequiredSkills,
    score_seniority: scoreSeniority,
    score_resume_context: scoreResumeContext,
    score_desired_skills: scoreDesiredSkills,
    score_skills: scoreRequiredSkills,
    score_education: education.length > 0 ? 60 : 20,
    score_behavioral: scoreDesiredSkills,
    summary: `Análise local (IA indisponível). Score baseado em dados do perfil${resumeTextExtracted ? " e currículo" : ""}.`,
    strengths,
    gaps,
    risks: ["Análise feita sem IA — reanalisar quando disponível"],
    recommendation: rec,
    resume_parse_status: resumeParseStatus,
    resume_text_extracted: resumeTextExtracted,
    extraction_method: extractionMethod,
    analysis_type: "local_fallback",
    processed_at: new Date().toISOString(),
  };
}

// ═══════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Auth check: allow either a valid user JWT, OR service-role key (used by reanalyze batch)
    const authHeader = req.headers.get("Authorization") ?? "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "");
    const isServiceRole = bearer && bearer === SERVICE_KEY;
    if (!isServiceRole) {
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
    }

    const { application_id } = await req.json();
    if (!application_id) throw new Error("application_id is required");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: app, error: appError } = await supabase
      .from("applications")
      .select("*, jobs(title, description, requirements, responsibilities, skills, experience_level, area, contract_type, is_remote, location, company_id)")
      .eq("id", application_id)
      .single();
    if (appError || !app) throw new Error("Application not found");

    // ═══ Check company plan AI limit ═══
    const companyId = (app as any).jobs?.company_id;
    
    // Fetch limit and current usage from new engine
    const { data: usageInfo, error: usageError } = await supabase
      .from("subscriptions")
      .select(`
        status,
        plans (
          plan_features (
            limit_value
          )
        )
      `)
      .eq("company_id", companyId)
      .eq("feature_key", "max_ai_analysis") // This filter is for plan_features via the relationship
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Since the join/filter in select is tricky with nested structures in supabase-js, 
    // let's do a more direct query for the specific feature limit
    const { data: featureLimitData } = await supabase
      .rpc('get_company_feature_limit', { p_company_id: companyId, p_feature_key: 'max_ai_analysis' });

    const { data: currentUsageData } = await supabase
      .from("feature_usage")
      .select("current_usage")
      .eq("company_id", companyId)
      .eq("feature_key", "max_ai_analysis")
      .maybeSingle();

    const limit = featureLimitData ? parseInt(featureLimitData) : 50; // default starter limit
    const used = currentUsageData?.current_usage || 0;

    if (used >= limit && limit < 999999) {
      return new Response(JSON.stringify({ error: "Limite de análises IA do plano atingido este mês.", limit_reached: true }), {
        status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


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

    // Resume extraction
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

        if (!fileError && fileData) {
          const fileBytes = new Uint8Array(await fileData.arrayBuffer());
          const isDocx = filePath.toLowerCase().endsWith(".docx") ||
            (fileBytes[0] === 0x50 && fileBytes[1] === 0x4b);

          let basicText = "";
          if (isDocx) {
            basicText = await extractDocxText(fileBytes);
            if (basicText) console.log("DOCX extracted, length:", basicText.length);
          } else {
            basicText = tryBasicTextExtraction(fileBytes, filePath);
          }
          const basicVal = validateExtractedText(basicText);

          if (basicVal.isValid && basicVal.wordCount >= 15) {
            resumeText = basicText.substring(0, 6000);
            resumeParseStatus = "parsed";
            resumeTextExtracted = true;
            extractionMethod = isDocx ? "docx_unzip" : "basic_text";
          } else {
            // Level 2: Gemini multimodal fallback (PDF only — Gemini doesn't accept docx)
            console.log("Basic extraction insufficient, trying Gemini fallback...");
            const canUseGemini = !isDocx; // Gemini image_url doesn't support docx
            const geminiText = canUseGemini ? await extractWithGemini(fileBytes, filePath) : "";
            const geminiVal = validateExtractedText(geminiText);
            if (geminiVal.isValid && geminiVal.wordCount >= 30) {
              resumeText = geminiText.substring(0, 8000);
              resumeParseStatus = "parsed";
              resumeTextExtracted = true;
              extractionMethod = "gemini_multimodal";
            } else {
              resumeParseStatus = "parse_failed";
              extractionMethod = "failed";
            }
          }
        } else {
          resumeParseStatus = "download_failed";
        }
      } catch (e) {
        console.error("Resume parse error:", e);
        resumeParseStatus = "parse_error";
      }
    }

    // Format data
    const levelMap: Record<string, string> = {
      nenhum: "Sem conhecimento", iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado",
      baixo: "Baixo", medio: "Médio", alto: "Alto", muito_alto: "Muito alto",
    };
    const skillResponsesText = skillResponses.length > 0
      ? skillResponses.map((sr: any) => `${sr.skill_name} (${sr.skill_type === "behavioral" ? "comportamental" : "técnica"}): ${levelMap[sr.skill_level] || sr.skill_level}`).join(", ")
      : "Nenhuma resposta";

    let resumeSection: string;
    if (resumeTextExtracted && resumeText.length > 0) {
      resumeSection = `TEXTO DO CURRÍCULO:\n${resumeText}`;
    } else if (resumeParseStatus === "parse_failed" || resumeParseStatus === "parse_error") {
      resumeSection = `⚠️ FALHA NA LEITURA DO CURRÍCULO. NÃO interprete como "sem experiência". Avalie com dados do perfil.`;
    } else {
      resumeSection = `Currículo não disponível. Avalie com dados do perfil cadastrado.`;
    }

    const prompt = `Você é um sistema enterprise de análise de candidatos. Execute 4 etapas:

ETAPA 1: PARSER DE CURRÍCULO — extraia experiências, senioridade, área, skills, tempo de experiência.
ETAPA 2: PARSER DA VAGA — extraia área, senioridade esperada, skills obrigatórias/desejáveis.
ETAPA 3: ENGINE DE MATCH — compare em 5 dimensões (cada uma pontua de 0 a 100):
  • Experiência (peso 30%): tempo + relevância da área. Se atuou na MESMA área da vaga, pontue 70-100.
  • Skills obrigatórias (peso 25%): % das skills da vaga que o candidato possui (explícitas ou inferidas pelo cargo).
  • Senioridade (peso 20%): aderência ao nível esperado.
  • Contexto currículo (peso 15%): qualidade/clareza das informações.
  • Skills desejáveis (peso 10%): plus.
ETAPA 4: EXPLICAÇÃO — resumo, pontos fortes, lacunas, riscos, recomendação.

REGRAS CRÍTICAS DE PONTUAÇÃO (NÃO VIOLE):
1. CEO/Fundador/Consultor/Freelancer/Empreendedor = experiência VÁLIDA e equivalente a CLT. NUNCA penalize ausência de carteira assinada.
2. SUPERQUALIFICAÇÃO NÃO É REPROVAÇÃO: se o candidato tem MAIS senioridade do que a vaga exige (ex: Gerente aplicando para Assistente), o score_seniority deve ficar entre 60-80 (não abaixo de 60). Mencione "possível overqualification" como RISCO, não como lacuna técnica.
3. Se o candidato atuou em cargo IGUAL ou SUPERIOR ao da vaga na mesma área, score_experience MÍNIMO = 70 e score_required_skills MÍNIMO = 65 (a experiência prática supre skills explícitas).
4. PISO DE SCORE: se o candidato tem experiência clara na área da vaga + skills básicas compatíveis, score_total NUNCA deve ser inferior a 50. Scores abaixo de 30 só para candidatos sem qualquer aderência (área completamente diferente E sem skills relevantes).
5. Skills inferidas contam: ex. "Gerente Administrativo" implica Pacote Office, organização, comunicação, gestão de rotinas — não exija que estejam listadas literalmente.
6. Se currículo falhou, use perfil cadastrado e seja generoso com benefício da dúvida (não atribua score < 40 por falta de dados).
7. Coerência: o resumo deve REFLETIR o score. Se o resumo diz "experiência relevante", "pontos fortes" e "conhecimento adequado", o score NÃO pode ser baixo (<40). Revise antes de retornar.


DADOS DA VAGA:
- Título: ${job.title} | Área: ${job.area || "N/E"} | Nível: ${job.experience_level || "N/E"}
- Contrato: ${job.contract_type || "N/E"} | Remoto: ${job.is_remote ? "Sim" : "Não"}
- Descrição: ${job.description || "N/D"}
- Requisitos: ${job.requirements?.join("; ") || "N/E"}
- Skills: ${job.skills?.join(", ") || "N/E"}

CANDIDATO:
- Nome: ${profile?.full_name || "N/I"} | Cidade: ${profile?.city || "N/I"}
- Bio: ${profile?.bio || "N/D"}
- Skills autoavaliação: ${skillResponsesText}
- Carta: ${coverLetter || "Não enviada"}
- Habilidades: ${skills.map(s => `${s.skill_name} (${s.proficiency_level || "N/I"})`).join(", ") || "Nenhuma"}
- Experiência: ${experience.map(e => `${e.title} @ ${e.company_name}${e.is_current ? " (atual)" : ""}`).join("; ") || "Nenhuma"}
- Formação: ${education.map(e => `${e.degree} - ${e.institution}`).join("; ") || "Nenhuma"}
- Certificações: ${certifications.map(c => `${c.name} (${c.issuing_organization || ""})`).join(", ") || "Nenhuma"}

CURRÍCULO:
${resumeSection}

Retorne análise via tool calling.`;

    const tools = [{
      type: "function",
      function: {
        name: "enterprise_candidate_analysis",
        description: "Análise enterprise completa do candidato",
        parameters: {
          type: "object",
          properties: {
            parsed_candidate: {
              type: "object",
              properties: {
                detected_area: { type: "string" },
                detected_seniority: { type: "string", enum: ["junior", "pleno", "senior", "gestor", "executivo"] },
                estimated_years: { type: "number" },
                detected_skills: { type: "array", items: { type: "string" } },
                key_experiences: { type: "array", items: { type: "string" } },
                has_entrepreneurial_exp: { type: "boolean" },
              },
              required: ["detected_area", "detected_seniority", "estimated_years", "detected_skills", "key_experiences", "has_entrepreneurial_exp"],
            },
            parsed_job: {
              type: "object",
              properties: {
                job_area: { type: "string" },
                expected_seniority: { type: "string", enum: ["junior", "pleno", "senior", "gestor", "executivo"] },
                required_skills: { type: "array", items: { type: "string" } },
                desired_skills: { type: "array", items: { type: "string" } },
              },
              required: ["job_area", "expected_seniority", "required_skills", "desired_skills"],
            },
            score_total: { type: "number" },
            score_experience: { type: "number" },
            score_required_skills: { type: "number" },
            score_seniority: { type: "number" },
            score_resume_context: { type: "number" },
            score_desired_skills: { type: "number" },
            summary: { type: "string" },
            strengths: { type: "array", items: { type: "string" } },
            gaps: { type: "array", items: { type: "string" } },
            risks: { type: "array", items: { type: "string" } },
            recommendation: { type: "string", enum: ["fortemente_recomendado", "recomendado", "considerar", "nao_recomendado"] },
          },
          required: ["parsed_candidate", "parsed_job", "score_total", "score_experience", "score_required_skills", "score_seniority", "score_resume_context", "score_desired_skills", "summary", "strengths", "gaps", "risks", "recommendation"],
          additionalProperties: false,
        },
      },
    }];

    const analysis = await callAI(
      "Você é um sistema enterprise de análise de candidatos. Execute análises rigorosas. Responda SEMPRE usando tool calling. Cite dados reais do candidato.",
      prompt,
      tools,
      { type: "function", function: { name: "enterprise_candidate_analysis" } },
    );

    let fullAnalysis: any;

    if (analysis) {
      // ═══ Sanity guards: corrige inconsistências comuns da IA ═══
      const clamp = (n: any, min = 0, max = 100) => Math.max(min, Math.min(max, Number(n) || 0));
      analysis.score_experience = clamp(analysis.score_experience);
      analysis.score_required_skills = clamp(analysis.score_required_skills);
      analysis.score_seniority = clamp(analysis.score_seniority);
      analysis.score_resume_context = clamp(analysis.score_resume_context);
      analysis.score_desired_skills = clamp(analysis.score_desired_skills);

      const summaryText = String(analysis.summary || "").toLowerCase();
      const positiveSignals = /(experiência relevante|pontos fortes|conhecimento|destaque|adequad|compatível|aderente|qualificad|sólida|forte)/i.test(summaryText);
      const negativeSignals = /(sem experiência|não atende|incompatível|inadequad|sem qualquer|nenhuma aderência)/i.test(summaryText);
      const candidateSeniorityHigher = /(senioridade superior|overqualif|mais experiente|acima do nível|acima da vaga|gerente|gestor|coordenador|diretor)/i.test(summaryText) && !negativeSignals;

      // Floor 1: superqualificação não derruba senioridade abaixo de 60
      if (candidateSeniorityHigher && analysis.score_seniority < 60) {
        analysis.score_seniority = 60;
      }

      // Floor 2: se a IA mesma diz que tem experiência relevante, experiência >= 60
      if (positiveSignals && !negativeSignals && analysis.score_experience < 60) {
        analysis.score_experience = 60;
      }

      // Floor 3: se há sinais positivos sem negativos e a área foi detectada igual à da vaga, skills obrigatórias >= 55
      const sameArea = analysis.parsed_candidate?.detected_area && analysis.parsed_job?.job_area &&
        String(analysis.parsed_candidate.detected_area).toLowerCase().includes(String(analysis.parsed_job.job_area).toLowerCase().split(/\s+/)[0] || "___");
      if (positiveSignals && !negativeSignals && sameArea && analysis.score_required_skills < 55) {
        analysis.score_required_skills = 55;
      }

      const calculatedTotal = Math.round(
        (analysis.score_experience * 0.30) + (analysis.score_required_skills * 0.25) +
        (analysis.score_seniority * 0.20) + (analysis.score_resume_context * 0.15) +
        (analysis.score_desired_skills * 0.10)
      );
      let finalScore = Math.min(100, calculatedTotal);

      // Floor 4: piso de 50 quando há sinais positivos claros e nenhum negativo
      if (positiveSignals && !negativeSignals && finalScore < 50) {
        finalScore = 50;
      }

      // Recalibra recommendation com base no score final corrigido
      let recommendation = analysis.recommendation;
      if (finalScore >= 80) recommendation = "fortemente_recomendado";
      else if (finalScore >= 65) recommendation = "recomendado";
      else if (finalScore >= 45) recommendation = "considerar";
      else recommendation = "nao_recomendado";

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
        recommendation,
        resume_parse_status: resumeParseStatus,
        resume_text_extracted: resumeTextExtracted,
        extraction_method: extractionMethod,
        analysis_type: (resumeTextExtracted && skillResponses.length > 0) ? "full_analysis" : (resumeTextExtracted || skillResponses.length > 0) ? "partial_analysis" : "profile_only",
        processed_at: new Date().toISOString(),
      };

      fullAnalysis.ai_status = "completed";
      fullAnalysis.ai_processed_at = new Date().toISOString();

      await supabase
        .from("applications")
        .update({ ai_score: finalScore, ai_analysis: fullAnalysis, updated_at: new Date().toISOString() })
        .eq("id", application_id);

      // Auto-advance to "Triagem IA" stage if still in initial stage
      try {
        if (companyId) {
          const { data: stages } = await supabase
            .from("pipeline_stages")
            .select("id, name, is_default_initial, order_index")
            .eq("company_id", companyId)
            .eq("is_active", true)
            .order("order_index", { ascending: true });

          const initialStage = stages?.find((s: any) => s.is_default_initial);
          const triagemStage = stages?.find((s: any) => /triagem\s*ia/i.test(s.name));

          const currentStageId = (app as any).stage_id;
          const isInInitial = !currentStageId || (initialStage && currentStageId === initialStage.id);

          if (triagemStage && isInInitial) {
            await supabase
              .from("applications")
              .update({ stage_id: triagemStage.id, updated_at: new Date().toISOString() })
              .eq("id", application_id);
          }
        }
      } catch (e) {
        console.warn("Auto-advance to Triagem IA failed:", e);
      }
    } else {
      // AI failed: DO NOT overwrite the existing skill_score analysis with a misleading "local" one.
      // Just attach a failure marker so the UI can show "Análise IA falhou" and a manual retry button.
      const { data: existing } = await supabase
        .from("applications")
        .select("ai_analysis, ai_score")
        .eq("id", application_id)
        .single();

      const existingAnalysis: any = (existing?.ai_analysis as any) || {};
      const merged = {
        ...existingAnalysis,
        ai_status: "failed",
        ai_error: "Serviço de IA temporariamente indisponível. Você pode reanalisar manualmente.",
        ai_last_attempt_at: new Date().toISOString(),
      };

      await supabase
        .from("applications")
        .update({ ai_analysis: merged, updated_at: new Date().toISOString() })
        .eq("id", application_id);

      return new Response(
        JSON.stringify({ error: "AI_SERVICE_UNAVAILABLE", ai_status: "failed" }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Increment AI usage counter
    if (companyId) {
      await supabase.rpc('increment_feature_usage', { 
        company_id: companyId, 
        feature_key: 'max_ai_analysis',
        increment_val: 1
      });
      
      // Also update legacy company_plans for backward compatibility
      await supabase
        .from("company_plans")
        .update({ 
          ai_analyses_used: (used + 1), 
          updated_at: new Date().toISOString() 
        })
        .eq("company_id", companyId);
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
