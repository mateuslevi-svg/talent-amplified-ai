import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/hooks/useCompanyId";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  Loader2, Search, UserPlus, Copy, FileText, RefreshCw, Users, Clock, CheckCircle2, AlertTriangle,
} from "lucide-react";
import AddTeamMemberDialog from "@/components/team/AddTeamMemberDialog";

interface TeamEvaluationRow {
  id: string;
  status: string;
  team_member_id: string;
  completed_at: string | null;
  report: any;
  report_generated_at: string | null;
  created_at: string;
  team_members: { full_name: string; sector: string | null } | null;
  team_job_profile_versions: { role_title_input: string } | null;
  team_evaluation_invites: { token: string; status: string; expires_at: string }[] | null;
}

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  draft: { label: "Aguardando convite", className: "bg-muted text-muted-foreground" },
  invite_sent: { label: "Aguardando resposta", className: "bg-amber-400/15 text-amber-700" },
  in_progress: { label: "Em andamento", className: "bg-primary/15 text-primary" },
  responses_completed: { label: "Processando análise", className: "bg-primary/15 text-primary" },
  analyzing: { label: "Processando análise", className: "bg-primary/15 text-primary" },
  report_ready: { label: "Concluída", className: "bg-emerald-500/15 text-emerald-700" },
  analysis_failed: { label: "Falha na análise", className: "bg-destructive/15 text-destructive" },
};

const RECOMMENDATION_LABEL: Record<string, string> = {
  permanencia: "Permanência no cargo",
  permanencia_com_plano: "Permanência com plano",
  explorar_outra_funcao: "Explorar outra função",
  evidencia_insuficiente: "Evidência insuficiente",
};

