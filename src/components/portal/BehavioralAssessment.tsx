import { useState, useEffect, useCallback } from "react";
import { Loader2, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Pencil, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface BehavioralItem {
  id: string;
  item_code: string;
  dimension: "D" | "I" | "S" | "C";
  order_index: number;
  statement: string;
}

interface StartAttemptResult {
  attempt_id: string;
  status: "in_progress" | "completed";
  version_id: string;
  version_number: number;
  methodology_notes: string;
  items: BehavioralItem[];
  responses: Record<string, number>;
  started_at: string;
  completed_at: string | null;
}

const LIKERT_OPTIONS = [
  { value: 1, label: "Discordo totalmente" },
  { value: 2, label: "Discordo" },
  { value: 3, label: "Neutro" },
  { value: 4, label: "Concordo" },
  { value: 5, label: "Concordo totalmente" },
];

const likertLabel = (value: number | undefined) =>
  LIKERT_OPTIONS.find((o) => o.value === value)?.label || "Não respondida";

type BehavioralSource =
  | { type: "application"; jobId: string; userId: string }
  | { type: "team"; participationId: string };

interface BehavioralAssessmentProps {
  source: BehavioralSource;
  onComplete: (attemptId: string) => void;
}

type Phase = "loading" | "error" | "intro" | "reuse_confirm" | "questions" | "review";

const BehavioralAssessment = ({ source, onComplete }: BehavioralAssessmentProps) => {
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<StartAttemptResult | null>(null);
  const [responses, setResponses] = useState<Record<string, number>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [confirmingReuse, setConfirmingReuse] = useState(false);

  const loadAttempt = useCallback(async () => {
    setPhase("loading");
    setErrorMessage(null);
    try {
      const { data, error } = source.type === "team"
        ? await (supabase.rpc as any)("start_team_behavioral_attempt", { p_participation_id: source.participationId })
        : await (supabase.rpc as any)("start_behavioral_attempt", { p_job_id: source.jobId });
      if (error) throw error;
      const result = data as StartAttemptResult;
      setAttempt(result);
      setResponses(result.responses || {});
      if (result.status === "completed") {
        setPhase("reuse_confirm");
      } else {
        setPhase("intro");
      }
    } catch (err: any) {
      console.error("[BehavioralAssessment] start attempt failed:", err);
      const msg = err?.message || "";
      let friendly = "Não foi possível carregar a avaliação comportamental. Tente novamente.";
      if (msg.includes("no_published_version")) {
        friendly = source.type === "team"
          ? "A avaliação comportamental ainda não está disponível (nenhuma versão publicada do instrumento). Esta etapa pode ser pulada por enquanto."
          : "A avaliação comportamental ainda não está disponível para esta vaga. Você pode continuar sua candidatura normalmente.";
      }
      setErrorMessage(friendly);
      setPhase("error");
    }
  }, [source]);

  useEffect(() => {
    loadAttempt();
  }, [loadAttempt]);

  const items = attempt?.items || [];
  const answeredCount = Object.keys(responses).length;
  const allAnswered = items.length > 0 && answeredCount >= items.length;
  const currentItem = items[currentIndex];

  const saveAnswer = async (itemId: string, value: number) => {
    if (!attempt) return;
    setResponses((prev) => ({ ...prev, [itemId]: value }));
    setSaving(true);
    try {
      const { error } = await (supabase.rpc as any)("save_behavioral_responses", {
        p_attempt_id: attempt.attempt_id,
        p_responses: [{ item_id: itemId, value }],
      });
      if (error) throw error;
    } catch (err: any) {
      console.error("[BehavioralAssessment] save_behavioral_responses failed:", err);
      toast.error("Não foi possível salvar sua resposta. Verifique sua conexão e tente novamente.", {
        action: { label: "Tentar novamente", onClick: () => saveAnswer(itemId, value) },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReuse = async () => {
    if (!attempt) return;
    setConfirmingReuse(true);
    try {
      if (source.type === "application") {
        try {
          await (supabase.from("application_audit_logs" as any) as any).insert({
            candidate_id: source.userId,
            job_id: source.jobId,
            status: "success",
            step: "behavioral_assessment_reused",
            metadata: {
              attempt_id: attempt.attempt_id,
              version_number: attempt.version_number,
              original_completed_at: attempt.completed_at,
            },
          });
        } catch (logErr) {
          console.error("Failed to log reuse audit:", logErr);
        }
      }
      onComplete(attempt.attempt_id);
    } finally {
      setConfirmingReuse(false);
    }
  };

  const handleFinish = async () => {
    if (!attempt) return;
    setFinishing(true);
    try {
      const { data, error } = await (supabase.rpc as any)("complete_behavioral_attempt", {
        p_attempt_id: attempt.attempt_id,
      });
      if (error) throw error;
      toast.success("Avaliação de perfil comportamental concluída!");
      onComplete(attempt.attempt_id);
      void data;
    } catch (err: any) {
      console.error("[BehavioralAssessment] complete_behavioral_attempt failed:", err);
      const msg = err?.message || "";
      if (msg.includes("incomplete_responses")) {
        toast.error("Ainda há afirmações sem resposta. Revise antes de finalizar.");
        setPhase("review");
      } else {
        toast.error("Não foi possível concluir a avaliação agora. Tente novamente em instantes.");
      }
    } finally {
      setFinishing(false);
    }
  };

  // ───────────────────────────── Loading ─────────────────────────────
  if (phase === "loading") {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Carregando avaliação de perfil comportamental...</p>
      </div>
    );
  }

  // ───────────────────────────── Error ─────────────────────────────
  if (phase === "error") {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertTriangle className="mb-3 h-8 w-8 text-destructive" />
        <p className="text-sm font-semibold text-foreground">Avaliação indisponível</p>
        <p className="mt-1 max-w-sm text-xs text-muted-foreground">{errorMessage}</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={loadAttempt}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  // ───────────────────────────── Reuse confirmation ─────────────────────────────
  if (phase === "reuse_confirm" && attempt) {
    const completedDate = attempt.completed_at
      ? new Date(attempt.completed_at).toLocaleDateString("pt-BR")
      : "";
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
          <ShieldCheck className="h-7 w-7 text-primary" />
        </div>
        <h3 className="font-heading text-lg font-bold text-foreground">Você já respondeu esta avaliação</h3>
        <div className="mx-auto max-w-sm space-y-2 text-sm text-muted-foreground">
          <p>
            Você concluiu a avaliação de perfil comportamental (metodologia versão {attempt.version_number}) em{" "}
            <strong className="text-foreground">{completedDate}</strong>.
          </p>
          <p>Podemos reaproveitar esse resultado para esta candidatura, sem precisar responder novamente.</p>
          <p className="text-xs">Como a metodologia ainda está em desenvolvimento, não é possível refazer a mesma versão da avaliação.</p>
        </div>
        <Button onClick={handleConfirmReuse} disabled={confirmingReuse} className="mt-2">
          {confirmingReuse ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Reaproveitar resultado para esta candidatura
        </Button>
      </div>
    );
  }

  // ───────────────────────────── Intro ─────────────────────────────
  if (phase === "intro" && attempt) {
    const resuming = answeredCount > 0;
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
          <Info className="h-7 w-7 text-primary" />
        </div>
        <h3 className="font-heading text-lg font-bold text-foreground">Perfil Comportamental</h3>
        <div className="mx-auto max-w-sm space-y-2 text-left text-sm text-muted-foreground">
          <p>
            Esta é uma avaliação <strong className="text-foreground">própria da Amplify Talentos, inspirada em dimensões comportamentais, ainda em desenvolvimento</strong>. Ela apoia a conversa na entrevista — não é um teste eliminatório.
          </p>
          <p>Apenas você, o RH da empresa responsável por esta vaga e a administração da plataforma podem consultar o resultado.</p>
          <p>Responda pensando no seu comportamento habitual no trabalho, não na resposta que você imagina ser "esperada".</p>
          <p className="text-xs">São 24 afirmações curtas, sem tempo limite. Você pode fechar esta página e continuar depois de onde parou.</p>
        </div>
        {resuming && (
          <p className="text-xs font-medium text-primary">
            Você já respondeu {answeredCount} de {items.length} afirmações. Vamos continuar de onde você parou.
          </p>
        )}
        <Button onClick={() => setPhase("questions")} className="mt-2">
          {resuming ? "Continuar avaliação" : "Começar avaliação"}
        </Button>
      </div>
    );
  }

  // ───────────────────────────── Questions ─────────────────────────────
  if (phase === "questions" && attempt && currentItem) {
    const progressPercent = ((currentIndex + 1) / items.length) * 100;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            Afirmação {currentIndex + 1} de {items.length}
          </span>
          <span className="text-xs text-muted-foreground">{answeredCount}/{items.length} respondidas</span>
        </div>
        <Progress value={progressPercent} className="h-1" />

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-4 text-sm font-medium leading-relaxed text-foreground">{currentItem.statement}</p>

          <RadioGroup
            value={responses[currentItem.id]?.toString() || ""}
            onValueChange={(val) => saveAnswer(currentItem.id, Number(val))}
            className="space-y-2"
          >
            {LIKERT_OPTIONS.map((opt) => (
              <div
                key={opt.value}
                className={`flex items-center gap-3 rounded-lg border p-3 transition-colors cursor-pointer ${
                  responses[currentItem.id] === opt.value
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/30 hover:bg-secondary/50"
                }`}
                onClick={() => saveAnswer(currentItem.id, opt.value)}
              >
                <RadioGroupItem value={opt.value.toString()} id={`bi-${currentItem.id}-${opt.value}`} />
                <Label htmlFor={`bi-${currentItem.id}-${opt.value}`} className="flex-1 cursor-pointer text-sm text-foreground">
                  {opt.label}
                </Label>
              </div>
            ))}
          </RadioGroup>
          {saving && (
            <p className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" /> Salvando resposta...
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((p) => p - 1)}
          >
            <ChevronLeft className="mr-1 h-3.5 w-3.5" />
            Anterior
          </Button>

          <div className="flex flex-wrap gap-1">
            {items.map((it, i) => (
              <button
                key={it.id}
                onClick={() => setCurrentIndex(i)}
                className={`h-2 w-2 rounded-full transition-colors ${
                  i === currentIndex ? "bg-primary" : responses[it.id] ? "bg-primary/40" : "bg-muted-foreground/20"
                }`}
              />
            ))}
          </div>

          {currentIndex < items.length - 1 ? (
            <Button size="sm" onClick={() => setCurrentIndex((p) => p + 1)}>
              Próxima
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button size="sm" onClick={() => setPhase("review")} className="gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Revisar
            </Button>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────────── Review ─────────────────────────────
  if (phase === "review" && attempt) {
    const missing = items.filter((it) => responses[it.id] === undefined);
    return (
      <div className="space-y-4">
        <div className="text-center">
          <h3 className="font-heading text-base font-bold text-foreground">Revise suas respostas</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Confira as afirmações abaixo. Você pode editar qualquer resposta antes de finalizar.
          </p>
        </div>

        {missing.length > 0 && (
          <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Faltam {missing.length} afirmaç{missing.length === 1 ? "ão" : "ões"} sem resposta. Responda todas para finalizar.
          </div>
        )}

        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {items.map((it, i) => (
            <div
              key={it.id}
              className={`flex items-start justify-between gap-2 rounded-lg border p-3 text-sm ${
                responses[it.id] === undefined ? "border-destructive/40 bg-destructive/5" : "border-border bg-card"
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-foreground">{it.statement}</p>
                <p className={`mt-1 text-xs font-medium ${responses[it.id] === undefined ? "text-destructive" : "text-primary"}`}>
                  {likertLabel(responses[it.id])}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCurrentIndex(i);
                  setPhase("questions");
                }}
                className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                aria-label="Editar resposta"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button variant="outline" onClick={() => { setCurrentIndex(0); setPhase("questions"); }}>
            Voltar às perguntas
          </Button>
          <Button onClick={handleFinish} disabled={!allAnswered || finishing}>
            {finishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Finalizar avaliação
          </Button>
        </div>
      </div>
    );
  }

  return null;
};

export default BehavioralAssessment;
