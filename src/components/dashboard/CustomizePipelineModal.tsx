import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, ArrowUp, ArrowDown, Settings2, Info, History, User, Clock, Undo2, Redo2, RotateCcw, Lock, ArrowUpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useFeatureFlag } from "@/hooks/useCompanyPlan";
import { useNavigate } from "react-router-dom";


export interface PipelineStage {
  id: string;
  company_id: string;
  name: string;
  color: string;
  order_index: number;
  is_default_initial: boolean;
  is_final_positive: boolean;
  is_final_negative: boolean;
  is_active: boolean;
}

interface CustomizePipelineModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
}

const STAGE_COLORS = [
  { name: "Cinza", value: "bg-muted-foreground" },
  { name: "Azul", value: "bg-primary" },
  { name: "Laranja", value: "bg-[hsl(38,92%,50%)]" },
  { name: "Verde", value: "bg-[hsl(142,71%,45%)]" },
  { name: "Roxo", value: "bg-[hsl(280,60%,50%)]" },
  { name: "Vermelho", value: "bg-destructive" },
  { name: "Ciano", value: "bg-accent" },
];

const PROTECTED_STAGE_NAMES = ["candidatura", "triagem ia"];
const isProtectedStage = (name: string) =>
  PROTECTED_STAGE_NAMES.includes((name || "").trim().toLowerCase());

interface StageItemProps {
  stage: PipelineStage;
  index: number;
  total: number;
  handleUpdateStage: (id: string, updates: Partial<PipelineStage>) => void;
  handleDeleteAttempt: (stage: PipelineStage) => void;
  handleMove: (index: number, dir: -1 | 1) => void;
}

