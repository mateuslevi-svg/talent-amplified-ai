import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, ChevronLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Progress } from "@/components/ui/progress";

// ─── Question definitions ───────────────────────────────────────────────
export interface Question {
  id: string;
  text: string;
  type: "choice" | "scale" | "yesno";
  options?: string[];
}

export interface Block {
  title: string;
  questions: Question[];
}

const BLOCKS: Block[] = [
  {
    title: "Perfil Profissional",
    questions: [
      { id: "q1", text: "Como você se considera no ambiente de trabalho?", type: "choice", options: ["Muito organizado", "Organizado", "Razoável", "Desorganizado"] },
      { id: "q2", text: "Você prefere trabalhar:", type: "choice", options: ["Em equipe", "Individualmente", "Ambos"] },
      { id: "q3", text: "Como você lida com pressão no trabalho?", type: "scale" },
      { id: "q4", text: "Você costuma cumprir prazos?", type: "choice", options: ["Sempre", "Quase sempre", "Às vezes", "Raramente"] },
      { id: "q5", text: "Qual dessas características mais combina com você?", type: "choice", options: ["Proativo", "Analítico", "Comunicativo", "Executor"] },
    ],
  },
  {
    title: "Experiência Profissional",
    questions: [
      { id: "q6", text: "Você já trabalhou na área da vaga pretendida?", type: "yesno" },
      { id: "q7", text: "Quantos anos de experiência você possui?", type: "choice", options: ["Nenhuma", "1 a 2 anos", "3 a 5 anos", "Mais de 5 anos"] },
      { id: "q8", text: "Você já liderou equipes?", type: "yesno" },
      { id: "q9", text: "Você já participou de metas ou indicadores de desempenho?", type: "yesno" },
      { id: "q10", text: "Como você avalia sua capacidade de resolver problemas?", type: "scale" },
    ],
  },
  {
    title: "Habilidades",
    questions: [
      { id: "q11", text: "Como você avalia sua comunicação?", type: "scale" },
      { id: "q12", text: "Como você avalia sua organização?", type: "scale" },
      { id: "q13", text: "Como você avalia sua capacidade de aprender coisas novas?", type: "scale" },
      { id: "q14", text: "Você tem facilidade com tecnologia e sistemas?", type: "choice", options: ["Sim", "Razoável", "Não"] },
      { id: "q15", text: "Como você lida com mudanças no trabalho?", type: "scale" },
    ],
  },
  {
    title: "Comportamento no Trabalho",
    questions: [
      { id: "q16", text: "Quando surge um problema, você costuma:", type: "choice", options: ["Resolver sozinho", "Pedir ajuda", "Esperar orientação"] },
      { id: "q17", text: "Você se considera uma pessoa proativa?", type: "choice", options: ["Sim", "Às vezes", "Não"] },
      { id: "q18", text: "Como você reage a feedbacks?", type: "choice", options: ["Muito bem", "Bem", "Com dificuldade"] },
      { id: "q19", text: "Você prefere ambientes de trabalho:", type: "choice", options: ["Dinâmicos", "Estruturados", "Ambos"] },
      { id: "q20", text: "Qual dessas atitudes mais representa você?", type: "choice", options: ["Tomar iniciativa", "Seguir processos", "Trabalhar em equipe"] },
    ],
  },
  {
    title: "Disponibilidade e Interesse",
    questions: [
      { id: "q21", text: "Você tem disponibilidade para trabalhar em horários flexíveis?", type: "yesno" },
      { id: "q22", text: "Você estaria disposto a aprender novas funções?", type: "yesno" },
      { id: "q23", text: "Você pretende crescer profissionalmente na empresa?", type: "choice", options: ["Sim", "Talvez", "Não"] },
      { id: "q24", text: "Qual seu nível de motivação para esta vaga?", type: "scale" },
      { id: "q25", text: "Se contratado, em quanto tempo você poderia começar?", type: "choice", options: ["Imediatamente", "Até 15 dias", "Até 30 dias"] },
    ],
  },
];