const AnaliseEquipe = () => {
  const navigate = useNavigate();
  const { data: companyId } = useCompanyId();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [sectorFilter, setSectorFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [reprocessingId, setReprocessingId] = useState<string | null>(null);

  const { data: evaluations, isLoading, isError, refetch } = useQuery({
    queryKey: ["team-evaluations", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await (supabase.from("team_evaluations" as any) as any)
        .select("id, status, team_member_id, completed_at, report, report_generated_at, created_at, team_members(full_name, sector), team_job_profile_versions(role_title_input), team_evaluation_invites(token, status, expires_at)")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as TeamEvaluationRow[];
    },
  });

  const sectors = useMemo(() => {
    const set = new Set<string>();
    (evaluations || []).forEach((e) => { if (e.team_members?.sector) set.add(e.team_members.sector); });
    return Array.from(set);
  }, [evaluations]);

  const filtered = useMemo(() => {
    return (evaluations || []).filter((e) => {
      const name = e.team_members?.full_name?.toLowerCase() || "";
      const role = e.team_job_profile_versions?.role_title_input?.toLowerCase() || "";
      const matchesSearch = !search || name.includes(search.toLowerCase()) || role.includes(search.toLowerCase());
      const matchesSector = sectorFilter === "all" || e.team_members?.sector === sectorFilter;
      const matchesStatus = statusFilter === "all" || e.status === statusFilter;
      return matchesSearch && matchesSector && matchesStatus;
    });
  }, [evaluations, search, sectorFilter, statusFilter]);

  const stats = useMemo(() => {
    const list = evaluations || [];
    const uniqueMembers = new Set(list.map((e) => e.team_member_id)).size;
    return {
      members: uniqueMembers,
      awaiting: list.filter((e) => ["draft", "invite_sent"].includes(e.status)).length,
      inProgress: list.filter((e) => e.status === "in_progress").length,
      completed: list.filter((e) => e.status === "report_ready").length,
    };
  }, [evaluations]);

  const copyInviteLink = (evaluation: TeamEvaluationRow) => {
    const invite = evaluation.team_evaluation_invites?.[0];
    if (!invite || invite.status !== "active") {
      toast.error("Nenhum convite ativo. Renove o convite para gerar um novo link.");
      return;
    }
    const link = `${window.location.origin}/avaliacao-equipe?token=${invite.token}`;
    navigator.clipboard.writeText(link);
    toast.success("Link copiado!");
  };

  const handleRenewInvite = async (evaluation: TeamEvaluationRow) => {
    try {
      const { data, error } = await (supabase.rpc as any)("renew_team_evaluation_invite", { p_evaluation_id: evaluation.id });
      if (error) throw error;
      const link = `${window.location.origin}/avaliacao-equipe?token=${data.token}`;
      navigator.clipboard.writeText(link);
      toast.success("Convite renovado! Novo link copiado.");
      refetch();
    } catch (err) {
      console.error("renew invite failed:", err);
      toast.error("Não foi possível renovar o convite.");
    }
  };

  const handleReprocess = async (evaluationId: string) => {
    setReprocessingId(evaluationId);
    try {
      const { error } = await supabase.functions.invoke("analyze-team-evaluation", { body: { evaluation_id: evaluationId } });
      if (error) throw error;
      toast.success("Análise concluída.");
      refetch();
    } catch (err) {
      console.error("reprocess failed:", err);
      toast.error("A análise falhou novamente. Tente mais tarde.");
      refetch();
    } finally {
      setReprocessingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Análise de Equipe</h1>
            <p className="text-sm text-muted-foreground">Avalie colaboradores atuais com o mesmo rigor do processo seletivo.</p>
          </div>
          <Button onClick={() => setAddOpen(true)}><UserPlus className="mr-2 h-4 w-4" />Adicionar colaborador</Button>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard icon={Users} label="Colaboradores" value={stats.members} />
          <StatCard icon={Clock} label="Aguardando resposta" value={stats.awaiting} />
          <StatCard icon={RefreshCw} label="Em andamento" value={stats.inProgress} />
          <StatCard icon={CheckCircle2} label="Concluídas" value={stats.completed} />
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Buscar por nome ou cargo..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={sectorFilter} onValueChange={setSectorFilter}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Setor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os setores</SelectItem>
              {sectors.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {isLoading && (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Carregando colaboradores...</p>
          </div>
        )}

        {isError && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <AlertTriangle className="mb-3 h-8 w-8 text-destructive" />
            <p className="text-sm text-foreground">Não foi possível carregar a lista agora.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>Tentar novamente</Button>
          </div>
        )}

        {!isLoading && !isError && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-16 text-center">
            <Users className="mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">Nenhum colaborador encontrado</p>
            <p className="mt-1 text-xs text-muted-foreground">Adicione um colaborador para começar uma avaliação.</p>
          </div>
        )}

        {!isLoading && !isError && filtered.length > 0 && (
          <div className="space-y-2">
            {filtered.map((ev) => {
              const statusInfo = STATUS_LABEL[ev.status] || STATUS_LABEL.draft;
              const recommendation = ev.report?.recommendation ? RECOMMENDATION_LABEL[ev.report.recommendation] : null;
              const suggestedRole = ev.report?.alternative_roles?.[0]?.name || null;
              const lastCompleted = ev.report_generated_at || ev.completed_at;
              return (
                <div key={ev.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-4">
                  <div className="min-w-[160px] flex-1">
                    <p className="font-semibold text-foreground">{ev.team_members?.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {ev.team_job_profile_versions?.role_title_input}
                      {ev.team_members?.sector ? ` · ${ev.team_members.sector}` : ""}
                    </p>
                  </div>
                  <Badge className={statusInfo.className} variant="outline">{statusInfo.label}</Badge>
                  <div className="min-w-[140px] text-xs text-muted-foreground">
                    {lastCompleted ? new Date(lastCompleted).toLocaleDateString("pt-BR") : "—"}
                  </div>
                  <div className="min-w-[180px] text-xs">
                    {recommendation ? <span className="font-medium text-foreground">{recommendation}</span> : <span className="text-muted-foreground">—</span>}
                    {suggestedRole && <p className="text-muted-foreground">Sugestão: {suggestedRole}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {ev.status === "report_ready" && (
                      <Button size="sm" variant="outline" onClick={() => navigate(`/equipe/relatorio/${ev.id}`)}>
                        <FileText className="mr-1.5 h-3.5 w-3.5" />Relatório
                      </Button>
                    )}
                    {ev.status === "analysis_failed" && (
                      <Button size="sm" variant="outline" disabled={reprocessingId === ev.id} onClick={() => handleReprocess(ev.id)}>
                        {reprocessingId === ev.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                        Reprocessar
                      </Button>
                    )}
                    {["draft", "invite_sent", "in_progress"].includes(ev.status) && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => copyInviteLink(ev)}>
                          <Copy className="mr-1.5 h-3.5 w-3.5" />Copiar link
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleRenewInvite(ev)}>
                          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Renovar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AddTeamMemberDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ["team-evaluations", companyId] })}
      />
    </div>
  );
};

const StatCard = ({ icon: Icon, label, value }: { icon: any; label: string; value: number }) => (
  <div className="rounded-xl border border-border bg-card p-4">
    <Icon className="mb-2 h-5 w-5 text-primary" />
    <p className="text-2xl font-bold text-foreground">{value}</p>
    <p className="text-xs text-muted-foreground">{label}</p>
  </div>
);

export default AnaliseEquipe;
