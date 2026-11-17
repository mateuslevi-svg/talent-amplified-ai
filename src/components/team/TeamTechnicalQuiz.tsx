import { AlertTriangle, Loader2 } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export interface TeamQuizQuestion {
  id: number;
  text: string;
  type: "behavioral" | "practical";
  competency: string;
  grading_criteria: string;
  options: { label: string; value: string }[];
  correct_answer?: string;
  answer_weights?: Record<string, number>;
}

export interface TeamQuizState {
  questions: TeamQuizQuestion[];
  answers: Record<number, string>;
}

interface TeamTechnicalQuizProps {
  quiz: TeamQuizState | null;
  generating: boolean;
  saving: boolean;
  onAnswer: (questionId: number, value: string) => void;
  onContinue: () => void;
  onRetryGenerate: () => void;
}

const TeamTechnicalQuiz = ({ quiz, generating, saving, onAnswer, onContinue, onRetryGenerate }: TeamTechnicalQuizProps) => {
  if (generating) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Gerando questionário técnico para o cargo...</p>
      </div>
    );
  }

  if (!quiz || quiz.questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertTriangle className="mb-3 h-8 w-8 text-destructive" />
        <p className="text-sm font-semibold text-foreground">Não foi possível gerar o questionário</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetryGenerate}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const answeredCount = Object.keys(quiz.answers).length;
  const allAnswered = answeredCount >= quiz.questions.length;

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h3 className="font-heading text-base font-bold text-foreground">Questionário técnico e situacional</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Perguntas específicas para o seu cargo, geradas a partir do perfil de referência. {answeredCount}/{quiz.questions.length} respondidas.
        </p>
      </div>

      <div className="space-y-3">
        {quiz.questions.map((q, i) => (
          <div
            key={q.id}
            className={`rounded-xl border p-4 ${quiz.answers[q.id] ? "border-border bg-card" : "border-amber-400/40 bg-amber-400/5"}`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Pergunta {i + 1} de {quiz.questions.length}</span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">{q.competency}</span>
            </div>
            <p className="mb-3 text-sm font-medium leading-relaxed text-foreground">{q.text}</p>
            <RadioGroup
              value={quiz.answers[q.id] || ""}
              onValueChange={(val) => onAnswer(q.id, val)}
              className="space-y-2"
            >
              {q.options.map((opt) => (
                <div
                  key={opt.value}
                  className={`flex items-center gap-3 rounded-lg border p-3 transition-colors cursor-pointer ${
                    quiz.answers[q.id] === opt.value ? "border-primary bg-primary/5" : "border-border hover:border-primary/30 hover:bg-secondary/50"
                  }`}
                  onClick={() => onAnswer(q.id, opt.value)}
                >
                  <RadioGroupItem value={opt.value} id={`tq-${q.id}-${opt.value}`} />
                  <Label htmlFor={`tq-${q.id}-${opt.value}`} className="flex-1 cursor-pointer text-sm text-foreground">
                    {opt.label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>
        ))}
      </div>

      <div className="flex justify-end border-t border-border pt-4">
        <Button onClick={onContinue} disabled={!allAnswered || saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Continuar
        </Button>
      </div>
    </div>
  );
};

export default TeamTechnicalQuiz;