// ─── Scoring ─────────────────────────────────────────────────────────
export function calculateScores(responses: Record<string, string>) {
  const scoreMap: Record<string, number> = {};

  // Choice scoring
  const choiceScores: Record<string, Record<string, number>> = {
    q1: { "Muito organizado": 5, "Organizado": 4, "Razoável": 2, "Desorganizado": 1 },
    q2: { "Em equipe": 4, "Ambos": 5, "Individualmente": 3 },
    q4: { "Sempre": 5, "Quase sempre": 4, "Às vezes": 2, "Raramente": 1 },
    q5: { "Proativo": 5, "Analítico": 4, "Comunicativo": 4, "Executor": 4 },
    q7: { "Mais de 5 anos": 5, "3 a 5 anos": 4, "1 a 2 anos": 3, "Nenhuma": 1 },
    q14: { "Sim": 5, "Razoável": 3, "Não": 1 },
    q16: { "Resolver sozinho": 5, "Pedir ajuda": 3, "Esperar orientação": 1 },
    q17: { "Sim": 5, "Às vezes": 3, "Não": 1 },
    q18: { "Muito bem": 5, "Bem": 3, "Com dificuldade": 1 },
    q19: { "Ambos": 5, "Dinâmicos": 4, "Estruturados": 4 },
    q20: { "Tomar iniciativa": 5, "Trabalhar em equipe": 4, "Seguir processos": 3 },
    q23: { "Sim": 5, "Talvez": 3, "Não": 1 },
    q25: { "Imediatamente": 5, "Até 15 dias": 4, "Até 30 dias": 3 },
  };

  const yesNoScores: Record<string, Record<string, number>> = {
    q6: { "Sim": 5, "Não": 2 },
    q8: { "Sim": 5, "Não": 2 },
    q9: { "Sim": 5, "Não": 2 },
    q21: { "Sim": 5, "Não": 2 },
    q22: { "Sim": 5, "Não": 1 },
  };

  for (const [qid, answer] of Object.entries(responses)) {
    if (choiceScores[qid]) {
      scoreMap[qid] = choiceScores[qid][answer] || 3;
    } else if (yesNoScores[qid]) {
      scoreMap[qid] = yesNoScores[qid][answer] || 3;
    } else {
      // scale questions: answer is 1-5
      scoreMap[qid] = parseInt(answer) || 3;
    }
  }

  const avg = (ids: string[]) => {
    const vals = ids.map((id) => scoreMap[id] || 0).filter(Boolean);
    return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 20) : 0;
  };

  const profissional = avg(["q1", "q2", "q3", "q4", "q5", "q6", "q7"]);
  const habilidades = avg(["q10", "q11", "q12", "q13", "q14", "q15"]);
  const comportamento = avg(["q8", "q9", "q16", "q17", "q18", "q19", "q20"]);
  const disponibilidade = avg(["q21", "q22", "q23", "q24", "q25"]);
  const total = Math.round((profissional + habilidades + comportamento + disponibilidade) / 4);

  let recommendation = "Considerar";
  if (total >= 85) recommendation = "Fortemente recomendado";
  else if (total >= 70) recommendation = "Recomendado";
  else if (total >= 50) recommendation = "Considerar";
  else recommendation = "Não recomendado";

  const summary = `Candidato com score geral de ${total}/100. Perfil profissional: ${profissional}%, Habilidades: ${habilidades}%, Comportamento: ${comportamento}%, Disponibilidade: ${disponibilidade}%. ${recommendation}.`;

  return {
    score_profissional: profissional,
    score_habilidades: habilidades,
    score_comportamento: comportamento,
    score_total: total,
    recommendation,
    profile_summary: summary,
  };
}

// ─── Components ──────────────────────────────────────────────────────
function ScaleInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(String(n))}
          className={`flex h-10 w-10 items-center justify-center rounded-lg border text-sm font-semibold transition-all ${
            value === String(n)
              ? "border-primary bg-primary text-primary-foreground shadow-sm"
              : "border-border bg-background text-muted-foreground hover:border-primary/50"
          }`}
        >
          {n}
        </button>
      ))}
      <span className="ml-2 text-xs text-muted-foreground">1 = Pouco · 5 = Muito</span>
    </div>
  );
}

function YesNoInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-3">
      {["Sim", "Não"].map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onChange(opt)}
          className={`rounded-lg border px-5 py-2 text-sm font-medium transition-all ${
            value === opt
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-muted-foreground hover:border-primary/50"
          }`}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}

interface AssessmentFormProps {
  onComplete: (responses: Record<string, string>, scores: ReturnType<typeof calculateScores>) => void;
  existingResponses?: Record<string, string>;
  completed?: boolean;
  scores?: ReturnType<typeof calculateScores> | null;
}

