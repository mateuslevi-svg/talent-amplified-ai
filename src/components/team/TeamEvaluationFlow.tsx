import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, CheckCircle2, AlertTriangle, Upload, User, Briefcase, ListChecks, Brain, HeartHandshake, ClipboardCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import BehavioralAssessment from "@/components/portal/BehavioralAssessment";
import TeamTechnicalQuiz, { type TeamQuizState } from "./TeamTechnicalQuiz";

interface ParticipationState {
  participation_id: string;
  status: string;
  company_name: string;
  test_title: string;
  participant: { full_name: string; sector: string | null; role_title_input: string };
  job_profile: { role_title_input: string; reviewed_profile: any; generated_by: "gestor" | "colaborador"; assumptions: string[] };
  profile_confirmation: any;
  experience_confirmation: any;
  self_assessment: any;
  technical_quiz: TeamQuizState | null;
  interests: any;
  resume_url: string | null;
  behavioral: { attempt_id: string; status: string; completed_at: string | null } | null;
  behavioral_status: "pending" | "completed" | "skipped_unavailable" | "unknown_historical";
  behavioral_instrument_available: boolean;
  started_at: string | null;
  completed_at: string | null;
}

const STEPS = [
  { key: "profile", label: "Cargo atual", icon: Briefcase },
  { key: "experience", label: "Experiência", icon: User },
  { key: "self_assessment", label: "Autoavaliação", icon: ListChecks },
  { key: "quiz", label: "Questionário", icon: ClipboardCheck },
  { key: "behavioral", label: "Comportamental", icon: Brain },
  { key: "interests", label: "Interesses", icon: HeartHandshake },
  { key: "review", label: "Revisão", icon: CheckCircle2 },
] as const;

type StepKey = (typeof STEPS)[number]["key"];

const SKILL_LEVELS = [
  { value: "baixo", label: "Baixo" },
  { value: "medio", label: "Médio" },
  { value: "alto", label: "Alto" },
];

const INTEREST_QUESTIONS = [
  { key: "liked_activities", text: "Quais atividades do seu trabalho atual você mais gosta de fazer?", required: true },
  { key: "avoided_activities", text: "Há atividades que você prefere evitar ou tem menos afinidade? (opcional)", required: false },
  { key: "skills_to_develop", text: "Quais habilidades você gostaria de desenvolver? (opcional)", required: false },
  { key: "explore_roles_or_areas", text: "Há outra função ou área da empresa que te interessaria explorar? (opcional)", required: false },
  { key: "career_goals", text: "Quais são seus objetivos profissionais, no curto ou longo prazo? (opcional)", required: false },
] as const;

const WORK_STYLE_OPTIONS = [
  { value: "tecnica", label: "Atuação técnica/especialista" },
  { value: "lideranca", label: "Liderança/gestão de pessoas" },
  { value: "ambas", label: "As duas, dependendo do contexto" },
  { value: "ainda_nao_sei", label: "Ainda não sei" },
];

const TRAINING_OPENNESS_OPTIONS = [
  { value: "sim", label: "Sim, topo me capacitar ou migrar de função" },
  { value: "parcialmente", label: "Parcialmente, depende da oportunidade" },
  { value: "nao", label: "Não, prefiro seguir na função atual" },
  { value: "ainda_nao_sei", label: "Ainda não sei" },
];

interface TeamEvaluationFlowProps {
  initialState: ParticipationState;
  userId: string;
}