const StageItem = ({ stage, index, total, handleUpdateStage, handleDeleteAttempt, handleMove }: StageItemProps) => {
  const locked = isProtectedStage(stage.name);
  return (
    <div className={`flex items-center gap-3 rounded-lg border p-3 shadow-sm ${locked ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
      <div className="flex flex-col gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          disabled={locked || index === 0}
          onClick={() => handleMove(index, -1)}
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          disabled={locked || index === total - 1}
          onClick={() => handleMove(index, 1)}
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          value={stage.name}
          onChange={(e) => handleUpdateStage(stage.id, { name: e.target.value })}
          className="h-8 flex-1"
          placeholder="Nome da etapa"
          disabled={locked}
        />

        <div className="flex items-center gap-2">
          {locked && (
            <Badge variant="outline" className="h-6 border-primary/40 text-[10px] text-primary">
              Etapa fixa do sistema
            </Badge>
          )}
          <Select
            value={stage.color}
            onValueChange={(val) => handleUpdateStage(stage.id, { color: val })}
            disabled={locked}
          >
            <SelectTrigger className="h-8 w-32 text-xs" disabled={locked}>
              <div className="flex items-center gap-2">
                <div className={`h-3 w-3 rounded-full ${stage.color}`} />
                <span>Cor</span>
              </div>
            </SelectTrigger>
            <SelectContent>
              {STAGE_COLORS.map(c => (
                <SelectItem key={c.value} value={c.value}>
                  <div className="flex items-center gap-2">
                    <div className={`h-3 w-3 rounded-full ${c.value}`} />
                    <span>{c.name}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={
              stage.is_default_initial ? "initial" :
              stage.is_final_positive ? "positive" :
              stage.is_final_negative ? "negative" : "common"
            }
            onValueChange={(val) => handleUpdateStage(stage.id, {
              is_default_initial: val === "initial",
              is_final_positive: val === "positive",
              is_final_negative: val === "negative"
            })}
            disabled={locked}
          >
            <SelectTrigger className="h-8 w-36 text-xs" disabled={locked}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="initial">Etapa Inicial</SelectItem>
              <SelectItem value="common">Etapa Comum</SelectItem>
              <SelectItem value="positive">Final Positiva</SelectItem>
              <SelectItem value="negative">Final Negativa</SelectItem>
            </SelectContent>
          </Select>
          
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
            onClick={() => handleDeleteAttempt(stage)}
            disabled={locked}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export function CustomizePipelineModal({ open, onOpenChange, companyId }: CustomizePipelineModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const hasCustomPipeline = useFeatureFlag("custom_pipeline");
  const [localStages, setLocalStages] = useState<PipelineStage[]>([]);

  const [history, setHistory] = useState<PipelineStage[][]>([]);
  const [future, setFuture] = useState<PipelineStage[][]>([]);
  const [baseline, setBaseline] = useState<PipelineStage[]>([]);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [destinationStageId, setDestinationStageId] = useState<string>("");
  const [hasCandidates, setHasCandidates] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<string>("edit");

  const [actionFilter, setActionFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");

  const { data: auditLogs = [], isLoading: isLoadingLogs } = useQuery({
    queryKey: ["pipeline-audit-logs", companyId, actionFilter, dateFilter],
    enabled: open && !!companyId,
    queryFn: async () => {
      let query = supabase
        .from("pipeline_audit_logs")
        .select(`
          *,
          profiles:user_id (full_name)
        `)
        .eq("company_id", companyId);

      if (actionFilter !== "all") {
        query = query.eq("action", actionFilter);
      }

      if (dateFilter !== "all") {
        const now = new Date();
        let startDate: Date;

        if (dateFilter === "7d") {
          startDate = new Date(now.setDate(now.getDate() - 7));
        } else if (dateFilter === "30d") {
          startDate = new Date(now.setDate(now.getDate() - 30));
        } else if (dateFilter === "90d") {
          startDate = new Date(now.setDate(now.getDate() - 90));
        } else {
          startDate = new Date(0);
        }
        query = query.gte("created_at", startDate.toISOString());
      }

      const { data, error } = await query.order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const { data: stages = [], isLoading } = useQuery({
    queryKey: ["pipeline-stages", companyId],
    enabled: open && !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pipeline_stages")
        .select("*")
        .eq("company_id", companyId)
        .order("order_index", { ascending: true });

      if (error) throw error;
      return data as PipelineStage[];
    },
  });

  useEffect(() => {
    if (open && stages) {
      setLocalStages(stages);
      setBaseline(stages);
      setHistory([]);
      setFuture([]);
    }
  }, [stages, open]);

  // Push current state to history before applying mutation
  const mutate = (updater: (prev: PipelineStage[]) => PipelineStage[]) => {
    setLocalStages(prev => {
      setHistory(h => [...h, prev]);
      setFuture([]);
      return updater(prev);
    });
  };

  const handleUndo = () => {
    setHistory(h => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setFuture(f => [localStages, ...f]);
      setLocalStages(prev);
      return h.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setFuture(f => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory(h => [...h, localStages]);
      setLocalStages(next);
      return f.slice(1);
    });
  };

  const handleRestoreOriginal = () => {
    if (baseline.length === 0) return;
    setHistory(h => [...h, localStages]);
    setFuture([]);
    setLocalStages(baseline);
    toast.success("Alterações revertidas ao estado original.");
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    mutate(prev => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      if (isProtectedStage(next[index].name) || isProtectedStage(next[target].name)) {
        toast.error("As etapas Candidatura e Triagem IA são fixas e não podem ser movidas.");
        return prev;
      }
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  // Reset local stages when modal closes
  useEffect(() => {
    if (!open) {
      setLocalStages([]);
      setHistory([]);
      setFuture([]);
      setBaseline([]);
    }
  }, [open]);

  const handleAddStage = () => {
    const newStage: PipelineStage = {
      id: `temp-${Date.now()}`,
      company_id: companyId,
      name: "Nova Etapa",
      color: "bg-muted-foreground",
      order_index: localStages.length,
      is_default_initial: false,
      is_final_positive: false,
      is_final_negative: false,
      is_active: true,
    };
    mutate(prev => [...prev, newStage]);
  };

  const handleUpdateStage = (id: string, updates: Partial<PipelineStage>) => {
    mutate(prev =>
      prev.map(s => {
        if (s.id !== id) {
          if (updates.is_default_initial && s.is_default_initial) {
            return { ...s, is_default_initial: false };
          }
          return s;
        }
        return { ...s, ...updates };
      })
    );
  };

  const checkCandidates = async (stageId: string) => {
    if (stageId.startsWith("temp-")) return 0;
    const { count, error } = await supabase
      .from("applications")
      .select("*", { count: 'exact', head: true })
      .eq("stage_id", stageId);
    
    if (error) return 0;
    return count || 0;
  };

  const handleDeleteAttempt = async (stage: PipelineStage) => {
    if (isProtectedStage(stage.name)) {
      toast.error("As etapas Candidatura e Triagem IA são fixas e não podem ser excluídas.");
      return;
    }
    if (localStages.length <= 1) {
      toast.error("O processo deve ter pelo menos uma etapa.");
      return;
    }

    const count = await checkCandidates(stage.id);
    if (count > 0) {
      setHasCandidates(count);
      setIsDeleting(stage.id);
      const firstOther = localStages.find(s => s.id !== stage.id);
      setDestinationStageId(firstOther?.id || "");
    } else {
      mutate(prev => prev.filter(s => s.id !== stage.id));
      toast.success("Etapa removida");
    }
  };

  const confirmDelete = async () => {
    if (!isDeleting) return;

    try {
      if (hasCandidates > 0) {
        const { error: moveError } = await supabase
          .from("applications")
          .update({ stage_id: destinationStageId })
          .eq("stage_id", isDeleting);
        
        if (moveError) throw moveError;
      }

      mutate(prev => prev.filter(s => s.id !== isDeleting));
      
      await supabase.from("pipeline_audit_logs").insert({
        user_id: user?.id,
        company_id: companyId,
        action: "etapa_excluída",
        stage_id: isDeleting,
        details: { candidates_moved_to: destinationStageId, count: hasCandidates }
      });

      setIsDeleting(null);
      setHasCandidates(0);
      toast.success("Etapa excluída e candidatos movidos.");
    } catch (err) {
      toast.error("Erro ao excluir etapa.");
    }
  };

  const handleSave = async () => {
    const loadingToast = toast.loading("Salvando alterações...");
    try {
      const initialStage = localStages.find(s => s.is_default_initial);
      if (!initialStage && localStages.length > 0) {
        toast.dismiss(loadingToast);
        toast.error("Defina uma etapa inicial padrão.");
        return;
      }

      const localIds = localStages.filter(s => !s.id.startsWith("temp-")).map(s => s.id);
      const stagesToDelete = (stages || []).filter(s => !localIds.includes(s.id));
      
      for (const s of stagesToDelete) {
        const { error } = await supabase.from("pipeline_stages").delete().eq("id", s.id);
        if (error) throw error;
      }

      for (const [index, stage] of localStages.entries()) {
        const stageData = { 
          name: stage.name,
          color: stage.color,
          order_index: index,
          is_default_initial: stage.is_default_initial,
          is_final_positive: stage.is_final_positive,
          is_final_negative: stage.is_final_negative,
          is_active: stage.is_active,
          company_id: companyId
        };

        if (stage.id.startsWith("temp-")) {
          const { error } = await supabase.from("pipeline_stages").insert(stageData);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("pipeline_stages").update(stageData).eq("id", stage.id);
          if (error) throw error;
        }
      }

      await supabase.from("pipeline_audit_logs").insert({
        user_id: user?.id,
        company_id: companyId,
        action: "pipeline_atualizado",
        details: { 
          stage_count: localStages.length,
          changes: localStages.map(s => ({ name: s.name, color: s.color, order: s.order_index }))
        }
      });

      toast.dismiss(loadingToast);
      toast.success("Processo seletivo atualizado com sucesso!");
      
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pipeline-stages", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["ats-applications", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-pipeline", companyId] }),
        queryClient.invalidateQueries({ queryKey: ["pipeline-audit-logs", companyId] })
      ]);

      onOpenChange(false);
    } catch (err: any) {
      toast.dismiss(loadingToast);
      console.error("Save error:", err);
      toast.error(`Erro ao salvar: ${err.message || "Tente novamente"}`);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-primary" />
              Processo Seletivo
            </DialogTitle>
            <DialogDescription>
              Personalize as etapas do funil de seleção ou visualize o histórico de alterações.
            </DialogDescription>
          </DialogHeader>

          {!companyId ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
              Sua conta não está vinculada a nenhuma empresa. Personalize o processo entrando como usuário de uma empresa.
            </div>
          ) : !hasCustomPipeline ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/20 bg-primary/5 p-12 text-center">
              <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
                <Lock className="h-10 w-10 text-primary" />
              </div>
              <h3 className="text-xl font-bold">Recurso Premium</h3>
              <p className="mt-3 max-w-sm text-muted-foreground">
                A personalização de processos seletivos está disponível apenas nos planos <strong>Growth</strong> e <strong>Enterprise</strong>.
              </p>
              <Button 
                onClick={() => {
                  onOpenChange(false);
                  navigate("/planos");
                }}
                className="mt-8 gap-2 bg-primary text-primary-foreground shadow-lg hover:bg-primary/90"
              >
                <ArrowUpCircle className="h-4 w-4" />
                Fazer Upgrade Agora
              </Button>
            </div>
          ) : (
            <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-4">

            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="edit" className="gap-2">
                <Settings2 className="h-4 w-4" />
                Editar Etapas
              </TabsTrigger>
              <TabsTrigger value="history" className="gap-2">
                <History className="h-4 w-4" />
                Histórico
              </TabsTrigger>
            </TabsList>

            <TabsContent value="edit" className="space-y-4 pt-4">
              <TooltipProvider>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2">
                  <span className="text-xs text-muted-foreground">
                    {history.length > 0
                      ? `${history.length} alteração(ões) não salva(s)`
                      : "Sem alterações pendentes"}
                  </span>
                  <div className="flex items-center gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5"
                          onClick={handleUndo} disabled={history.length === 0}>
                          <Undo2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Desfazer</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Desfazer última alteração</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5"
                          onClick={handleRedo} disabled={future.length === 0}>
                          <Redo2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Refazer</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Refazer alteração desfeita</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button type="button" variant="ghost" size="sm"
                          className="h-8 gap-1.5 text-muted-foreground hover:text-destructive"
                          onClick={handleRestoreOriginal} disabled={history.length === 0}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Restaurar</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Reverter ao estado original carregado</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              </TooltipProvider>

              <div className="space-y-2">
                {localStages.map((stage, idx) => (
                  <StageItem
                    key={stage.id}
                    stage={stage}
                    index={idx}
                    total={localStages.length}
                    handleUpdateStage={handleUpdateStage}
                    handleDeleteAttempt={handleDeleteAttempt}
                    handleMove={handleMove}
                  />
                ))}
              </div>

              <Button type="button" variant="outline" onClick={handleAddStage} className="w-full border-dashed">
                <Plus className="mr-2 h-4 w-4" />
                Adicionar Etapa
              </Button>

              <div className="rounded-lg border border-border bg-muted/20 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Pré-visualização do Pipeline</span>
                  <span className="text-[10px] text-muted-foreground">{localStages.length} etapa(s)</span>
                </div>
                {localStages.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">Nenhuma etapa para exibir.</p>
                ) : (
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {localStages.map((stage, idx) => (
                      <div key={stage.id} className="flex w-32 shrink-0 flex-col rounded-md border border-border bg-card shadow-sm">
                        <div className={`flex items-center gap-1.5 rounded-t-md px-2 py-1.5 ${stage.color}`}>
                          <span className="text-[10px] font-bold text-white/90">{idx + 1}</span>
                          <span className="truncate text-[11px] font-semibold text-white">{stage.name || "Sem nome"}</span>
                        </div>
                        <div className="flex flex-1 flex-col gap-1 p-2">
                          {stage.is_default_initial && (
                            <Badge variant="outline" className="h-4 justify-center px-1 text-[9px]">Inicial</Badge>
                          )}
                          {stage.is_final_positive && (
                            <Badge variant="outline" className="h-4 justify-center border-emerald-500/40 px-1 text-[9px] text-emerald-600">Final +</Badge>
                          )}
                          {stage.is_final_negative && (
                            <Badge variant="outline" className="h-4 justify-center border-destructive/40 px-1 text-[9px] text-destructive">Final −</Badge>
                          )}
                          <div className="mt-1 h-6 rounded border border-dashed border-border/50 bg-muted/40" />
                          <div className="h-6 rounded border border-dashed border-border/50 bg-muted/40" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[10px] text-muted-foreground">Prévia apenas — as alterações só serão aplicadas após salvar.</p>
              </div>

              <div className="rounded-lg bg-blue-50 p-3 text-[11px] text-blue-700 dark:bg-blue-900/20 dark:text-blue-400">
                <div className="flex gap-2">
                  <Info className="h-4 w-4 shrink-0" />
                  <p>
                    <strong>Dica:</strong> A etapa marcada como "Inicial" será onde todos os novos candidatos entrarão automaticamente.
                    As alterações serão aplicadas apenas ao processo seletivo da sua empresa.
                  </p>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="history" className="pt-4 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1">
                  <Select value={actionFilter} onValueChange={setActionFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Tipo de alteração" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as ações</SelectItem>
                      <SelectItem value="pipeline_atualizado">Atualização geral</SelectItem>
                      <SelectItem value="etapa_excluída">Exclusão de etapa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-1">
                  <Select value={dateFilter} onValueChange={setDateFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Período" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todo o período</SelectItem>
                      <SelectItem value="7d">Últimos 7 dias</SelectItem>
                      <SelectItem value="30d">Últimos 30 dias</SelectItem>
                      <SelectItem value="90d">Últimos 90 dias</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <ScrollArea className="h-[45vh] pr-4">
                {isLoadingLogs ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : auditLogs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                    <History className="mb-2 h-8 w-8 opacity-20" />
                    <p>Nenhuma alteração registrada ainda.</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {auditLogs.map((log: any) => (
                      <div key={log.id} className="relative pl-6 before:absolute before:left-0 before:top-0 before:h-full before:w-[2px] before:bg-muted">
                        <div className="absolute left-[-4px] top-0 h-2 w-2 rounded-full bg-primary" />
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold capitalize text-foreground">
                            {log.action.replace("_", " ")}
                          </span>
                          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {format(new Date(log.created_at), "dd 'de' MMM, HH:mm", { locale: ptBR })}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mb-2">
                          <User className="h-3 w-3 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">
                            {log.profiles?.full_name || "Sistema"}
                          </span>
                        </div>
                        {log.details && (
                          <div className="rounded-md bg-secondary/50 p-2 text-[11px] text-muted-foreground">
                            {log.action === "etapa_excluída" ? (
                              <p>Etapa removida. {log.details.count} candidatos movidos para outra fase.</p>
                            ) : log.action === "pipeline_atualizado" ? (
                              <p>Configuração do funil atualizada. Total de {log.details.stage_count} etapas ativas.</p>
                            ) : (
                              <pre className="whitespace-pre-wrap font-sans">
                                {JSON.stringify(log.details, null, 2)}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
          )}

          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            {activeTab === "edit" && <Button onClick={handleSave}>Salvar Alterações</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!isDeleting} onOpenChange={(open) => !open && setIsDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Etapa com candidatos</DialogTitle>
            <DialogDescription>
              Esta etapa possui <strong>{hasCandidates}</strong> candidato(s). 
              Para excluir, escolha para qual etapa eles devem ser movidos.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <span className="mb-2 block text-sm font-medium">Mover para:</span>
            <Select value={destinationStageId} onValueChange={setDestinationStageId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a etapa destino" />
              </SelectTrigger>
              <SelectContent>
                {localStages
                  .filter(s => s.id !== isDeleting)
                  .map(s => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))
                }
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleting(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={!destinationStageId}>
              Mover e Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}