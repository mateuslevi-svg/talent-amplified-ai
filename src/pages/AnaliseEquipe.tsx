import { SCORING_VERSION } from "../../supabase/functions/_shared/team-scoring";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/hooks/useCompanyId";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  Loader2, Search, Sparkles, Copy, FileText, RefreshCw, Users,
  ExternalLink, Ban, History, ArrowLeft, Repeat, AlertTriangle, Building2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import CreateTeamTestDialog from "@/components/team/CreateTeamTestDialog";

interface TeamTest {
  id: string; title: string; description: string | null; sector: string | null; deadline: string | null;
  role_mode: "fixed" | "self_reported"; fixed_role_title: string | null; status: "active" | "closed";
  share_token: string; created_at: string; job_profile_version_id: string | null;
}

interface Participation {
  id: string; test_id: string; status: string; full_name: string; sector: string | null;
  role_title_input: string; collaborator_user_id: string; email: string | null;
  completed_at: string | null; report: any; report_generated_at: string | null; created_at: string;
}

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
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

const PERIOD_OPTIONS = [
  { value: "all", label: "Todo o período" },
  { value: "30", label: "Últimos 30 dias" },
  { value: "90", label: "Últimos 90 dias" },
];

const AnaliseEquipe = () => {
  const navigate = useNavigate();
  const { initialized: authInitialized } = useAuth();
  const { data: companyId, isLoading: loadingCompanyId } = useCompanyId();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("testes");
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [reprocessingId, setReprocessingId] = useState<string | null>(null);
  const [testToClose, setTestToClose] = useState<TeamTest | null>(null);
  const [historyFilters, setHistoryFilters] = useState({ person: "", testId: "all", period: "all", status: "all" });
  const [backfillProgress, setBackfillProgress] = useState<{ running: boolean; processed: number; failed: number; remaining: number | null }>({ running: false, processed: 0, failed: 0, remaining: null });

  const {
    data: tests, isLoading: loadingTests, isError: testsError, error: testsErrorDetail, refetch: refetchTests,
  } = useQuery({
    queryKey: ["team-tests", companyId],
    enabled: !!companyId,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await (supabase.from("team_tests" as any) as any)
        .select("id, title, description, sector, deadline, role_mode, fixed_role_title, status, share_token, created_at, job_profile_version_id")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as TeamTest[];
    },
  });

  const {
    data: participations, isLoading: loadingParticipations, isError: participationsError, error: participationsErrorDetail, refetch: refetchParticipations,
  } = useQuery({
    queryKey: ["team-participations", companyId],
    enabled: !!companyId,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await (supabase.from("team_test_participations" as any) as any)
        .select("id, test_id, status, full_name, sector, role_title_input, collaborator_user_id, email, completed_at, report, report_generated_at, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as Participation[];
    },
  });

  const refetchAll = () => { refetchTests(); refetchParticipations(); };
  const isError = testsError || participationsError;

  const testsFiltered = useMemo(() => {
    return (tests || []).filter((t) => !search || t.title.toLowerCase().includes(search.toLowerCase()));
  }, [tests, search]);

  const participationsByTest = useMemo(() => {
    const map = new Map<string, Participation[]>();
    (participations || []).forEach((p) => {
      if (!map.has(p.test_id)) map.set(p.test_id, []);
      map.get(p.test_id)!.push(p);
    });
    return map;
  }, [participations]);

  const collaborators = useMemo(() => {
    const map = new Map<string, { full_name: string; sector: string | null; count: number; lastTest: string; lastDate: string; userId: string }>();
    (participations || []).forEach((p) => {
      const existing = map.get(p.collaborator_user_id);
      if (!existing || new Date(p.created_at) > new Date(existing.lastDate)) {
        map.set(p.collaborator_user_id, {
          full_name: p.full_name, sector: p.sector, count: (existing?.count || 0) + 1,
          lastTest: tests?.find((t) => t.id === p.test_id)?.title || "", lastDate: p.created_at, userId: p.collaborator_user_id,
        });
      } else {
        existing.count += 1;
      }
    });
    return Array.from(map.values()).filter((c) => !search || c.full_name.toLowerCase().includes(search.toLowerCase()));
  }, [participations, tests, search]);

  const historyFiltered = useMemo(() => {
    const now = Date.now();
    return (participations || []).filter((p) => {
      const matchesPerson = !historyFilters.person || p.full_name.toLowerCase().includes(historyFilters.person.toLowerCase());
      const matchesTest = historyFilters.testId === "all" || p.test_id === historyFilters.testId;
      const matchesStatus = historyFilters.status === "all" || p.status === historyFilters.status;
      const matchesPeriod = historyFilters.period === "all" || (now - new Date(p.created_at).getTime()) <= Number(historyFilters.period) * 86400000;
      return matchesPerson && matchesTest && matchesStatus && matchesPeriod;
    });
  }, [participations, historyFilters]);

  const copyTestLink = (test: TeamTest) => {
    const link = `${window.location.origin}/teste-equipe?token=${test.share_token}`;
    navigator.clipboard.writeText(link);
    toast.success("Link copiado!");
  };

  const handleDuplicate = async (test: TeamTest) => {
    try {
      const { error } = await (supabase.from("team_tests" as any) as any).insert({
        title: `${test.title} (cópia)`, description: test.description, sector: test.sector, deadline: test.deadline,
        role_mode: test.role_mode, fixed_role_title: test.fixed_role_title, job_profile_version_id: test.job_profile_version_id,
      });
      if (error) throw error;
      toast.success("Teste duplicado com um novo link.");
      refetchAll();
    } catch (err) {
      console.error("duplicate test failed:", err);
      toast.error("Não foi possível duplicar o teste.");
    }
  };

  const handleClose = async () => {
    if (!testToClose) return;
    try {
      const { error } = await (supabase.from("team_tests" as any) as any)
        .update({ status: "closed", closed_at: new Date().toISOString() })
        .eq("id", testToClose.id);
      if (error) throw error;
      toast.success("Teste encerrado.");
      setTestToClose(null);
      refetchAll();
    } catch (err) {
      console.error("close test failed:", err);
      toast.error("Não foi possível encerrar o teste.");
    }
  };

  const handleReprocess = async (participationId: string) => {
    setReprocessingId(participationId);
    try {
      const { error } = await supabase.functions.invoke("analyze-team-evaluation", { body: { participation_id: participationId } });
      if (error) throw error;
      toast.success("Análise concluída.");
      refetchParticipations();
    } catch (err) {
      console.error("reprocess failed:", err);
      toast.error("A análise falhou novamente. Tente mais tarde.");
      refetchParticipations();
    } finally {
      setReprocessingId(null);
    }
  };

  // Atualização automática dos scores: ao abrir a tela, o app reivindica em
  // lotes (idempotente, isolado por empresa) as avaliações sem scoring ou com
  // fórmula antiga e as recalcula. Sem botão: se a função publicada no
  // servidor não fala a fórmula esperada, o erro real é mostrado na tela e
  // nada é marcado como atualizado.
  const autoBackfillStarted = useRef(false);
  const [autoBackfillError, setAutoBackfillError] = useState<string | null>(null);

  const runAutoBackfill = async () => {
    setAutoBackfillError(null);
    let totalProcessed = 0;
    let totalFailed = 0;
    try {
      while (true) {
        const { data, error } = await supabase.functions.invoke("backfill-team-scores", { body: { batch: true, limit: 20 } });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        if (data?.formula_version !== SCORING_VERSION) {
          setAutoBackfillError(`A função publicada no servidor ainda não usa a fórmula v${SCORING_VERSION}; os scores antigos não foram atualizados.`);
          return;
        }
        totalProcessed += data.processed || 0;
        totalFailed += data.failed || 0;
        setBackfillProgress({ running: true, processed: totalProcessed, failed: totalFailed, remaining: data.remaining ?? 0 });
        if (!data.processed || (data.remaining ?? 0) <= 0) break;
      }
      if (totalProcessed > 0) {
        refetchParticipations();
        queryClient.invalidateQueries({ queryKey: ["team-participation-report"] });
      }
      if (totalFailed > 0) setAutoBackfillError(`${totalFailed} avaliação(ões) não puderam ser recalculadas; serão tentadas novamente na próxima abertura.`);
    } catch (err) {
      console.error("auto backfill scores failed:", err);
      setAutoBackfillError(`Atualização automática dos scores indisponível: ${err instanceof Error ? err.message : "erro desconhecido"}.`);
    } finally {
      setBackfillProgress((p) => ({ ...p, running: false }));
    }
  };

  useEffect(() => {
    if (!companyId || autoBackfillStarted.current) return;
    autoBackfillStarted.current = true;
    setBackfillProgress({ running: true, processed: 0, failed: 0, remaining: null });
    runAutoBackfill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const selectedTest = tests?.find((t) => t.id === selectedTestId);
  const selectedTestParticipants = selectedTestId ? (participationsByTest.get(selectedTestId) || []) : [];

  const isLoading = loadingCompanyId || loadingTests || loadingParticipations;
  // Resolved (auth settled, companyId query finished) but the user has no
  // company association — distinct from "query failed": nothing was queried
  // yet, so we must not render a false "zero" empty state here.
  const companyUnavailable = authInitialized && !loadingCompanyId && !companyId;

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Análise de Equipe</h1>
            <p className="text-sm text-muted-foreground">Gere testes, compartilhe links e acompanhe participantes e histórico.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="lg" onClick={() => setAddOpen(true)} disabled={companyUnavailable}>
              <Sparkles className="mr-2 h-4 w-4" />Gerar teste
            </Button>
          </div>
        </div>
        {autoBackfillError && (
          <p className="mb-3 rounded-lg border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-amber-800">{autoBackfillError}</p>
        )}
        {backfillProgress.running && (
          <p className="mb-3 text-xs text-muted-foreground">
            Atualizando scores automaticamente... {backfillProgress.processed} calculadas{backfillProgress.failed > 0 ? `, ${backfillProgress.failed} com falha` : ""}
            {backfillProgress.remaining !== null ? ` · ${backfillProgress.remaining} restantes` : ""}
          </p>
        )}

        {companyUnavailable ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-16 text-center">
            <Building2 className="mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">Nenhuma empresa selecionada</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Sua conta não está associada a uma empresa. Se você é superadmin, acesse esta página a partir do contexto de uma empresa específica.
            </p>
          </div>
        ) : isLoading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Carregando...</p>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-destructive/40 py-16 text-center">
            <AlertTriangle className="mb-3 h-8 w-8 text-destructive" />
            <p className="text-sm font-medium text-foreground">Não foi possível carregar a lista agora</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              {(testsErrorDetail as any)?.message || (participationsErrorDetail as any)?.message || "Tente novamente em instantes."}
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={refetchAll}>Tentar novamente</Button>
          </div>
        ) : selectedTest ? (
          <div>
            <button onClick={() => setSelectedTestId(null)} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />Voltar para Testes
            </button>
            <h2 className="mb-1 font-heading text-lg font-bold text-foreground">{selectedTest.title}</h2>
            <p className="mb-4 text-sm text-muted-foreground">{selectedTestParticipants.length} participante(s)</p>
            {selectedTestParticipants.length === 0 ? (
              <EmptyState icon={Users} title="Nenhuma participação ainda" subtitle="Compartilhe o link para começar a receber respostas." />
            ) : (
              <div className="space-y-2">
                {selectedTestParticipants.map((p) => (
                  <ParticipantRow key={p.id} p={p} onOpenReport={() => navigate(`/equipe/relatorio/${p.id}`)} onReprocess={() => handleReprocess(p.id)} reprocessing={reprocessingId === p.id} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="testes">Testes</TabsTrigger>
              <TabsTrigger value="colaboradores">Colaboradores</TabsTrigger>
              <TabsTrigger value="historico">Histórico</TabsTrigger>
            </TabsList>

            <div className="my-4 relative max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder={tab === "testes" ? "Buscar por título..." : "Buscar por nome..."} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>

            <TabsContent value="testes">
                  {testsFiltered.length === 0 ? (
                    <EmptyState icon={Sparkles} title="Nenhum teste criado" subtitle='Clique em "Gerar teste" para começar.' />
                  ) : (
                    <div className="space-y-2">
                      {testsFiltered.map((t) => {
                        const parts = participationsByTest.get(t.id) || [];
                        const inProgress = parts.filter((p) => p.status === "in_progress").length;
                        const completed = parts.filter((p) => p.status !== "in_progress").length;
                        return (
                          <div key={t.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-4">
                            <div className="min-w-[180px] flex-1">
                              <div className="flex items-center gap-2">
                                <p className="font-semibold text-foreground">{t.title}</p>
                                <Badge variant="outline" className={t.status === "active" ? "bg-emerald-500/10 text-emerald-700" : "bg-muted text-muted-foreground"}>
                                  {t.status === "active" ? "Ativo" : "Encerrado"}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">Criado em {new Date(t.created_at).toLocaleDateString("pt-BR")}</p>
                            </div>
                            <div className="flex gap-4 text-xs text-muted-foreground">
                              <span>{parts.length} participante(s)</span>
                              <span>{inProgress} em andamento</span>
                              <span>{completed} concluído(s)</span>
                            </div>
                            <div className="flex shrink-0 flex-wrap gap-1.5">
                              <Button size="sm" variant="outline" onClick={() => copyTestLink(t)}><Copy className="mr-1.5 h-3.5 w-3.5" />Copiar link</Button>
                              <Button size="sm" variant="outline" onClick={() => window.open(`/teste-equipe?token=${t.share_token}`, "_blank")}><ExternalLink className="mr-1.5 h-3.5 w-3.5" />Abrir</Button>
                              <Button size="sm" variant="outline" onClick={() => setSelectedTestId(t.id)}><FileText className="mr-1.5 h-3.5 w-3.5" />Resultados</Button>
                              <Button size="sm" variant="outline" onClick={() => handleDuplicate(t)}><Repeat className="mr-1.5 h-3.5 w-3.5" />Duplicar</Button>
                              {t.status === "active" && (
                                <Button size="sm" variant="ghost" onClick={() => setTestToClose(t)}><Ban className="mr-1.5 h-3.5 w-3.5" />Encerrar</Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="colaboradores">
                  {collaborators.length === 0 ? (
                    <EmptyState icon={Users} title="Nenhum colaborador ainda" subtitle="Os participantes aparecem aqui após responderem um teste." />
                  ) : (
                    <div className="space-y-2">
                      {collaborators.map((c) => (
                        <div key={c.userId} className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-4">
                          <div className="min-w-[180px] flex-1">
                            <p className="font-semibold text-foreground">{c.full_name}</p>
                            <p className="text-xs text-muted-foreground">{c.sector || "Setor não informado"} · {c.count} participação(ões)</p>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => { setTab("historico"); setHistoryFilters((f) => ({ ...f, person: c.full_name })); }}>
                            <History className="mr-1.5 h-3.5 w-3.5" />Ver histórico
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="historico">
                  <div className="mb-4 flex flex-wrap gap-2">
                    <Input className="w-48" placeholder="Pessoa..." value={historyFilters.person} onChange={(e) => setHistoryFilters((f) => ({ ...f, person: e.target.value }))} />
                    <Select value={historyFilters.testId} onValueChange={(v) => setHistoryFilters((f) => ({ ...f, testId: v }))}>
                      <SelectTrigger className="w-44"><SelectValue placeholder="Teste" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os testes</SelectItem>
                        {(tests || []).map((t) => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Select value={historyFilters.period} onValueChange={(v) => setHistoryFilters((f) => ({ ...f, period: v }))}>
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PERIOD_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Select value={historyFilters.status} onValueChange={(v) => setHistoryFilters((f) => ({ ...f, status: v }))}>
                      <SelectTrigger className="w-48"><SelectValue placeholder="Status" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os status</SelectItem>
                        {Object.entries(STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  {historyFiltered.length === 0 ? (
                    <EmptyState icon={History} title="Nenhum registro encontrado" subtitle="Ajuste os filtros para ver outras avaliações." />
                  ) : (
                    <div className="space-y-2">
                      {historyFiltered.map((p) => (
                        <ParticipantRow
                          key={p.id} p={p}
                          testTitle={tests?.find((t) => t.id === p.test_id)?.title}
                          onOpenReport={() => navigate(`/equipe/relatorio/${p.id}`)}
                          onReprocess={() => handleReprocess(p.id)}
                          reprocessing={reprocessingId === p.id}
                        />
                      ))}
                    </div>
                  )}
                </TabsContent>
          </Tabs>
        )}
      </div>

      <CreateTeamTestDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        companyId={companyId ?? null}
        onCreated={() => { queryClient.invalidateQueries({ queryKey: ["team-tests", companyId] }); }}
      />

      <AlertDialog open={!!testToClose} onOpenChange={(open) => !open && setTestToClose(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Encerrar "{testToClose?.title}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Ninguém mais poderá iniciar ou enviar respostas por este link. Participações e resultados já salvos permanecem disponíveis.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleClose}>Encerrar teste</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const EmptyState = ({ icon: Icon, title, subtitle }: { icon: any; title: string; subtitle: string }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-16 text-center">
    <Icon className="mb-3 h-8 w-8 text-muted-foreground" />
    <p className="text-sm font-medium text-foreground">{title}</p>
    <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
  </div>
);

const ParticipantRow = ({ p, testTitle, onOpenReport, onReprocess, reprocessing }: { p: Participation; testTitle?: string; onOpenReport: () => void; onReprocess: () => void; reprocessing: boolean }) => {
  const statusInfo = STATUS_LABEL[p.status] || STATUS_LABEL.in_progress;
  const recommendation = p.report?.recommendation ? RECOMMENDATION_LABEL[p.report.recommendation] : null;
  const suggestedRole = p.report?.alternative_roles?.[0]?.name || null;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card p-4">
      <div className="min-w-[160px] flex-1">
        <p className="font-semibold text-foreground">{p.full_name}</p>
        <p className="text-xs text-muted-foreground">{p.role_title_input}{p.sector ? ` · ${p.sector}` : ""}{testTitle ? ` · ${testTitle}` : ""}</p>
      </div>
      <Badge className={statusInfo.className} variant="outline">{statusInfo.label}</Badge>
      <div className="min-w-[120px] text-xs text-muted-foreground">
        {p.report_generated_at || p.completed_at ? new Date(p.report_generated_at || p.completed_at!).toLocaleDateString("pt-BR") : "—"}
      </div>
      <div className="min-w-[180px] text-xs">
        {recommendation ? <span className="font-medium text-foreground">{recommendation}</span> : <span className="text-muted-foreground">—</span>}
        {suggestedRole && <p className="text-muted-foreground">Sugestão: {suggestedRole}</p>}
      </div>
      <div className="flex shrink-0 gap-1.5">
        {p.status === "report_ready" && (
          <Button size="sm" variant="outline" onClick={onOpenReport}><FileText className="mr-1.5 h-3.5 w-3.5" />Ver análise completa</Button>
        )}
        {p.status === "analysis_failed" && (
          <Button size="sm" variant="outline" disabled={reprocessing} onClick={onReprocess}>
            {reprocessing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
            Reprocessar
          </Button>
        )}
      </div>
    </div>
  );
};

export default AnaliseEquipe;