const TeamEvaluationFlow = ({ initialState, userId }: TeamEvaluationFlowProps) => {
  const [state, setState] = useState<ParticipationState>(initialState);
  const [step, setStep] = useState<StepKey>(() => {
    if (!initialState.profile_confirmation?.confirmed) return "profile";
    if (!initialState.experience_confirmation) return "experience";
    if (!initialState.self_assessment) return "self_assessment";
    return "quiz";
  });
  const [saving, setSaving] = useState(false);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);

  // Local draft fields
  const [profileComment, setProfileComment] = useState(state.profile_confirmation?.comment || "");
  const [experience, setExperience] = useState<any[]>([]);
  const [education, setEducation] = useState<any[]>([]);
  const [experienceNotes, setExperienceNotes] = useState(state.experience_confirmation?.notes || "");
  const [uploadingResume, setUploadingResume] = useState(false);
  const [skillRatings, setSkillRatings] = useState<Record<string, { level: string; comment: string }>>(
    () => {
      const initial: Record<string, { level: string; comment: string }> = {};
      (state.self_assessment?.skill_ratings || []).forEach((r: any) => { initial[r.skill] = { level: r.level, comment: r.comment || "" }; });
      return initial;
    }
  );
  const [interestAnswers, setInterestAnswers] = useState<Record<string, { answer: string; unsure: boolean }>>(() => {
    const initial: Record<string, { answer: string; unsure: boolean }> = {};
    (state.interests?.responses || []).forEach((r: any) => { initial[r.question_key] = { answer: r.answer || "", unsure: !!r.unsure }; });
    return initial;
  });
  const [workStylePreference, setWorkStylePreference] = useState<string>(state.interests?.work_style_preference || "");
  const [openToTraining, setOpenToTraining] = useState<string>(state.interests?.open_to_training || "");
  const [behavioralCatchup, setBehavioralCatchup] = useState(false);
  const [behavioralCatchupDone, setBehavioralCatchupDone] = useState(false);
  const [behavioralCatchupError, setBehavioralCatchupError] = useState<string | null>(null);
  const [behavioralCatchupSubmitting, setBehavioralCatchupSubmitting] = useState(false);

  const reviewedProfile = state.job_profile.reviewed_profile || {};
  const allSkills = useMemo(
    () => [
      ...(reviewedProfile.hard_skills || []).map((s: any) => ({ ...s, kind: "hard" })),
      ...(reviewedProfile.soft_skills || []).map((s: any) => ({ ...s, kind: "soft" })),
    ],
    [reviewedProfile]
  );

  useEffect(() => {
    if (step === "experience") {
      supabase.from("candidate_experience").select("*").eq("user_id", userId).then(({ data }) => setExperience(data || []));
      supabase.from("candidate_education").select("*").eq("user_id", userId).then(({ data }) => setEducation(data || []));
    }
  }, [step, userId]);

  const callSave = useCallback(async (stepName: string, data: any) => {
    const { data: result, error } = await (supabase.rpc as any)("save_team_participation_step", {
      p_participation_id: state.participation_id,
      p_step: stepName,
      p_data: data,
    });
    if (error) throw error;
    setState(result as ParticipationState);
    return result as ParticipationState;
  }, [state.participation_id]);

  const generateQuiz = useCallback(async () => {
    setGeneratingQuiz(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-team-quiz", { body: { participation_id: state.participation_id } });
      if (error) throw error;
      setState((prev) => ({ ...prev, technical_quiz: data.technical_quiz }));
    } catch (err) {
      console.error("generate-team-quiz failed:", err);
      toast.error("Não foi possível gerar o questionário técnico agora.");
    } finally {
      setGeneratingQuiz(false);
    }
  }, [state.participation_id]);

  useEffect(() => {
    if (step === "quiz" && !state.technical_quiz && !generatingQuiz) {
      generateQuiz();
    }
  }, [step, state.technical_quiz, generatingQuiz, generateQuiz]);

  const goNext = () => {
    const idx = STEPS.findIndex((s) => s.key === step);
    if (idx < STEPS.length - 1) setStep(STEPS[idx + 1].key);
  };

  const handleProfileContinue = async () => {
    setSaving(true);
    try {
      await callSave("profile_ack", { confirmed: true, comment: profileComment.trim() || null });
      goNext();
    } catch {
      toast.error("Não foi possível salvar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const handleResumeUpload = async (file: File) => {
    setUploadingResume(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${userId}/team_${state.participation_id}_${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("resumes").upload(path, file, { upsert: false });
      if (uploadError) throw uploadError;
      await callSave("resume_url", { resume_url: path });
      toast.success("Currículo anexado.");
    } catch (err) {
      console.error("resume upload failed:", err);
      toast.error("Não foi possível anexar o currículo.");
    } finally {
      setUploadingResume(false);
    }
  };

  const handleExperienceContinue = async () => {
    setSaving(true);
    try {
      await callSave("experience", {
        confirmed: true,
        notes: experienceNotes.trim() || null,
        experience_count: experience.length,
        education_count: education.length,
      });
      goNext();
    } catch {
      toast.error("Não foi possível salvar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const handleSelfAssessmentContinue = async () => {
    const missing = allSkills.some((s) => !skillRatings[s.name]?.level);
    if (missing) {
      toast.error("Avalie todas as competências listadas antes de continuar.");
      return;
    }
    setSaving(true);
    try {
      await callSave("self_assessment", {
        skill_ratings: allSkills.map((s) => ({ skill: s.name, kind: s.kind, level: skillRatings[s.name]?.level, comment: skillRatings[s.name]?.comment || null })),
      });
      goNext();
    } catch {
      toast.error("Não foi possível salvar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuizAnswer = async (questionId: number, value: string) => {
    setState((prev) => prev.technical_quiz ? { ...prev, technical_quiz: { ...prev.technical_quiz, answers: { ...prev.technical_quiz.answers, [questionId]: value } } } : prev);
    try {
      await callSave("quiz_answers", { answers: { ...(state.technical_quiz?.answers || {}), [questionId]: value } });
    } catch {
      toast.error("Não foi possível salvar sua resposta.");
    }
  };

  const handleInterestsContinue = async () => {
    setSaving(true);
    try {
      await callSave("interests", {
        responses: INTEREST_QUESTIONS.map((q) => ({
          question_key: q.key,
          question: q.text,
          answer: interestAnswers[q.key]?.unsure ? "" : (interestAnswers[q.key]?.answer || ""),
          unsure: !!interestAnswers[q.key]?.unsure,
        })),
        work_style_preference: workStylePreference || null,
        open_to_training: openToTraining || null,
      });
      goNext();
    } catch {
      toast.error("Não foi possível salvar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const handleBehavioralCatchupComplete = async () => {
    setBehavioralCatchupSubmitting(true);
    setBehavioralCatchupError(null);
    try {
      const { data, error } = await (supabase.rpc as any)("record_team_behavioral_catchup", { p_participation_id: state.participation_id });
      if (error) throw error;
      setState(data as ParticipationState);
      setBehavioralCatchupDone(true);
      toast.success("Etapa comportamental registrada. O RH poderá reanalisar com esse novo dado.");
    } catch (err: any) {
      console.error("record_team_behavioral_catchup failed:", err);
      const msg = err?.message || "";
      const friendly: Record<string, string> = {
        analysis_in_progress: "Há uma análise em andamento agora. Tente novamente em instantes — sua resposta comportamental já está salva.",
        behavioral_not_completed_yet: "A etapa comportamental ainda não foi concluída. Complete-a antes de confirmar.",
        no_catchup_pending: "Esta etapa já não está mais pendente — atualize a página.",
      };
      const key = Object.keys(friendly).find((k) => msg.includes(k));
      setBehavioralCatchupError(key ? friendly[key] : "Não foi possível registrar a etapa agora. Tente novamente.");
      toast.error("Não foi possível registrar a etapa agora.");
    } finally {
      setBehavioralCatchupSubmitting(false);
    }
  };

  const handleFinalize = async () => {
    setFinalizing(true);
    setFinalizeError(null);
    try {
      const result = await callSave("finalize", {});
      setState(result);
      try {
        await supabase.functions.invoke("analyze-team-evaluation", { body: { participation_id: state.participation_id } });
      } catch (analysisErr) {
        console.error("analyze-team-evaluation trigger failed (non-fatal):", analysisErr);
      }
    } catch (err: any) {
      console.error("finalize failed:", err);
      const msg = err?.message || "";
      const friendly: Record<string, string> = {
        incomplete_profile_confirmation: "Confirme os dados do cargo na primeira etapa.",
        incomplete_experience_confirmation: "Confirme sua experiência na etapa 2.",
        incomplete_self_assessment: "Complete a autoavaliação de competências.",
        incomplete_technical_quiz: "Responda todas as perguntas do questionário técnico.",
        incomplete_behavioral_assessment: "Conclua a avaliação comportamental.",
        incomplete_interests: "Responda as perguntas de interesses profissionais.",
      };
      const key = Object.keys(friendly).find((k) => msg.includes(k));
      setFinalizeError(key ? friendly[key] : "Não foi possível concluir agora. Tente novamente.");
    } finally {
      setFinalizing(false);
    }
  };

  // ───────────────────────────── Already finished ─────────────────────────────
  if (["responses_completed", "analyzing", "report_ready", "analysis_failed"].includes(state.status)) {
    const canCatchUpBehavioral = state.behavioral_status === "skipped_unavailable" && state.behavioral_instrument_available && !behavioralCatchupDone;
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
          <CheckCircle2 className="h-7 w-7 text-primary" />
        </div>
        <h3 className="font-heading text-lg font-bold text-foreground">Avaliação enviada</h3>
        <p className="mx-auto max-w-sm text-sm text-muted-foreground">
          Obrigado, {state.participant.full_name}. Suas respostas foram registradas e {state.company_name} poderá consultar o relatório com a análise e as recomendações.
        </p>
        {behavioralCatchupDone && (
          <p className="mx-auto max-w-sm rounded-lg bg-primary/10 p-3 text-xs text-primary">
            Etapa comportamental concluída. O RH pode reanalisar sua avaliação para incorporar esse resultado.
          </p>
        )}
        {canCatchUpBehavioral && (
          behavioralCatchup ? (
            behavioralCatchupError ? (
              <div className="mx-auto max-w-sm space-y-2 rounded-lg border border-dashed border-destructive/40 bg-destructive/5 p-3 text-left">
                <p className="flex items-center gap-2 text-xs text-destructive"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {behavioralCatchupError}</p>
                <p className="text-xs text-muted-foreground">Sua resposta comportamental já foi salva — não é preciso refazer o questionário comportamental, só confirmar de novo.</p>
                <Button size="sm" variant="outline" onClick={handleBehavioralCatchupComplete} disabled={behavioralCatchupSubmitting}>
                  {behavioralCatchupSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                  Tentar novamente
                </Button>
              </div>
            ) : (
              <div className="mx-auto max-w-md text-left">
                <BehavioralAssessment source={{ type: "team", participationId: state.participation_id }} onComplete={handleBehavioralCatchupComplete} />
              </div>
            )
          ) : (
            <div className="mx-auto max-w-sm space-y-2 rounded-lg border border-dashed border-border p-3">
              <p className="text-xs text-muted-foreground">
                A etapa de avaliação comportamental, que não estava disponível quando você respondeu, já pode ser completada — sem necessidade de refazer o restante.
              </p>
              <Button size="sm" variant="outline" onClick={() => setBehavioralCatchup(true)}>Completar agora</Button>
            </div>
          )
        )}
      </div>
    );
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div className="space-y-6">
      {/* Stepper */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const active = s.key === step;
          const done = i < stepIndex;
          return (
            <button
              key={s.key}
              onClick={() => setStep(s.key)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                active ? "bg-primary text-primary-foreground" : done ? "bg-primary/10 text-primary" : "bg-secondary/50 text-muted-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {s.label}
            </button>
          );
        })}
      </div>

      {/* STEP 1: profile */}
      {step === "profile" && (
        <div className="space-y-4">
          <h3 className="font-heading text-base font-bold text-foreground">Conferência do cargo atual</h3>
          {state.job_profile.generated_by === "colaborador" && (
            <p className="rounded-lg bg-secondary/40 p-2.5 text-xs text-muted-foreground">
              Este perfil de referência foi interpretado por IA a partir do cargo e das atividades que você informou. Revise e confirme se faz sentido.
            </p>
          )}
          <div className="rounded-xl border border-border bg-card p-4 text-sm">
            <p className="font-semibold text-foreground">{state.job_profile.role_title_input}</p>
            <p className="mt-1 text-muted-foreground">{reviewedProfile.objective}</p>
            {(reviewedProfile.responsibilities || []).length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
                {reviewedProfile.responsibilities.map((r: string, i: number) => <li key={i}>{r}</li>)}
              </ul>
            )}
          </div>
          {state.job_profile.generated_by === "colaborador" && state.job_profile.assumptions?.length > 0 && (
            <div className="rounded-lg bg-amber-400/10 p-3 text-xs text-amber-700">
              <p className="font-semibold">Premissas assumidas pela IA:</p>
              <ul className="mt-1 list-disc pl-4">{state.job_profile.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
            </div>
          )}
          <label className="flex items-start gap-2 text-sm text-foreground">
            <Checkbox
              checked={state.profile_confirmation?.confirmed === true || undefined}
              onCheckedChange={(v) => setState((prev) => ({ ...prev, profile_confirmation: { ...prev.profile_confirmation, confirmed: !!v } }))}
            />
            As informações acima correspondem ao meu cargo atual.
          </label>
          <Textarea
            placeholder="Algo a corrigir ou comentar sobre o cargo acima? (opcional)"
            value={profileComment}
            onChange={(e) => setProfileComment(e.target.value)}
          />
          <div className="flex justify-end">
            <Button onClick={handleProfileContinue} disabled={!state.profile_confirmation?.confirmed || saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Continuar
            </Button>
          </div>
        </div>
      )}

      {/* STEP 2: experience */}
      {step === "experience" && (
        <div className="space-y-4">
          <h3 className="font-heading text-base font-bold text-foreground">Experiência e formação</h3>
          <p className="text-sm text-muted-foreground">Reaproveitamos as informações do seu perfil. Confirme ou complemente abaixo.</p>
          <div className="space-y-2">
            {experience.length === 0 && education.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                Nenhuma experiência ou formação cadastrada no seu perfil ainda. Você pode anexar um currículo abaixo ou detalhar nos comentários.
              </p>
            ) : (
              <>
                {experience.map((e) => (
                  <div key={e.id} className="rounded-lg border border-border bg-card p-3 text-sm">
                    <p className="font-medium text-foreground">{e.title} @ {e.company_name}{e.is_current ? " (atual)" : ""}</p>
                  </div>
                ))}
                {education.map((e) => (
                  <div key={e.id} className="rounded-lg border border-border bg-card p-3 text-sm">
                    <p className="font-medium text-foreground">{e.degree} — {e.institution}</p>
                  </div>
                ))}
              </>
            )}
          </div>
          <div>
            <Label className="text-xs">Anexar currículo (opcional)</Label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                id="team-resume"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleResumeUpload(f); }}
              />
              <Button type="button" variant="outline" size="sm" disabled={uploadingResume} onClick={() => document.getElementById("team-resume")?.click()}>
                {uploadingResume ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-2 h-3.5 w-3.5" />}
                {state.resume_url ? "Substituir currículo" : "Anexar currículo"}
              </Button>
              {state.resume_url && <span className="text-xs text-muted-foreground">Currículo anexado</span>}
            </div>
          </div>
          <Textarea
            placeholder="Atividades ou experiências relevantes que não estão no seu perfil (opcional)"
            value={experienceNotes}
            onChange={(e) => setExperienceNotes(e.target.value)}
          />
          <div className="flex justify-end">
            <Button onClick={handleExperienceContinue} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Continuar
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: self assessment */}
      {step === "self_assessment" && (
        <div className="space-y-4">
          <h3 className="font-heading text-base font-bold text-foreground">Autoavaliação de competências</h3>
          <p className="text-sm text-muted-foreground">Avalie seu nível atual em cada competência do cargo. Isso é uma autodeclaração — será tratada como tal na análise.</p>
          <div className="space-y-3">
            {allSkills.map((s) => (
              <div key={s.name} className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm font-semibold text-foreground">{s.name} <span className="text-xs font-normal text-muted-foreground">({s.kind === "hard" ? "hard skill" : "soft skill"})</span></p>
                <Select value={skillRatings[s.name]?.level || ""} onValueChange={(v) => setSkillRatings((prev) => ({ ...prev, [s.name]: { ...prev[s.name], level: v } }))}>
                  <SelectTrigger className="mt-2"><SelectValue placeholder="Seu nível atual" /></SelectTrigger>
                  <SelectContent>
                    {SKILL_LEVELS.map((l) => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button onClick={handleSelfAssessmentContinue} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Continuar
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: quiz */}
      {step === "quiz" && (
        <TeamTechnicalQuiz
          quiz={state.technical_quiz}
          generating={generatingQuiz}
          saving={false}
          onAnswer={handleQuizAnswer}
          onContinue={goNext}
          onRetryGenerate={generateQuiz}
        />
      )}

      {/* STEP 5: behavioral */}
      {step === "behavioral" && (
        state.behavioral_instrument_available ? (
          <BehavioralAssessment source={{ type: "team", participationId: state.participation_id }} onComplete={() => goNext()} />
        ) : (
          <div className="space-y-4 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
            <p className="text-sm font-semibold text-foreground">Etapa indisponível no momento</p>
            <p className="mx-auto max-w-sm text-xs text-muted-foreground">
              Ainda não há uma versão publicada do instrumento de avaliação comportamental. Esta etapa será pulada.
            </p>
            <Button onClick={goNext}>Continuar</Button>
          </div>
        )
      )}

      {/* STEP 6: interests */}
      {step === "interests" && (
        <div className="space-y-4">
          <h3 className="font-heading text-base font-bold text-foreground">Interesses profissionais</h3>
          <p className="text-sm text-muted-foreground">
            Isto reflete seu desejo e percepção — não é avaliado como competência ou desempenho. Pode marcar "ainda não sei" quando não tiver uma resposta formada.
          </p>
          {INTEREST_QUESTIONS.map((q) => {
            const current = interestAnswers[q.key] || { answer: "", unsure: false };
            return (
              <div key={q.key}>
                <Label className="text-sm text-foreground">{q.text}</Label>
                <Textarea
                  className="mt-1"
                  value={current.answer}
                  disabled={current.unsure}
                  onChange={(e) => setInterestAnswers((prev) => ({ ...prev, [q.key]: { answer: e.target.value, unsure: false } }))}
                />
                {!q.required && (
                  <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={current.unsure}
                      onCheckedChange={(v) => setInterestAnswers((prev) => ({ ...prev, [q.key]: { answer: v ? "" : prev[q.key]?.answer || "", unsure: !!v } }))}
                    />
                    Ainda não sei
                  </label>
                )}
              </div>
            );
          })}
          <div>
            <Label className="text-sm text-foreground">Você se vê mais em uma atuação técnica/especialista ou em liderança? (opcional)</Label>
            <Select value={workStylePreference} onValueChange={setWorkStylePreference}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione (opcional)" /></SelectTrigger>
              <SelectContent>{WORK_STYLE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-sm text-foreground">Você estaria aberto(a) a se capacitar ou migrar de função, se fizesse sentido? (opcional)</Label>
            <Select value={openToTraining} onValueChange={setOpenToTraining}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione (opcional)" /></SelectTrigger>
              <SelectContent>{TRAINING_OPENNESS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex justify-end">
            <Button
              onClick={handleInterestsContinue}
              disabled={saving || !(interestAnswers[INTEREST_QUESTIONS[0].key]?.answer || "").trim()}
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Continuar
            </Button>
          </div>
        </div>
      )}

      {/* STEP 7: review */}
      {step === "review" && (
        <div className="space-y-4">
          <h3 className="font-heading text-base font-bold text-foreground">Revisão e conclusão</h3>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${state.profile_confirmation?.confirmed ? "text-primary" : "text-muted-foreground"}`} /> Cargo atual confirmado</li>
            <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${state.experience_confirmation ? "text-primary" : "text-muted-foreground"}`} /> Experiência e formação confirmadas</li>
            <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${state.self_assessment ? "text-primary" : "text-muted-foreground"}`} /> Autoavaliação de competências</li>
            <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${state.technical_quiz && Object.keys(state.technical_quiz.answers || {}).length >= (state.technical_quiz.questions?.length || 1) ? "text-primary" : "text-muted-foreground"}`} /> Questionário técnico e situacional</li>
            <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${!state.behavioral_instrument_available || state.behavioral?.status === "completed" ? "text-primary" : "text-muted-foreground"}`} /> Avaliação comportamental</li>
            <li className="flex items-center gap-2"><CheckCircle2 className={`h-4 w-4 ${state.interests ? "text-primary" : "text-muted-foreground"}`} /> Interesses profissionais</li>
          </ul>
          {finalizeError && (
            <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {finalizeError}
            </div>
          )}
          <div className="flex justify-end">
            <Button onClick={handleFinalize} disabled={finalizing}>
              {finalizing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Finalizar avaliação
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamEvaluationFlow;
