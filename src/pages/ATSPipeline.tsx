import { useState } from "react";
import { motion } from "framer-motion";
import { MessageSquare, FileText, ChevronDown, User, GripVertical, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

const STAGES = [
  { id: "candidatura_recebida", label: "Candidatura", color: "bg-muted-foreground" },
  { id: "triagem_automatica", label: "Triagem IA", color: "bg-primary" },
  { id: "analise_rh", label: "Análise RH", color: "bg-warning" },
  { id: "teste_tecnico", label: "Teste Técnico", color: "bg-accent" },
  { id: "entrevista", label: "Entrevista", color: "bg-[hsl(280,60%,50%)]" },
  { id: "proposta", label: "Proposta", color: "bg-success" },
  { id: "contratado", label: "Contratado", color: "bg-success" },
];

interface Candidate {
  id: string;
  name: string;
  role: string;
  stage: string;
  score: number;
  skills: string[];
  appliedAt: string;
  notes: string[];
  avatar?: string;
}

const MOCK_CANDIDATES: Candidate[] = [
  { id: "c1", name: "Ana Carolina Silva", role: "Dev Full Stack Sênior", stage: "entrevista", score: 96, skills: ["React", "Node.js"], appliedAt: "2026-03-01", notes: ["Excelente perfil técnico"] },
  { id: "c2", name: "João Pedro Mendes", role: "Dev Full Stack Sênior", stage: "teste_tecnico", score: 92, skills: ["React", "Python"], appliedAt: "2026-03-02", notes: [] },
  { id: "c3", name: "Maria Fernanda Costa", role: "Analista Marketing Digital", stage: "analise_rh", score: 89, skills: ["Google Ads", "SEO"], appliedAt: "2026-03-03", notes: ["Boa experiência em B2B"] },
  { id: "c4", name: "Lucas Oliveira Santos", role: "Engenheiro(a) de Dados", stage: "triagem_automatica", score: 87, skills: ["Python", "SQL"], appliedAt: "2026-03-04", notes: [] },
  { id: "c5", name: "Beatriz Almeida", role: "UX/UI Designer", stage: "proposta", score: 85, skills: ["Figma", "Design System"], appliedAt: "2026-02-28", notes: ["Portfólio impressionante"] },
  { id: "c6", name: "Rafael Souza Lima", role: "Gerente de Vendas B2B", stage: "candidatura_recebida", score: 81, skills: ["Vendas B2B", "CRM"], appliedAt: "2026-03-05", notes: [] },
  { id: "c7", name: "Camila Rodrigues", role: "Analista de RH", stage: "candidatura_recebida", score: 78, skills: ["Recrutamento", "Seleção"], appliedAt: "2026-03-06", notes: [] },
  { id: "c8", name: "Thiago Nascimento", role: "Dev Full Stack Sênior", stage: "triagem_automatica", score: 75, skills: ["Vue.js", "Node.js"], appliedAt: "2026-03-07", notes: [] },
  { id: "c9", name: "Fernanda Lima", role: "Analista Marketing Digital", stage: "contratado", score: 91, skills: ["Meta Ads", "Copywriting"], appliedAt: "2026-02-20", notes: ["Contratada em 15 dias!"] },
  { id: "c10", name: "Diego Martins", role: "Dev Full Stack Sênior", stage: "analise_rh", score: 83, skills: ["Angular", "Java"], appliedAt: "2026-03-04", notes: [] },
  { id: "c11", name: "Juliana Ferreira", role: "UX/UI Designer", stage: "teste_tecnico", score: 80, skills: ["Figma", "Pesquisa UX"], appliedAt: "2026-03-03", notes: [] },
  { id: "c12", name: "Marcos Pereira", role: "Engenheiro(a) de Dados", stage: "entrevista", score: 88, skills: ["Airflow", "BigQuery"], appliedAt: "2026-02-25", notes: ["Entrevista agendada para 12/03"] },
];

const ATSPipeline = () => {
  const [candidates, setCandidates] = useState<Candidate[]>(MOCK_CANDIDATES);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [noteText, setNoteText] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const filtered = candidates.filter(
    (c) =>
      !searchQuery ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.skills.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const getStageCount = (stageId: string) => filtered.filter((c) => c.stage === stageId).length;

  const moveCandidate = (candidateId: string, newStage: string) => {
    setCandidates((prev) =>
      prev.map((c) => (c.id === candidateId ? { ...c, stage: newStage } : c))
    );
    toast.success("Candidato movido com sucesso");
  };

  const addNote = () => {
    if (!noteText.trim() || !selectedCandidate) return;
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === selectedCandidate.id
          ? { ...c, notes: [...c.notes, noteText.trim()] }
          : c
      )
    );
    setSelectedCandidate((prev) =>
      prev ? { ...prev, notes: [...prev.notes, noteText.trim()] } : null
    );
    setNoteText("");
    toast.success("Nota adicionada");
  };

  const handleDragStart = (candidateId: string) => setDraggedId(candidateId);

  const handleDrop = (stageId: string) => {
    if (draggedId) {
      moveCandidate(draggedId, stageId);
      setDraggedId(null);
    }
  };

  const getInitials = (name: string) =>
    name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();

  const getScoreColor = (score: number) => {
    if (score >= 90) return "text-success";
    if (score >= 80) return "text-accent";
    if (score >= 70) return "text-warning";
    return "text-muted-foreground";
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <main className="px-4 py-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Pipeline de Seleção</h1>
            <p className="text-sm text-muted-foreground">
              {candidates.length} candidatos em {new Set(candidates.map((c) => c.role)).size} vagas
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar candidato, vaga ou habilidade..."
                className="w-72 pl-9"
              />
            </div>
          </div>
        </div>

        {/* Kanban Board */}
        <div className="flex gap-3 overflow-x-auto pb-4">
          {STAGES.map((stage) => {
            const stageCandidates = filtered.filter((c) => c.stage === stage.id);
            return (
              <div
                key={stage.id}
                className="min-w-[260px] flex-shrink-0 rounded-xl bg-secondary/50 lg:min-w-[220px] lg:flex-1"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(stage.id)}
              >
                {/* Column Header */}
                <div className="flex items-center gap-2 p-3">
                  <div className={`h-2.5 w-2.5 rounded-full ${stage.color}`} />
                  <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    {stage.label}
                  </span>
                  <span className="ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-background px-1.5 text-[10px] font-bold text-muted-foreground">
                    {getStageCount(stage.id)}
                  </span>
                </div>

                {/* Cards */}
                <div className="space-y-2 p-2 pt-0">
                  {stageCandidates.map((candidate, i) => (
                    <motion.div
                      key={candidate.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                      draggable
                      onDragStart={() => handleDragStart(candidate.id)}
                      onClick={() => setSelectedCandidate(candidate)}
                      className="group cursor-pointer rounded-lg border border-border/50 bg-card p-3 shadow-sm transition-all hover:border-primary/30 hover:shadow-md active:scale-[0.98]"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                          {getInitials(candidate.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {candidate.name}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {candidate.role}
                          </p>
                        </div>
                        <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40 opacity-0 group-hover:opacity-100" />
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex gap-1">
                          {candidate.skills.slice(0, 2).map((s) => (
                            <span key={s} className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {s}
                            </span>
                          ))}
                        </div>
                        <span className={`text-xs font-bold ${getScoreColor(candidate.score)}`}>
                          {candidate.score}%
                        </span>
                      </div>

                      {candidate.notes.length > 0 && (
                        <div className="mt-1.5 flex items-center gap-1 text-muted-foreground/60">
                          <MessageSquare className="h-3 w-3" />
                          <span className="text-[10px]">{candidate.notes.length}</span>
                        </div>
                      )}
                    </motion.div>
                  ))}

                  {stageCandidates.length === 0 && (
                    <div className="rounded-lg border border-dashed border-border/50 py-8 text-center">
                      <p className="text-[11px] text-muted-foreground">Nenhum candidato</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Candidate Detail Dialog */}
      <Dialog open={!!selectedCandidate} onOpenChange={(open) => !open && setSelectedCandidate(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {selectedCandidate && getInitials(selectedCandidate.name)}
              </div>
              <div>
                <p className="font-heading text-lg font-bold">{selectedCandidate?.name}</p>
                <p className="text-sm font-normal text-muted-foreground">{selectedCandidate?.role}</p>
              </div>
            </DialogTitle>
          </DialogHeader>

          {selectedCandidate && (
            <div className="space-y-5">
              {/* Score & Info */}
              <div className="flex items-center gap-4">
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <p className={`font-heading text-2xl font-bold ${getScoreColor(selectedCandidate.score)}`}>
                    {selectedCandidate.score}%
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Score IA</p>
                </div>
                <div className="flex-1 space-y-1 text-sm">
                  <p className="text-muted-foreground">
                    Candidatura: <span className="text-foreground">{new Date(selectedCandidate.appliedAt).toLocaleDateString("pt-BR")}</span>
                  </p>
                  <p className="text-muted-foreground">
                    Etapa: <Badge variant="secondary">{STAGES.find((s) => s.id === selectedCandidate.stage)?.label}</Badge>
                  </p>
                </div>
              </div>

              {/* Skills */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Habilidades</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCandidate.skills.map((s) => (
                    <Badge key={s} variant="secondary">{s}</Badge>
                  ))}
                </div>
              </div>

              {/* Move Stage */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mover para etapa</p>
                <div className="flex flex-wrap gap-1.5">
                  {STAGES.map((stage) => (
                    <button
                      key={stage.id}
                      disabled={stage.id === selectedCandidate.stage}
                      onClick={() => {
                        moveCandidate(selectedCandidate.id, stage.id);
                        setSelectedCandidate({ ...selectedCandidate, stage: stage.id });
                      }}
                      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        stage.id === selectedCandidate.stage
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                      }`}
                    >
                      <div className={`h-1.5 w-1.5 rounded-full ${stage.color}`} />
                      {stage.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Notas ({selectedCandidate.notes.length})
                </p>
                {selectedCandidate.notes.length > 0 && (
                  <div className="mb-3 space-y-2">
                    {selectedCandidate.notes.map((note, i) => (
                      <div key={i} className="rounded-md bg-secondary p-2.5 text-sm text-foreground">
                        {note}
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Adicionar nota..."
                    rows={2}
                    className="flex-1"
                  />
                  <Button size="sm" onClick={addNote} disabled={!noteText.trim()}>
                    Salvar
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ATSPipeline;
