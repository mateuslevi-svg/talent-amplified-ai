import { useState, useEffect, useRef, useCallback } from "react";
import { Clock, ChevronLeft, ChevronRight, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

export interface QuizQuestion {
  id: number;
  text: string;
  type: "behavioral" | "practical";
  options: { label: string; value: string }[];
  correct_answer?: string; // for practical questions
  answer_weights?: Record<string, number>; // for behavioral: value → score 0-100
}

export interface QuizResult {
  status: "completed" | "timeout";
  questions: QuizQuestion[];
  answers: Record<number, string>;
  started_at: string;
  finished_at: string;
  time_used_seconds: number;
  questions_answered: number;
  questions_total: number;
}

interface AssessmentQuizProps {
  questions: QuizQuestion[];
  onComplete: (result: QuizResult) => void;
  loading?: boolean;
}

const TOTAL_TIME_SECONDS = 300; // 5 minutes

const AssessmentQuiz = ({ questions, onComplete, loading }: AssessmentQuizProps) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [timeLeft, setTimeLeft] = useState(TOTAL_TIME_SECONDS);
  const [started, setStarted] = useState(false);
  const startedAtRef = useRef<string>("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasSubmittedRef = useRef(false);

  const submitQuiz = useCallback((status: "completed" | "timeout") => {
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    if (timerRef.current) clearInterval(timerRef.current);

    const result: QuizResult = {
      status,
      questions,
      answers,
      started_at: startedAtRef.current,
      finished_at: new Date().toISOString(),
      time_used_seconds: TOTAL_TIME_SECONDS - timeLeft,
      questions_answered: Object.keys(answers).length,
      questions_total: questions.length,
    };
    onComplete(result);
  }, [answers, timeLeft, questions, onComplete]);

  // Start timer
  const startQuiz = () => {
    startedAtRef.current = new Date().toISOString();
    setStarted(true);
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // Auto-submit on timeout
  useEffect(() => {
    if (started && timeLeft === 0) {
      submitQuiz("timeout");
    }
  }, [timeLeft, started, submitQuiz]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const setAnswer = (questionId: number, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleFinish = () => {
    submitQuiz("completed");
  };

  const timePercent = (timeLeft / TOTAL_TIME_SECONDS) * 100;
  const isUrgent = timeLeft <= 15;
  const question = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const progressPercent = ((currentIndex + 1) / questions.length) * 100;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Gerando avaliação personalizada para esta vaga...</p>
      </div>
    );
  }

  // No questions loaded after loading finished
  if (!loading && questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertTriangle className="mb-3 h-8 w-8 text-destructive" />
        <p className="text-sm font-semibold text-foreground">Erro ao gerar avaliação</p>
        <p className="mt-1 text-xs text-muted-foreground">Não foi possível carregar as perguntas. Feche o modal e tente novamente.</p>
      </div>
    );
  }

  // Pre-start screen
  if (!started) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
          <Clock className="h-7 w-7 text-primary" />
        </div>
        <h3 className="font-heading text-lg font-bold text-foreground">Avaliação Rápida</h3>
        <div className="mx-auto max-w-sm space-y-2 text-sm text-muted-foreground">
          <p>Você terá <strong className="text-foreground">5 minutos</strong> para responder <strong className="text-foreground">10 perguntas</strong>.</p>
          <p>A avaliação mede seu raciocínio sob pressão e conhecimento prático para a vaga.</p>
          <p className="text-xs">⏱ O cronômetro inicia ao clicar em "Iniciar". Respostas não marcadas serão consideradas em branco.</p>
        </div>
        <Button onClick={startQuiz} className="mt-2">
          Iniciar Avaliação
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Timer + Progress */}
      <div className="rounded-xl border border-border bg-secondary/30 p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className={`h-4 w-4 ${isUrgent ? "text-destructive animate-pulse" : "text-muted-foreground"}`} />
            <span className={`font-mono text-sm font-bold ${isUrgent ? "text-destructive" : "text-foreground"}`}>
              {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, "0")}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">
            {answeredCount}/{questions.length} respondidas
          </span>
        </div>
        <Progress
          value={timePercent}
          className={`h-1.5 ${isUrgent ? "[&>div]:bg-destructive" : ""}`}
        />
      </div>

      {/* Question progress */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          Pergunta {currentIndex + 1} de {questions.length}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
          question.type === "behavioral"
            ? "bg-[hsl(280,60%,50%)]/10 text-[hsl(280,60%,50%)]"
            : "bg-primary/10 text-primary"
        }`}>
          {question.type === "behavioral" ? "Comportamental" : "Prática"}
        </span>
      </div>

      <Progress value={progressPercent} className="h-1" />

      {/* Question */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="mb-4 text-sm font-medium leading-relaxed text-foreground">{question.text}</p>

        <RadioGroup
          value={answers[question.id] || ""}
          onValueChange={(val) => setAnswer(question.id, val)}
          className="space-y-2"
        >
          {question.options.map((opt) => (
            <div
              key={opt.value}
              className={`flex items-center gap-3 rounded-lg border p-3 transition-colors cursor-pointer ${
                answers[question.id] === opt.value
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/30 hover:bg-secondary/50"
              }`}
              onClick={() => setAnswer(question.id, opt.value)}
            >
              <RadioGroupItem value={opt.value} id={`q${question.id}-${opt.value}`} />
              <Label htmlFor={`q${question.id}-${opt.value}`} className="flex-1 cursor-pointer text-sm text-foreground">
                {opt.label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      {/* Navigation */}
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

        {/* Question dots */}
        <div className="flex gap-1">
          {questions.map((q, i) => (
            <button
              key={q.id}
              onClick={() => setCurrentIndex(i)}
              className={`h-2 w-2 rounded-full transition-colors ${
                i === currentIndex
                  ? "bg-primary"
                  : answers[q.id]
                  ? "bg-primary/40"
                  : "bg-muted-foreground/20"
              }`}
            />
          ))}
        </div>

        {currentIndex < questions.length - 1 ? (
          <Button
            size="sm"
            onClick={() => setCurrentIndex((p) => p + 1)}
          >
            Próxima
            <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={handleFinish}
            className="gap-1.5"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Finalizar
          </Button>
        )}
      </div>

      {/* Urgent warning */}
      {isUrgent && timeLeft > 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Tempo quase esgotado! As respostas marcadas serão salvas automaticamente.
        </div>
      )}
    </div>
  );
};

export default AssessmentQuiz;
