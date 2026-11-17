import { Badge } from "@/components/ui/badge";

const LIKERT_LABEL: Record<number, string> = {
  1: "Discordo totalmente", 2: "Discordo", 3: "Neutro", 4: "Concordo", 5: "Concordo totalmente",
};

interface QuestionnaireViewerProps {
  technicalQuiz: any;
  selfAssessment: any;
  behavioralItems: any[] | null;
  behavioralResponses: Record<string, number> | null;
  behavioralVersionNumber: number | null;
  calculationRule: string | null;
}

const QuestionnaireViewer = ({ technicalQuiz, selfAssessment, behavioralItems, behavioralResponses, behavioralVersionNumber, calculationRule }: QuestionnaireViewerProps) => {
  const questions = technicalQuiz?.questions || [];
  const answers = technicalQuiz?.answers || {};
  const answeredCount = questions.filter((q: any) => answers[q.id] !== undefined).length;
  const withGabarito = questions.filter((q: any) => q.type === "practical");
  const correctCount = withGabarito.filter((q: any) => answers[q.id] === q.correct_answer).length;

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-border bg-secondary/30 p-3 text-xs text-muted-foreground">
        {questions.length} perguntas no questionário técnico/situacional · {answeredCount} respondidas · {questions.length - answeredCount} sem resposta
        {withGabarito.length > 0 && <> · {correctCount}/{withGabarito.length} corretas (questões com gabarito)</>}
      </div>

      <div>
        <h3 className="mb-2 font-heading text-sm font-bold text-foreground">Questionário técnico e situacional</h3>
        {questions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Esta avaliação não tem o retrato original do questionário preservado (dado mais antigo que a instrumentação atual) — não é possível exibir perguntas/alternativas aqui.</p>
        ) : (
          <div className="space-y-3">
            {questions.map((q: any) => {
              const userAnswer = answers[q.id];
              const option = q.options?.find((o: any) => o.value === userAnswer);
              const correctOption = q.options?.find((o: any) => o.value === q.correct_answer);
              return (
                <div key={q.id} className="rounded-lg border border-border p-3 text-sm">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">{q.type === "practical" ? "Técnica (gabarito)" : "Situacional (pesos)"}</Badge>
                    <span className="text-xs text-muted-foreground">Competência: {q.competency || "N/I"}</span>
                  </div>
                  <p className="font-medium text-foreground">{q.text}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Resposta do colaborador: <strong className="text-foreground">{option ? option.label : "Não respondida"}</strong>
                  </p>
                  {q.type === "practical" ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Gabarito: <strong className="text-foreground">{correctOption ? correctOption.label : q.correct_answer}</strong>{" "}
                      — {userAnswer === q.correct_answer ? "correta (1/1)" : userAnswer ? "incorreta (0/1)" : "sem resposta (0/1)"}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Pontuação da alternativa escolhida: <strong className="text-foreground">{userAnswer ? `${q.answer_weights?.[userAnswer] ?? 0}/100` : "sem resposta (0/100)"}</strong> — critério: peso pré-definido por alternativa (0-100), sem IA na correção.
                    </p>
                  )}
                  {q.grading_criteria && <p className="mt-1 text-xs italic text-muted-foreground">Critério de correção: {q.grading_criteria}</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-2 font-heading text-sm font-bold text-foreground">Autoavaliação de competências</h3>
        {!selfAssessment?.skill_ratings?.length ? (
          <p className="text-sm text-muted-foreground">Não disponível.</p>
        ) : (
          <div className="space-y-2">
            {selfAssessment.skill_ratings.map((r: any, i: number) => (
              <div key={i} className="flex items-center justify-between rounded-lg border border-border p-2.5 text-sm">
                <span className="text-foreground">{r.skill} <span className="text-xs text-muted-foreground">({r.kind === "hard" ? "hard skill" : "soft skill"})</span></span>
                <Badge variant="outline" className="text-[10px] capitalize">{r.level} (autodeclarado)</Badge>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-2 font-heading text-sm font-bold text-foreground">Avaliação comportamental {behavioralVersionNumber ? `(versão ${behavioralVersionNumber})` : ""}</h3>
        {!behavioralItems?.length ? (
          <p className="text-sm text-muted-foreground">Não disponível — instrumento não respondido ou não publicado no momento desta avaliação.</p>
        ) : (
          <div className="space-y-2">
            {calculationRule && <p className="mb-2 text-xs italic text-muted-foreground">Regra de cálculo: {calculationRule}</p>}
            {behavioralItems.map((it: any) => (
              <div key={it.id} className="flex items-center justify-between rounded-lg border border-border p-2.5 text-sm">
                <span className="text-foreground">[{it.dimension}] {it.statement}</span>
                <Badge variant="outline" className="shrink-0 text-[10px]">
                  {behavioralResponses?.[it.id] ? LIKERT_LABEL[behavioralResponses[it.id]] : "Não respondida"}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default QuestionnaireViewer;