export default function AssessmentForm({ onComplete, existingResponses, completed, scores }: AssessmentFormProps) {
  const [block, setBlock] = useState(0);
  const [responses, setResponses] = useState<Record<string, string>>(existingResponses || {});

  const totalQuestions = BLOCKS.reduce((sum, b) => sum + b.questions.length, 0);
  const answeredCount = Object.keys(responses).length;
  const progress = Math.round((answeredCount / totalQuestions) * 100);

  const currentBlock = BLOCKS[block];
  const blockAnswered = currentBlock.questions.every((q) => responses[q.id]);

  const handleAnswer = (qid: string, value: string) => {
    setResponses((prev) => ({ ...prev, [qid]: value }));
  };

  const handleSubmit = () => {
    const result = calculateScores(responses);
    onComplete(responses, result);
  };

  // Show results if completed
  if (completed && scores) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-6 w-6 text-accent" />
          <h2 className="font-heading text-lg font-semibold text-foreground">Avaliação Concluída</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <ScoreCard label="Perfil Profissional" value={scores.score_profissional} />
          <ScoreCard label="Habilidades" value={scores.score_habilidades} />
          <ScoreCard label="Comportamento" value={scores.score_comportamento} />
          <ScoreCard label="Score Total" value={scores.score_total} highlight />
        </div>

        <div className="rounded-lg border border-border bg-secondary/50 p-4">
          <p className="text-sm font-medium text-foreground">Recomendação: <span className="text-accent">{scores.recommendation}</span></p>
          <p className="mt-1 text-sm text-muted-foreground">{scores.profile_summary}</p>
        </div>

        <p className="text-xs text-muted-foreground">Você pode refazer a avaliação a qualquer momento.</p>
        <Button variant="outline" size="sm" onClick={() => {
          setResponses({});
          setBlock(0);
        }}>
          Refazer avaliação
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-lg font-semibold text-foreground">Avaliação Rápida de Perfil</h2>
        <p className="text-sm text-muted-foreground">Responda em até 5 minutos — {answeredCount}/{totalQuestions} respondidas</p>
        <Progress value={progress} className="mt-3 h-2" />
      </div>

      {/* Block tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {BLOCKS.map((b, i) => {
          const done = b.questions.every((q) => responses[q.id]);
          return (
            <button
              key={i}
              onClick={() => setBlock(i)}
              className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                i === block
                  ? "bg-primary text-primary-foreground"
                  : done
                  ? "bg-accent/10 text-accent"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              {i + 1}. {b.title}
            </button>
          );
        })}
      </div>

      {/* Questions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={block}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          <h3 className="text-sm font-semibold text-accent">{currentBlock.title}</h3>
          {currentBlock.questions.map((q, qi) => (
            <div key={q.id} className="space-y-2">
              <Label className="text-sm font-medium text-foreground">
                {block * 5 + qi + 1}. {q.text}
              </Label>
              {q.type === "scale" && (
                <ScaleInput value={responses[q.id] || ""} onChange={(v) => handleAnswer(q.id, v)} />
              )}
              {q.type === "yesno" && (
                <YesNoInput value={responses[q.id] || ""} onChange={(v) => handleAnswer(q.id, v)} />
              )}
              {q.type === "choice" && q.options && (
                <RadioGroup value={responses[q.id] || ""} onValueChange={(v) => handleAnswer(q.id, v)} className="flex flex-wrap gap-3">
                  {q.options.map((opt) => (
                    <label
                      key={opt}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm transition-all ${
                        responses[q.id] === opt
                          ? "border-primary bg-primary/5 text-foreground"
                          : "border-border text-muted-foreground hover:border-primary/30"
                      }`}
                    >
                      <RadioGroupItem value={opt} className="sr-only" />
                      {opt}
                    </label>
                  ))}
                </RadioGroup>
              )}
            </div>
          ))}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button variant="outline" size="sm" onClick={() => setBlock(Math.max(0, block - 1))} disabled={block === 0}>
          <ChevronLeft className="mr-1 h-4 w-4" /> Anterior
        </Button>
        {block < BLOCKS.length - 1 ? (
          <Button size="sm" onClick={() => setBlock(block + 1)} disabled={!blockAnswered}>
            Próximo <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        ) : (
          <Button size="sm" onClick={handleSubmit} disabled={answeredCount < totalQuestions} className="bg-accent text-accent-foreground hover:bg-accent/90">
            Finalizar Avaliação
          </Button>
        )}
      </div>
    </div>
  );
}

function ScoreCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  const color = value >= 80 ? "text-accent" : value >= 60 ? "text-warning" : "text-destructive";
  return (
    <div className={`rounded-lg border p-4 ${highlight ? "border-accent bg-accent/5" : "border-border"}`}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${highlight ? "text-accent" : color}`}>{value}<span className="text-sm font-normal text-muted-foreground">/100</span></p>
    </div>
  );
}
