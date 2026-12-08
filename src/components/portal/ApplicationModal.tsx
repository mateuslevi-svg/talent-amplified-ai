import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Upload, X, FileText, Loader2, AlertCircle, CheckCircle2, ChevronRight, ChevronLeft, Clock, Check } from "lucide-react";
import { calculateSkillScore } from "@/lib/skillScore";
import { checkProfileCompleteness, type ProfileCheckResult } from "@/lib/profileCompleteness";
import ProfileIncompleteAlert from "./ProfileIncompleteAlert";
import AssessmentQuiz, { type QuizQuestion, type QuizResult } from "./AssessmentQuiz";
import BehavioralAssessment from "./BehavioralAssessment";
import { Progress } from "@/components/ui/progress";

const TECHNICAL_LEVELS = [
  { value: "nenhum", label: "Não possuo conhecimento" },
  { value: "iniciante", label: "Iniciante" },
  { value: "intermediario", label: "Intermediário" },
  { value: "avancado", label: "Avançado" },
] as const;

const BEHAVIORAL_LEVELS = [
  { value: "baixo", label: "Baixo" },
  { value: "medio", label: "Médio" },
  { value: "alto", label: "Alto" },
  { value: "muito_alto", label: "Muito alto" },
] as const;

const SOFT_SKILLS = new Set([
  "comunicação", "liderança", "proatividade", "organização",
  "trabalho em equipe", "criatividade", "pensamento estratégico",
  "perfil analítico", "adaptabilidade", "gestão de tempo",
  "relacionamento interpessoal", "empatia", "resiliência",
  "colaboração", "flexibilidade", "iniciativa", "ética",
  "responsabilidade", "comprometimento", "negociação",
]);

const isBehavioral = (skill: string) => SOFT_SKILLS.has(skill.toLowerCase().trim());

const getSkillQuestion = (skill: string) =>
  isBehavioral(skill)
    ? `Como você avalia sua habilidade em ${skill}?`
    : `Qual seu nível de conhecimento em ${skill}?`;

const getSkillLevels = (skill: string) =>
  isBehavioral(skill) ? BEHAVIORAL_LEVELS : TECHNICAL_LEVELS;

const ACCEPTED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const ACCEPTED_EXTENSIONS = ".pdf,.doc,.docx";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

interface SkillResponse {
  skill_name: string;
  skill_level: string;
  skill_type: "technical" | "behavioral";
}

interface ApplicationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  jobTitle: string;
  companyName: string;
  skills: string[];
  userId: string;
}

type Step = "profile_check" | "resume_skills" | "assessment" | "behavioral" | "cover_letter";

const ALL_STEPS: { id: Step; label: string }[] = [
  { id: "profile_check", label: "Perfil" },
  { id: "resume_skills", label: "Currículo & Skills" },
  { id: "assessment", label: "Avaliação" },
  { id: "behavioral", label: "Perfil Comportamental" },
  { id: "cover_letter", label: "Finalizar" },
];

const ApplicationModal = ({
  open,
  onOpenChange,
  jobId,
  jobTitle,
  companyName,
  skills,
  userId,
}: ApplicationModalProps) => {
  const [step, setStep] = useState<Step>("profile_check");
  const [profileCheck, setProfileCheck] = useState<ProfileCheckResult | null>(null);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [requiresBehavioralAssessment, setRequiresBehavioralAssessment] = useState(false);
  const [behavioralAttemptId, setBehavioralAttemptId] = useState<string | null>(null);

  // Resume & skills
  const [coverLetter, setCoverLetter] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [skillResponses, setSkillResponses] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Assessment
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const validSkills = (skills || [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .filter((s, i, arr) => arr.indexOf(s) === i);

  // Check profile on open
  useEffect(() => {
    if (open && userId) {
      setCheckingProfile(true);
      checkProfileCompleteness(userId).then((result) => {
        setProfileCheck(result);
        setCheckingProfile(false);
        if (result.isComplete) {
          setStep("resume_skills");
        }
      });
    }
  }, [open, userId]);

  // Check whether this job requests the behavioral assessment step
  useEffect(() => {
    if (open && jobId) {
      supabase
        .from("jobs")
        .select("requires_behavioral_assessment")
        .eq("id", jobId)
        .single()
        .then(({ data }) => {
          setRequiresBehavioralAssessment(!!(data as any)?.requires_behavioral_assessment);
        });
    }
  }, [open, jobId]);

  const STEPS = ALL_STEPS.filter((s) => s.id !== "behavioral" || requiresBehavioralAssessment);

  // Load quiz questions when entering assessment step
  useEffect(() => {
    if (step === "assessment" && quizQuestions.length === 0 && !loadingQuestions) {
      loadQuizQuestions();
    }
  }, [step]);

  const loadQuizQuestions = async () => {
    setLoadingQuestions(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-assessment", {
        body: { job_id: jobId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const questions = data.questions || [];
      if (questions.length === 0) {
        console.warn("[ApplicationModal] AI returned 0 questions");
        toast.error("Não foi possível gerar perguntas. Tente novamente.");
      }
      setQuizQuestions(questions);
    } catch (err: any) {
      console.error("[ApplicationModal] Failed to load quiz:", err);
      toast.error("Erro ao gerar avaliação: " + (err.message || "Tente novamente."));
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrors((prev) => ({ ...prev, resume: "Formato não permitido. Envie PDF, DOC ou DOCX." }));
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setErrors((prev) => ({ ...prev, resume: "O arquivo deve ter no máximo 10 MB." }));
      return;
    }
    setResumeFile(file);
    setErrors((prev) => { const { resume, ...rest } = prev; return rest; });
  };

  const removeFile = () => {
    setResumeFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const setSkillLevel = (skill: string, level: string) => {
    setSkillResponses((prev) => ({ ...prev, [skill]: level }));
    setErrors((prev) => { const { [`skill_${skill}`]: _, ...rest } = prev; return rest; });
  };

  const validateResumeSkills = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!resumeFile) newErrors.resume = "O currículo é obrigatório.";
    validSkills.forEach((skill) => {
      if (!skillResponses[skill]) newErrors[`skill_${skill}`] = "Selecione seu nível.";
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNextFromResumeSkills = async () => {
    if (!validateResumeSkills()) return;
    
    // Log step transition
    try {
      await (supabase.from("application_audit_logs" as any) as any).insert({
        candidate_id: userId,
        job_id: jobId,
        status: "success",
        step: "resume_skills_completed",
        metadata: { timestamp: new Date().toISOString() }
      });
    } catch (err) {
      console.error("Failed to log audit:", err);
    }
    
    setStep("assessment");
  };

  const handleQuizComplete = async (result: QuizResult) => {
    // Log assessment completion
    try {
      await (supabase.from("application_audit_logs" as any) as any).insert({
        candidate_id: userId,
        job_id: jobId,
        status: "success",
        step: "assessment_completed",
        metadata: { 
          quiz_status: result.status,
          questions_answered: result.questions_answered
        }
      });
    } catch (err) {
      console.error("Failed to log audit:", err);
    }
    
    setQuizResult(result);
    setStep(requiresBehavioralAssessment ? "behavioral" : "cover_letter");
  };

  const handleBehavioralComplete = (attemptId: string) => {
    setBehavioralAttemptId(attemptId);
    setStep("cover_letter");
  };

  const handleSubmit = async (retryCount = 0) => {
    if (!quizResult) {
      toast.error("Complete a avaliação antes de enviar.");
      return;
    }
    if (requiresBehavioralAssessment && !behavioralAttemptId) {
      toast.error("Complete a avaliação de perfil comportamental antes de enviar.");
      return;
    }

    setSubmitting(true);
    setSubmissionError(null);
    // Passo em execução, para o erro (e o log de auditoria) dizerem exatamente
    // onde a falha de rede/servidor aconteceu.
    let currentStep = "duplicate_check";
    try {
      // 1. Check duplicate
      const { data: existing } = await supabase
        .from("applications")
        .select("id")
        .eq("job_id", jobId)
        .eq("candidate_id", userId)
        .maybeSingle();

      if (existing) {
        toast.error("Você já se candidatou a esta vaga.");
        onOpenChange(false);
        return;
      }

      // 2. Upload resume
      currentStep = "resume_upload";
      const fileExt = resumeFile!.name.split(".").pop() || "pdf";
      const filePath = `${userId}/${jobId}_${Date.now()}.${fileExt}`;
      // Lê o arquivo para a memória antes de enviar: em celulares, um arquivo
      // escolhido de Downloads/Drive/WhatsApp pode deixar de ser legível no
      // meio do envio e o navegador reporta apenas "Failed to fetch".
      let resumeBody: Blob;
      try {
        resumeBody = new Blob([await resumeFile!.arrayBuffer()], { type: resumeFile!.type || "application/octet-stream" });
      } catch {
        throw new Error("Não foi possível ler o arquivo do currículo. Selecione o arquivo novamente (de preferência salvo no próprio celular) e tente de novo.");
      }
      const { error: uploadError } = await supabase.storage
        .from("resumes")
        .upload(filePath, resumeBody, { upsert: false, contentType: resumeFile!.type || undefined });
      if (uploadError) throw new Error("Erro ao enviar currículo: " + uploadError.message);

      // 3. Build skill responses
      const skillResponsesArray: SkillResponse[] = validSkills.map((skill) => ({
        skill_name: skill,
        skill_level: skillResponses[skill] || (isBehavioral(skill) ? "baixo" : "nenhum"),
        skill_type: isBehavioral(skill) ? "behavioral" : "technical",
      }));

      // 4. Calculate skill score
      const scoreBreakdown = calculateSkillScore(skillResponsesArray);

      // 5. Build evaluation data
      const evaluationData = {
        status: quizResult.status,
        questions: quizResult.questions,
        answers: quizResult.answers,
        started_at: quizResult.started_at,
        finished_at: quizResult.finished_at,
        time_used_seconds: quizResult.time_used_seconds,
        questions_answered: quizResult.questions_answered,
        questions_total: quizResult.questions_total,
      };

      // 6. Get default initial stage for this company
      currentStep = "stage_lookup";
      // Se a consulta falhar (rede instável), tenta de novo em vez de seguir
      // em silêncio sem etapa; se ainda assim falhar, o banco define a etapa
      // inicial (trigger fn_set_application_default_stage).
      let initialStage: { id: string; name: string } | null = null;
      for (let attempt = 0; attempt < 3 && !initialStage; attempt++) {
        const { data: jobData } = await supabase.from("jobs").select("company_id").eq("id", jobId).single();
        if (!jobData?.company_id) continue;
        const { data: stageRow } = await supabase
          .from("pipeline_stages")
          .select("id, name")
          .eq("company_id", jobData.company_id)
          .order("is_default_initial", { ascending: false })
          .order("order_index", { ascending: true })
          .limit(1)
          .single();
        if (stageRow) initialStage = stageRow as any;
      }

      // 7. Insert application
      currentStep = "application_insert";
      const insertData: any = {
        job_id: jobId,
        candidate_id: userId,
        cover_letter: coverLetter.trim() || null,
        resume_snapshot_url: filePath,
        skill_responses: skillResponsesArray,
        ai_score: scoreBreakdown.score_total,
        ai_analysis: {
          score: scoreBreakdown.score_total,
          score_tecnico: scoreBreakdown.score_tecnico,
          score_comportamental: scoreBreakdown.score_comportamental,
          score_base: scoreBreakdown.score_base,
          total_skills_avaliadas: scoreBreakdown.total_skills_avaliadas,
          type: "skill_score",
        },
        evaluation_data: evaluationData,
        stage_id: initialStage?.id || null,
        behavioral_attempt_id: requiresBehavioralAssessment ? behavioralAttemptId : null,
      };

      // Only add stage name if it's one of the allowed enum values
      const validEnumStages = [
        "candidatura_recebida",
        "triagem_automatica",
        "analise_rh",
        "teste_tecnico",
        "entrevista",
        "proposta",
        "contratado",
        "reprovado"
      ];

      const stageName = initialStage?.name?.toLowerCase().replace(/\s+/g, "_");
      if (stageName && validEnumStages.includes(stageName)) {
        insertData.stage = stageName;
      } else {
        insertData.stage = "candidatura_recebida";
      }

      const { data: insertedApp, error: insertError } = await supabase
        .from("applications")
        .insert(insertData)
        .select("id")
        .single();

      if (insertError) throw insertError;

      // Log success
      try {
        await (supabase.from("application_audit_logs" as any) as any).insert({
          candidate_id: userId,
          job_id: jobId,
          status: "success",
          step: "final_submission",
          metadata: { application_id: insertedApp?.id, retries: retryCount }
        });
      } catch (logErr) {
        console.error("Failed to log success audit:", logErr);
      }

      // 7. Trigger assessment + AI candidate analysis async (don't wait)
      if (insertedApp) {
        supabase.functions.invoke("analyze-assessment", {
          body: { application_id: insertedApp.id },
        }).catch((err) => console.error("Assessment analysis failed:", err));

        // Auto-trigger full AI analysis (does not block submission)
        supabase.functions.invoke("analyze-candidate", {
          body: { application_id: insertedApp.id },
        }).catch((err) => console.error("AI candidate analysis failed:", err));
      }

      toast.success("Candidatura enviada com sucesso!");
      resetForm();
      onOpenChange(false);
    } catch (err: any) {
      console.error("[ApplicationModal] Error:", err);
      
      // Automatic retry logic (up to 2 retries with exponential backoff)
      if (retryCount < 2 && !err.message?.includes("duplicate key")) {
        const nextRetry = retryCount + 1;
        const delay = Math.pow(2, nextRetry) * 1000;
        
        console.log(`Retrying submission (${nextRetry}/2) in ${delay}ms...`);
        
        // Log retry attempt
        try {
          await (supabase.from("application_audit_logs" as any) as any).insert({
            candidate_id: userId,
            job_id: jobId,
            status: "retrying",
            step: "submission_process",
            metadata: { retry_count: nextRetry, error: err.message, failed_step: currentStep }
          });
        } catch (lErr) {}

        setTimeout(() => handleSubmit(nextRetry), delay);
        return;
      }

      // Log failure if no more retries or specific error
      try {
        await (supabase.from("application_audit_logs" as any) as any).insert({
          candidate_id: userId,
          job_id: jobId,
          status: "failed",
          step: "submission_process",
          error_message: err.message || "Unknown error",
          metadata: { 
            error_stack: err.stack,
            failed_step: currentStep,
            step_at_failure: step,
            total_retries: retryCount
          }
        });
      } catch (logErr) {
        console.error("Failed to log failure audit:", logErr);
      }

      // Extraindo mensagem de erro mais amigável se possível
      let errorMessage = "Erro ao enviar candidatura. Por favor, tente novamente.";
      
      if (err.message?.includes("duplicate key")) {
        errorMessage = "Você já se candidatou a esta vaga anteriormente.";
      } else if (err.message?.includes("storage")) {
        errorMessage = "Erro ao enviar o arquivo do currículo. Verifique sua conexão.";
      } else if (/failed to fetch|networkerror|load failed/i.test(err.message || "")) {
        const where: Record<string, string> = {
          duplicate_check: "ao verificar sua candidatura",
          resume_upload: "ao enviar o currículo",
          stage_lookup: "ao preparar a candidatura",
          application_insert: "ao salvar a candidatura",
        };
        errorMessage = `Falha de conexão ${where[currentStep] || "ao enviar"}. Verifique sua internet e tente novamente${currentStep === "resume_upload" ? "; se persistir, tente anexar o currículo em outro formato ou salvo no celular" : ""}. Suas respostas da avaliação foram mantidas.`;
      } else if (err.message) {
        errorMessage = `Erro: ${err.message}`;
      }
      
      setSubmissionError(errorMessage);
      toast.error(errorMessage, {
        description: "Se o problema persistir, entre em contato com o suporte.",
        duration: 5000,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCoverLetter("");
    setResumeFile(null);
    setSkillResponses({});
    setErrors({});
    setQuizQuestions([]);
    setQuizResult(null);
    setBehavioralAttemptId(null);
    setStep("profile_check");
    setProfileCheck(null);
    setSubmissionError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = (value: boolean) => {
    if (!value) resetForm();
    onOpenChange(value);
  };

  const currentStepIndex = STEPS.findIndex((s) => s.id === step);
  const stepProgress = ((currentStepIndex + 1) / STEPS.length) * 100;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg">
            Candidatar-se: {jobTitle}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">Empresa: {companyName}</p>
        </DialogHeader>

        {/* Step indicator */}
        {step !== "profile_check" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              {STEPS.filter(s => s.id !== "profile_check").map((s, i) => (
                <span
                  key={s.id}
                  className={`text-[10px] font-medium ${
                    s.id === step ? "text-primary" : currentStepIndex > STEPS.findIndex(st => st.id === s.id) ? "text-primary/60" : "text-muted-foreground"
                  }`}
                >
                  {i + 1}. {s.label}
                </span>
              ))}
            </div>
            <Progress value={stepProgress} className="h-1" />
          </div>
        )}

        <div className="pt-2">
          {/* STEP: Profile check */}
          {step === "profile_check" && (
            checkingProfile ? (
              <div className="flex flex-col items-center py-8">
                <Loader2 className="mb-2 h-6 w-6 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Verificando perfil...</p>
              </div>
            ) : profileCheck && !profileCheck.isComplete ? (
              <ProfileIncompleteAlert
                missingFields={profileCheck.missingFields}
                percentage={profileCheck.percentage}
                onClose={() => handleClose(false)}
                jobId={jobId}
              />
            ) : null
          )}

          {/* STEP: Resume & Skills */}
          {step === "resume_skills" && (
            <div className="space-y-6">
              {/* Resume Upload */}
              <div>
                <label className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <FileText className="h-4 w-4" />
                  Anexar currículo <span className="text-destructive">*</span>
                </label>
                <p className="mb-2 text-xs text-muted-foreground">PDF, DOC, DOCX · Máximo: 10 MB</p>

                {!resumeFile ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border bg-secondary/30 px-4 py-6 transition-colors hover:border-primary/40"
                  >
                    <Upload className="h-6 w-6 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Clique para selecionar</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                    <FileText className="h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{resumeFile.name}</p>
                      <p className="text-xs text-muted-foreground">{(resumeFile.size / 1024 / 1024).toFixed(2)} MB</p>
                    </div>
                    <button type="button" onClick={removeFile} className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <input ref={fileInputRef} type="file" accept={ACCEPTED_EXTENSIONS} onChange={handleFileChange} className="hidden" />
                {errors.resume && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-destructive">
                    <AlertCircle className="h-3.5 w-3.5" />{errors.resume}
                  </p>
                )}
              </div>

              {/* Skills */}
              {validSkills.length > 0 && (
                <div>
                  <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    Autoavaliação de habilidades
                  </h3>
                  <p className="mb-4 text-xs text-muted-foreground">Responda com sinceridade.</p>
                  <div className="space-y-3">
                    {validSkills.map((skill) => {
                      const levels = getSkillLevels(skill);
                      return (
                        <div key={skill} className="rounded-lg border border-border bg-card p-3">
                          <label className="mb-1.5 block text-sm font-medium text-foreground">{getSkillQuestion(skill)}</label>
                          <Select value={skillResponses[skill] || ""} onValueChange={(val) => setSkillLevel(skill, val)}>
                            <SelectTrigger className="w-full"><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              {levels.map((level) => (
                                <SelectItem key={level.value} value={level.value}>{level.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {errors[`skill_${skill}`] && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-destructive">
                              <AlertCircle className="h-3 w-3" />{errors[`skill_${skill}`]}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button variant="outline" onClick={() => handleClose(false)}>Cancelar</Button>
                <Button onClick={handleNextFromResumeSkills}>
                  Próximo: Avaliação
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP: Assessment quiz */}
          {step === "assessment" && (
            <AssessmentQuiz
              questions={quizQuestions}
              onComplete={handleQuizComplete}
              loading={loadingQuestions}
            />
          )}

          {/* STEP: Behavioral profile assessment */}
          {step === "behavioral" && (
            <BehavioralAssessment source={{ type: "application", jobId, userId }} onComplete={handleBehavioralComplete} />
          )}

          {/* STEP: Cover letter + submit */}
          {step === "cover_letter" && (
            <div className="space-y-6">
              {/* Quiz result summary */}
              {quizResult && (
                <div className="rounded-xl border border-border bg-secondary/30 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    Avaliação {quizResult.status === "completed" ? "finalizada" : "encerrada por tempo"}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-background p-2">
                      <p className="text-muted-foreground">Respondidas</p>
                      <p className="font-bold text-foreground">{quizResult.questions_answered}/{quizResult.questions_total}</p>
                    </div>
                    <div className="rounded-lg bg-background p-2">
                      <p className="text-muted-foreground">Tempo</p>
                      <p className="font-bold text-foreground">{quizResult.time_used_seconds}s</p>
                    </div>
                    <div className="rounded-lg bg-background p-2">
                      <p className="text-muted-foreground">Status</p>
                      <p className="font-bold text-foreground">{quizResult.status === "completed" ? <Check className="h-4 w-4 text-[hsl(142,71%,45%)]" /> : <Clock className="h-4 w-4 text-amber-500" />}</p>
                    </div>
                  </div>
                </div>
              )}

              {requiresBehavioralAssessment && behavioralAttemptId && (
                <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-sm font-semibold text-foreground">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Avaliação de perfil comportamental concluída
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-foreground">
                  Carta de apresentação <span className="text-muted-foreground font-normal">(opcional)</span>
                </label>
                <Textarea
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  rows={4}
                  placeholder="Conte resumidamente por que você combina com esta vaga..."
                  maxLength={2000}
                />
                <p className="mt-1 text-right text-xs text-muted-foreground">{coverLetter.length}/2000</p>
              </div>

              {submissionError && (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4" />
                  <p>{submissionError}</p>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button variant="outline" onClick={() => handleClose(false)} disabled={submitting}>Cancelar</Button>
                <Button onClick={() => handleSubmit(0)} disabled={submitting} variant={submissionError ? "destructive" : "default"}>
                  {submitting ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Enviando...</>
                  ) : submissionError ? (
                    "Tentar novamente"
                  ) : (
                    "Enviar candidatura"
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ApplicationModal;
