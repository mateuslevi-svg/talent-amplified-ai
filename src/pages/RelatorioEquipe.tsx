import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { toast } from "sonner";
import {
  Loader2, ArrowLeft, AlertTriangle, RefreshCw, History, Info, FileText, GitCompareArrows, Briefcase,
  Target, Code2, Users, Brain, ClipboardList, Star, Shuffle, CheckCircle2, ListChecks, Flag, HelpCircle,
  MessageSquare, Calculator, ListOrdered,
} from "lucide-react";
import ManagerAssessmentForm from "@/components/team/ManagerAssessmentForm";
import QuestionnaireViewer from "@/components/team/QuestionnaireViewer";
import RoleComparisonTab from "@/components/team/RoleComparisonTab";
import { buildScoring, computeConsolidatedScore, scoringVersionState, SCORING_VERSION, SCORING_WEIGHTS_CURRENT } from "../../supabase/functions/_shared/team-scoring";

const normalizeScoringForDisplay = (s: any) => {
  const a = s.technical_knowledge?.score ?? null;
  const b = s.practical_application?.score ?? null;
  const c = s.role_performance?.score ?? null;
  const consolidated = computeConsolidatedScore(a, b, c);
  const isCurrent = s.weights?.version === SCORING_WEIGHTS_CURRENT.version;
  return {
    ...s,
    weights: isCurrent ? s.weights : { ...SCORING_WEIGHTS_CURRENT, version: SCORING_WEIGHTS_CURRENT.version },
    role_performance: s.role_performance || { score: null, basis: "Não avaliado — nenhuma avaliação estruturada do gestor com nota geral foi registrada." },
    consolidated: {
      ...consolidated,
      note: consolidated.status === "complete"
        ? "Índice interno do produto, calculado com os três componentes previstos pelo modelo. Não representa probabilidade de sucesso nem comprovação de adequação profissional."
        : "Falta a avaliação do gestor (desempenho no cargo), componente obrigatório para o índice composto. Sem ela, não se calcula um número de aderência — a média parcial dos instrumentos já respondidos fica disponível só como referência, nos detalhes.",
    },
  };
};

const RECOMMENDATION_LABEL: Record<string, string> = {
  permanencia: "Permanência no cargo atual",
  permanencia_com_plano: "Permanência com plano de desenvolvimento",
  explorar_outra_funcao: "Explorar outra função",
  evidencia_insuficiente: "Evidência insuficiente para recomendar",
};

const EVIDENCE_LABEL: Record<string, string> = {
  demonstrado: "Demonstrado (execução real observada)",
  parcial: "Parcial (conhecimento teórico, execução não verificada)",
  nao_avaliado: "Não avaliado",
};

const BEHAVIORAL_STATUS_LABEL: Record<string, string> = {
  completed: "Concluído",
  pending: "Pendente",
  skipped_unavailable: "Pulado (instrumento indisponível)",
  unknown_historical: "Motivo não registrado (avaliação antiga)",
};

const TABS = ["visaogeral", "scores", "questionarios", "interesses", "gestor", "comparacao"] as const;
type TabKey = (typeof TABS)[number];

const RelatorioEquipe = () => {
  const { participationId } = useParams();
  const queryClient = useQueryClient();
  const [reanalyzing, setReanalyzing] = useState(false);
  const [calculatingScores, setCalculatingScores] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("visaogeral");
  const [openItems, setOpenItems] = useState<string[]>([]);
  const [autoRecalcError, setAutoRecalcError] = useState<string | null>(null);
  const autoRecalcTried = useRef<string | null>(null);
  const scrollTargets = useRef<Record<string, HTMLElement | null>>({});

  const { data: evaluation, isLoading, isError } = useQuery({
    queryKey: ["team-participation-report", participationId],
    enabled: !!participationId,
    queryFn: async () => {
      const { data, error } = await (supabase.from("team_test_participations" as any) as any)
        .select("*, team_job_profile_versions(role_title_input, reviewed_profile, created_at)")
        .eq("id", participationId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const behavioralAttemptId = evaluation?.behavioral_attempt_id || null;
  const { data: behavioralDetail } = useQuery({
    queryKey: ["team-report-behavioral", behavioralAttemptId],
    enabled: !!behavioralAttemptId,
    queryFn: async () => {
      const { data: attempt } = await (supabase.from("behavioral_assessment_attempts" as any) as any)
        .select("version_id").eq("id", behavioralAttemptId).maybeSingle();
      if (!attempt) return null;
      const [itemsRes, responsesRes, versionRes] = await Promise.all([
        (supabase.from("behavioral_instrument_items" as any) as any).select("id, dimension, order_index, statement").eq("version_id", attempt.version_id).eq("is_active", true).order("order_index"),
        (supabase.from("behavioral_assessment_responses" as any) as any).select("item_id, value").eq("attempt_id", behavioralAttemptId),
        (supabase.from("behavioral_instrument_versions" as any) as any).select("version_number, calculation_rule").eq("id", attempt.version_id).maybeSingle(),
      ]);
      const responses: Record<string, number> = {};
      (responsesRes.data || []).forEach((r: any) => { responses[r.item_id] = r.value; });
      return { items: itemsRes.data || [], responses, versionNumber: versionRes.data?.version_number ?? null, calculationRule: versionRes.data?.calculation_rule ?? null };
    },
  });

  const refreshReport = () => {
    queryClient.invalidateQueries({ queryKey: ["team-participation-report", participationId] });
    queryClient.invalidateQueries({ queryKey: ["team-participations"] });
  };

  // A função publicada precisa falar a mesma versão de fórmula que esta
  // tela espera; senão "deploy concluído" seria só o front atualizado.
  const publishedFormulaMismatch = (data: any) => data?.formula_version !== SCORING_VERSION;
  const MISMATCH_MSG = `A função publicada no servidor ainda não usa a fórmula v${SCORING_VERSION} (as Edge Functions precisam ser publicadas novamente). Nada foi marcado como atualizado.`;

  const handleReanalyze = async () => {
    if (!participationId) return;
    setReanalyzing(true);
    try {
      const { data, error } = await supabase.functions.invoke("analyze-team-evaluation", { body: { participation_id: participationId, force: true } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (publishedFormulaMismatch(data)) {
        toast.error(MISMATCH_MSG);
      } else {
        toast.success("Reanálise concluída. A versão anterior foi preservada no histórico.");
      }
      refreshReport();
    } catch (err) {
      console.error("reanalyze failed:", err);
      toast.error("Não foi possível reanalisar agora.");
    } finally {
      setReanalyzing(false);
    }
  };

  // force=true recalcula mesmo que a versão gravada já seja a atual (ex.: depois
  // de salvar a avaliação do gestor). É idempotente: sem mudança, nada é gravado.
  const handleCalculateScores = async (silent = false): Promise<boolean> => {
    if (!participationId) return false;
    setCalculatingScores(true);
    setAutoRecalcError(null);
    try {
      const { data, error } = await supabase.functions.invoke("backfill-team-scores", { body: { participation_id: participationId, force: true } });
      if (error) throw error;
      if (data?.success === false || data?.error) throw new Error(data?.error || "falha no cálculo");
      if (publishedFormulaMismatch(data)) {
        setAutoRecalcError(MISMATCH_MSG);
        if (!silent) toast.error(MISMATCH_MSG);
        return false;
      }
      if (!silent) toast.success(data?.result?.status === "unchanged" ? "Os scores gravados já estavam corretos." : "Scores atualizados a partir das respostas originais.");
      refreshReport();
      return true;
    } catch (err) {
      console.error("calculate scores failed:", err);
      const msg = `Não foi possível atualizar os scores gravados: ${err instanceof Error ? err.message : "erro desconhecido"}. Nada foi marcado como concluído.`;
      setAutoRecalcError(msg);
      if (!silent) toast.error(msg);
      return false;
    } finally {
      setCalculatingScores(false);
    }
  };

  const handleManagerSaved = async () => {
    refreshReport();
    const ok = await handleCalculateScores();
    if (!ok) toast.warning("Avaliação do gestor salva, mas os scores gravados ainda não foram atualizados. Os números exibidos já refletem a avaliação.");
  };

  // "Ver evidências": muda de aba e, se o item existir no accordion da
  // Visão Geral, abre-o e rola/foca até ele — nunca deixa o link "morto".
  const goToEvidence = (tab: TabKey, accordionValue?: string) => {
    setActiveTab(tab);
    if (accordionValue) {
      setOpenItems((prev) => (prev.includes(accordionValue) ? prev : [...prev, accordionValue]));
      setTimeout(() => {
        const el = scrollTargets.current[accordionValue];
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
        el?.focus({ preventScroll: true });
      }, 80);
    }
  };

  // Recalculo automático: ao abrir um relatório cujos scores gravados estão
  // ausentes, em versão antiga/ilegível ou divergentes dos dados atuais, o app
  // grava o recálculo sozinho (uma tentativa por relatório por abertura).
  useEffect(() => {
    if (!evaluation || !participationId || evaluation.status !== "report_ready" || !evaluation.report) return;
    if (autoRecalcTried.current === participationId) return;
    const state = scoringVersionState(evaluation.report.scoring);
    if (state === "newer") return;
    let differs = false;
    if (state === "current" && evaluation.technical_quiz?.questions?.length) {
      const liveNow = buildScoring(evaluation.technical_quiz, evaluation.manager_assessment).scoring;
      const strip = (x: any) => JSON.stringify(x ? { ...x, calculated_at: undefined } : null);
      differs = strip(liveNow) !== strip(evaluation.report.scoring);
    }
    if (state === "current" && !differs) return;
    autoRecalcTried.current = participationId;
    handleCalculateScores(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluation, participationId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      </div>
    );
  }

  if (isError || !evaluation || !evaluation.report) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container flex min-h-[60vh] flex-col items-center justify-center text-center">
          <AlertTriangle className="mb-3 h-8 w-8 text-destructive" />
          <p className="text-sm text-foreground">Relatório ainda não disponível para esta avaliação.</p>
          <Link to="/equipe" className="mt-4"><Button variant="outline">Voltar para Análise de Equipe</Button></Link>
        </div>
      </div>
    );
  }

  const report = evaluation.report;
  const member = { full_name: evaluation.full_name, sector: evaluation.sector };
  const version = evaluation.team_job_profile_versions;
  const quizReport = report.quiz_scores;
  const behavioral = report.behavioral_indices;
  const rawScoring = report.scoring;
  const versionState = scoringVersionState(rawScoring);
  // Os números exibidos são sempre apurados agora, de forma determinística,
  // a partir das respostas originais e da avaliação do gestor atuais (mesmo
  // módulo do backend). O que está gravado no relatório é comparado a eles
  // só para avisar quando está ausente, desatualizado ou divergente.
  const hasQuiz = !!evaluation.technical_quiz?.questions?.length;
  const live = hasQuiz ? buildScoring(evaluation.technical_quiz, evaluation.manager_assessment) : null;
  const stableJson = (x: any) => JSON.stringify(x ? { ...x, calculated_at: undefined } : null);
  const persistedDiffers = !!rawScoring && versionState === "current" && !!live && stableJson(rawScoring) !== stableJson(live.scoring);
  const scoringOutdated = versionState !== "current" || persistedDiffers;
  const scoring = live ? live.scoring : rawScoring ? normalizeScoringForDisplay(rawScoring) : null;
  const quizView = live ? live.quizGrading : quizReport;
  const roleStatus: "missing" | "incomplete" | "complete" = scoring?.role_performance?.status ?? (scoring?.role_performance?.score != null ? "complete" : "missing");
  const situationalDetails = (quizView?.details || []).filter((d: any) => d.type !== "practical");
  const practicalDetails = (quizView?.details || []).filter((d: any) => d.type === "practical");
  const situationalAnswered = situationalDetails.filter((d: any) => d.answered).length;
  const situationalScored = situationalDetails.filter((d: any) => d.status === "scored").length;
  const practicalScored = practicalDetails.filter((d: any) => d.status === "scored");
  const bannerMessage =
    versionState === "absent" ? "Os scores deste relatório ainda não foram gravados. Os números abaixo foram calculados agora, a partir das respostas originais."
    : versionState === "outdated" ? `Os scores gravados usam a fórmula v${rawScoring?.weights?.version ?? "?"} (a atual é v${SCORING_VERSION}). Os números abaixo já usam a fórmula atual; a atualização do relatório é feita automaticamente.`
    : versionState === "invalid" ? "A versão da fórmula gravada neste relatório está ilegível. Os números abaixo foram recalculados agora; o registro é corrigido automaticamente."
    : versionState === "newer" ? `Este relatório foi calculado por uma fórmula mais nova (v${rawScoring?.weights?.version}) do que a esperada por esta tela (v${SCORING_VERSION}). Atualize a página; se persistir, a publicação do front está desatualizada.`
    : "Os dados mudaram desde o último cálculo gravado (por exemplo, a avaliação do gestor). Os números abaixo já refletem os dados atuais; a atualização do relatório é feita automaticamente.";
  const history = Array.isArray(evaluation.report_history) ? evaluation.report_history : [];
  const isInsufficientEvidence = report.recommendation === "evidencia_insuficiente";

  const interestsCount = (evaluation.interests?.responses || []).filter((r: any) => !r.unsure && r.answer).length;
  const quizAnsweredCount = Object.keys(evaluation.technical_quiz?.answers || {}).length;
  const quizTotalCount = (evaluation.technical_quiz?.questions || []).length;

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="mx-auto w-full max-w-[1440px] overflow-x-hidden px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link to="/equipe" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />Voltar
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {history.length > 0 && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><History className="h-3.5 w-3.5" />v{report.report_version || 1} · {history.length} versão(ões) anterior(es)</span>
            )}
            <Button size="sm" variant="outline" onClick={handleReanalyze} disabled={reanalyzing}>
              {reanalyzing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
              Reanalisar
            </Button>
            <Button size="sm" variant="outline" onClick={() => goToEvidence("visaogeral", "historico")} title="Ver histórico de versões do relatório">
              <History className="mr-1.5 h-3.5 w-3.5" />Ver histórico
            </Button>
          </div>
        </div>

        {(evaluation.status !== "report_ready" || scoringOutdated) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-800">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {evaluation.status !== "report_ready"
                ? <>Novos dados disponíveis — reanálise necessária. O relatório abaixo é o <strong>anterior</strong> à complementação mais recente.</>
                : bannerMessage}
            </span>
            {evaluation.status !== "report_ready" ? (
              <Button size="sm" variant="outline" onClick={handleReanalyze} disabled={reanalyzing}>
                {reanalyzing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                Reanalisar agora
              </Button>
            ) : calculatingScores ? (
              <span className="flex items-center gap-1.5 text-xs"><Loader2 className="h-3.5 w-3.5 animate-spin" />Atualizando automaticamente…</span>
            ) : autoRecalcError ? (
              <span className="max-w-xl text-xs font-medium text-destructive">{autoRecalcError}</span>
            ) : null}
          </div>
        )}
        {report.narrative_outdated && evaluation.status === "report_ready" && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 p-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-2"><Info className="h-4 w-4 shrink-0" />Resultados atualizados — a análise narrativa abaixo foi escrita com base nos números anteriores. Reanálise recomendada.</span>
            <Button size="sm" variant="outline" onClick={handleReanalyze} disabled={reanalyzing}>Reanalisar</Button>
          </div>
        )}

        {/* Cabeçalho compacto */}
        <div className="mb-4 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate font-heading text-lg font-bold text-foreground">{member?.full_name}</h1>
              <p className="truncate text-xs text-muted-foreground">
                {version?.role_title_input}{member?.sector ? ` · ${member.sector}` : ""} · {new Date(report.generated_at || evaluation.report_generated_at).toLocaleDateString("pt-BR")}
              </p>
            </div>
            <Badge variant="outline" className={isInsufficientEvidence ? "bg-secondary text-muted-foreground" : "bg-emerald-500/10 text-emerald-700"}>
              {RECOMMENDATION_LABEL[report.recommendation] || report.recommendation}
            </Badge>
          </div>
          {report.alternative_roles?.[0] && (
            <p className="mt-2 text-sm text-foreground">
              {isInsufficientEvidence ? "Cargo a explorar (hipótese, não recomendação definitiva): " : "Cargo sugerido pela IA: "}
              <strong>{report.alternative_roles[0].name}</strong>
            </p>
          )}
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabKey)}>
          <TabsList className="mb-4 flex-wrap">
            <TabsTrigger value="visaogeral">Visão geral</TabsTrigger>
            <TabsTrigger value="scores">Scores</TabsTrigger>
            <TabsTrigger value="questionarios">Questionários</TabsTrigger>
            <TabsTrigger value="interesses">Interesses</TabsTrigger>
            <TabsTrigger value="gestor">Avaliação do gestor</TabsTrigger>
            <TabsTrigger value="comparacao">Comparação de cargos</TabsTrigger>
          </TabsList>

          <TabsContent value="visaogeral">
            {/* Indicadores sempre visíveis */}
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <MetricCard
                icon={Code2} label="Conhecimento técnico"
                value={scoring?.technical_knowledge.score}
                sub={quizView?.practical_scorable !== undefined ? `${quizView.practical_correct}/${quizView.practical_scorable} acertos` : undefined}
              />
              <MetricCard
                icon={ListOrdered} label="Julgamento situacional"
                value={scoring?.practical_application.score}
                valueLabel={scoring?.practical_application.score == null ? (situationalDetails.length > 0 && situationalScored === 0 ? "Pontuação indisponível" : "Não avaliado") : undefined}
                sub={`${situationalDetails.length} questões · ${situationalAnswered} respondidas · ${situationalScored} corrigíveis`}
              />
              <MetricCard
                icon={Target} label="Desempenho observado"
                value={roleStatus === "complete" ? scoring?.role_performance?.score : null}
                valueLabel={roleStatus === "complete" ? undefined : roleStatus === "incomplete" ? "Avaliação do gestor incompleta" : "Aguardando avaliação do gestor"}
                sub={roleStatus === "complete" ? "Avaliação do gestor" : undefined}
                action={roleStatus === "complete" ? undefined : { label: "Abrir avaliação do gestor", onClick: () => setActiveTab("gestor") }}
              />
              <MetricCard
                icon={CheckCircle2} label="Cobertura do score"
                value={scoring ? Math.round(scoring.consolidated.weighted_coverage * 100) : null}
                suffix={scoring ? "%" : undefined}
                sub={scoring ? `${scoring.consolidated.components_available} de ${scoring.consolidated.components_total} componentes · ${quizView?.questions_answered ?? 0} respondidas / ${practicalScored.length + situationalScored} corrigíveis` : "Sem questionário para calcular"}
              />
            </div>

            <Accordion type="multiple" value={openItems} onValueChange={setOpenItems} className="space-y-2">
              <AccordionSection value="resumo" icon={FileText} title="Resumo executivo" scrollTargets={scrollTargets}>
                <p className="text-sm text-muted-foreground">{report.summary_exec}</p>
              </AccordionSection>

              <AccordionSection
                value="integrada" icon={GitCompareArrows} title="Análise integrada" scrollTargets={scrollTargets}
                status={report.integrated_analysis ? `${report.integrated_analysis.convergences?.length || 0} convergência(s) · ${report.integrated_analysis.divergences?.length || 0} divergência(s)` : undefined}
              >
                {report.integrated_analysis ? (
                  <div className="space-y-3">
                    <ListBlock title="Convergências entre fontes" items={report.integrated_analysis.convergences} empty="Nenhuma destacada." />
                    <ListBlock title="Divergências entre fontes" items={report.integrated_analysis.divergences} empty="Nenhuma identificada." />
                    <ListBlock title="Hipóteses a verificar" items={report.integrated_analysis.hypotheses_to_verify} empty="Nenhuma." />
                  </div>
                ) : <p className="text-sm text-muted-foreground">Não disponível — avaliação anterior a esta seção. Reanalise para gerar.</p>}
              </AccordionSection>

              <AccordionSection value="cargo" icon={Briefcase} title="Cargo e experiência" scrollTargets={scrollTargets}>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p><strong className="text-foreground">Cargo informado:</strong> {evaluation.role_title_input || "N/I"}{evaluation.time_in_role ? ` · ${evaluation.time_in_role}` : ""}</p>
                  {evaluation.activities_description && <p><strong className="text-foreground">Atividades descritas pelo colaborador:</strong> {evaluation.activities_description}</p>}
                  {evaluation.experience_confirmation?.notes && <p><strong className="text-foreground">Observações sobre experiência:</strong> {evaluation.experience_confirmation.notes}</p>}
                  {(evaluation.report_input_snapshot?.candidate_experience_snapshot?.length || evaluation.report_input_snapshot?.candidate_education_snapshot?.length) ? (
                    <ul className="list-disc space-y-0.5 pl-5">
                      {(evaluation.report_input_snapshot?.candidate_experience_snapshot || []).map((e: any, i: number) => <li key={`e${i}`}>{e.title} @ {e.company_name}{e.is_current ? " (atual)" : ""}</li>)}
                      {(evaluation.report_input_snapshot?.candidate_education_snapshot || []).map((e: any, i: number) => <li key={`ed${i}`}>{e.degree} — {e.institution}</li>)}
                    </ul>
                  ) : <p className="text-xs italic">Nenhuma experiência ou formação cadastrada no perfil no momento da análise.</p>}
                </div>
              </AccordionSection>

              <AccordionSection value="aderencia" icon={Target} title="Aderência ao cargo atual" scrollTargets={scrollTargets}>
                <p className="text-sm text-muted-foreground">{report.adherence_current_role}</p>
                <Button size="sm" variant="ghost" className="mt-2 text-xs" onClick={() => goToEvidence("questionarios")}>Ver evidências »</Button>
              </AccordionSection>

              <AccordionSection value="hard" icon={Code2} title="Hard skills" scrollTargets={scrollTargets} status={`${(report.hard_skills_assessment || []).length} competência(s)`}>
                <SkillTable items={report.hard_skills_assessment} />
              </AccordionSection>

              <AccordionSection value="soft" icon={Users} title="Soft skills" scrollTargets={scrollTargets} status={`${(report.soft_skills_assessment || []).length} competência(s)`}>
                <SkillTable items={report.soft_skills_assessment} />
              </AccordionSection>

              <AccordionSection
                value="comportamental" icon={Brain} title="Perfil comportamental" scrollTargets={scrollTargets}
                status={BEHAVIORAL_STATUS_LABEL[evaluation.behavioral_status] || undefined}
              >
                {behavioral ? (
                  <div className="space-y-2">
                    {(["index_d", "index_i", "index_s", "index_c"] as const).map((k, i) => (
                      <div key={k}>
                        <div className="mb-1 flex justify-between text-xs"><span className="font-medium text-foreground">{["Dominância (D)", "Influência (I)", "Estabilidade (S)", "Conformidade (C)"][i]}</span><span>{behavioral[k]}/100 (índice, não percentual de aptidão)</span></div>
                        <Progress value={behavioral[k]} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {evaluation.behavioral_status === "skipped_unavailable"
                      ? "Não avaliado — etapa pulada porque não havia instrumento publicado. Pode ser completada depois pelo mesmo link."
                      : evaluation.behavioral_status === "unknown_historical"
                      ? "Não avaliado — avaliação anterior ao registro explícito do motivo; não é possível afirmar com certeza se foi indisponibilidade do instrumento."
                      : "Não avaliado."}
                  </p>
                )}
                <p className="mt-3 text-sm text-muted-foreground">{report.behavioral_notes}</p>
                <p className="mt-2 flex items-start gap-1.5 text-xs italic text-muted-foreground"><Info className="mt-0.5 h-3 w-3 shrink-0" />Índices de preferência comportamental (instrumento próprio), não uma medida de desempenho ou aptidão.</p>
              </AccordionSection>

              <AccordionSection
                value="questionario" icon={ClipboardList} title="Análise do questionário" scrollTargets={scrollTargets}
                status={quizTotalCount > 0 ? `${quizAnsweredCount} de ${quizTotalCount} questões respondidas` : undefined}
              >
                {quizView?.by_competency?.length ? (
                  <div className="space-y-2">
                    <CompetencyTable rows={quizView.by_competency} />
                    <Button size="sm" variant="ghost" className="text-xs" onClick={() => goToEvidence("questionarios")}>Ver perguntas e respostas completas »</Button>
                  </div>
                ) : <p className="text-sm text-muted-foreground">Sem dados de questionário disponíveis.</p>}
              </AccordionSection>

              <AccordionSection value="interesses-resumo" icon={Star} title="Interesses profissionais" scrollTargets={scrollTargets} status={interestsCount > 0 ? `${interestsCount} resposta(s) registrada(s)` : "Sem respostas registradas"}>
                <p className="text-sm text-muted-foreground">{report.interests_analysis?.summary || report.interests_notes || "Sem interpretação disponível."}</p>
                <Button size="sm" variant="ghost" className="mt-2 text-xs" onClick={() => goToEvidence("interesses")}>Ver respostas originais »</Button>
              </AccordionSection>

              <AccordionSection value="alternativos" icon={Shuffle} title="Comparação com cargos sugeridos" scrollTargets={scrollTargets} status={`${(report.alternative_roles || []).length} hipótese(s)`}>
                {(report.alternative_roles || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum cargo alternativo sugerido com fundamento suficiente.</p>
                ) : (
                  <div className="space-y-3">
                    {report.alternative_roles.map((r: any, i: number) => (
                      <div key={i} className="rounded-lg border border-border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-foreground">{r.name}</p>
                          <Badge variant="outline" className="text-[10px]">{isInsufficientEvidence ? "Hipótese para avaliação complementar" : "Necessita validação"}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{r.reasons}</p>
                        <p className="mt-2 text-xs"><strong className="text-foreground">Competências transferíveis (com evidência):</strong> {(r.transferable_skills || []).join(", ") || "—"}</p>
                        <p className="mt-1 text-xs"><strong className="text-foreground">Requisitos ainda não avaliados:</strong> {(r.gaps || []).join(", ") || "—"}</p>
                        <p className="mt-1 text-xs"><strong className="text-foreground">Próximos passos:</strong> {(r.next_steps || []).join("; ") || "—"}</p>
                      </div>
                    ))}
                  </div>
                )}
              </AccordionSection>

              <AccordionSection value="justificativas" icon={CheckCircle2} title="Justificativas e evidências" scrollTargets={scrollTargets} status={`${(report.strengths || []).length} ponto(s)`}>
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{(report.strengths || []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
              </AccordionSection>

              <AccordionSection value="contradicoes" icon={AlertTriangle} title="Contradições entre fontes" scrollTargets={scrollTargets} status={(report.contradictions || []).length > 0 ? `${report.contradictions.length} ponto(s) para verificar` : undefined}>
                <ListBlock items={report.contradictions} empty="Nenhuma contradição identificada entre as fontes disponíveis." />
              </AccordionSection>

              <AccordionSection value="plano" icon={Flag} title="Plano de desenvolvimento" scrollTargets={scrollTargets} status={`${(report.development_needs || []).length} item(ns)`}>
                {(report.development_needs || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma necessidade de desenvolvimento identificada.</p>
                ) : (
                  <div className="space-y-3">
                    {report.development_needs.map((d: any, i: number) => (
                      <div key={i} className="rounded-lg border border-border p-3 text-sm">
                        <p className="font-semibold text-foreground">{typeof d === "string" ? d : d.area}</p>
                        {typeof d !== "string" && (
                          <>
                            <p className="mt-1 text-xs text-muted-foreground"><strong className="text-foreground">Evidência:</strong> {d.evidence}</p>
                            <p className="mt-1 text-xs text-muted-foreground"><strong className="text-foreground">Impacto possível:</strong> {d.possible_impact}</p>
                            <p className="mt-1 text-xs text-muted-foreground"><strong className="text-foreground">Ação de desenvolvimento:</strong> {d.development_action}</p>
                            <p className="mt-1 text-xs text-muted-foreground"><strong className="text-foreground">Como verificar evolução:</strong> {d.how_to_verify_progress}</p>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </AccordionSection>

              <AccordionSection value="limitacoes" icon={HelpCircle} title="Limitações da avaliação" scrollTargets={scrollTargets} status={`${(report.evidence_limitations || []).length} item(ns)`}>
                <ListBlock items={report.evidence_limitations} empty="Nenhuma limitação registrada." />
              </AccordionSection>

              <AccordionSection value="pendencias" icon={ListChecks} title="Pendências de verificação" scrollTargets={scrollTargets} status={`${(report.pending_verification || []).length} item(ns)`}>
                <ListBlock items={report.pending_verification} empty="Nenhuma pendência registrada." />
              </AccordionSection>

              <AccordionSection value="roteiro" icon={MessageSquare} title="Roteiro de conversa com o gestor" scrollTargets={scrollTargets} status={`${(report.validation_questions || []).length} pergunta(s)`}>
                <ListBlock items={report.validation_questions} empty="Nenhuma pergunta sugerida." />
              </AccordionSection>

              <AccordionSection value="metodologia" icon={Calculator} title="Metodologia e memória de cálculo" scrollTargets={scrollTargets}>
                {scoring ? (
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>Fórmula versão {scoring.weights.version}. Pesos: A {Math.round(scoring.weights.technical_knowledge * 100)}% · B {Math.round(scoring.weights.practical_application * 100)}% · C {Math.round(scoring.weights.role_performance * 100)}%. Componente(s) obrigatório(s): {(scoring.weights.required || []).map((k: string) => ({ technical_knowledge: "A", practical_application: "B", role_performance: "C" }[k] || k)).join(", ") || "nenhum"}.</p>
                    <p className="italic">{scoring.weights.note}</p>
                    <p>Calculado em {new Date(scoring.calculated_at).toLocaleString("pt-BR")}.</p>
                  </div>
                ) : <p className="text-sm text-muted-foreground">Scores ainda não calculados para esta avaliação.</p>}
              </AccordionSection>

              <AccordionItem value="historico" className="rounded-xl border border-border bg-card px-4">
                <AccordionTrigger className="py-3 text-sm hover:no-underline" ref={(el) => { scrollTargets.current["historico"] = el; }}>
                  <span className="flex items-center gap-2"><History className="h-4 w-4 text-primary" /><span className="font-semibold text-foreground">Histórico de versões</span></span>
                  <span className="ml-auto mr-2 text-xs text-muted-foreground">{history.length} versão(ões) anterior(es)</span>
                </AccordionTrigger>
                <AccordionContent>
                  {history.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Esta é a primeira versão do relatório.</p>
                  ) : (
                    <ul className="space-y-2 text-sm text-muted-foreground">
                      {history.slice().reverse().map((h: any, i: number) => (
                        <li key={i} className="rounded-lg border border-border p-2.5">
                          v{h.version} · {h.generated_at ? new Date(h.generated_at).toLocaleString("pt-BR") : "N/D"} · motivo: {h.trigger_reason === "initial" ? "geração inicial" : h.trigger_reason === "reanalysis" ? "reanálise" : h.trigger_reason === "behavioral_catchup" ? "complementação comportamental" : h.trigger_reason === "scores_backfill" ? "recálculo de scores" : h.trigger_reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </TabsContent>

          <TabsContent value="scores">
            <p className="mb-4 flex items-start gap-1.5 rounded-lg bg-secondary/30 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Como cada etapa alimenta os scores: o questionário técnico (gabarito objetivo) vira o score A; as questões situacionais do mesmo questionário viram o score B (julgamento em cenários hipotéticos, não execução comprovada); a avaliação estruturada do gestor vira o score C. Experiência, autoavaliação, comportamental e interesses <strong>não</strong> entram em nenhum score — servem só para a análise qualitativa, para não contar a mesma evidência duas vezes. Esse backfill recalcula só os scores (determinístico); as seções narrativas novas (análise por competência, análise integrada, interpretação de interesses) só são geradas numa reanálise.
            </p>
            {!scoring ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-center">
                <p className="text-sm text-muted-foreground">Esta avaliação não tem questionário salvo, então não há scores a calcular.</p>
              </div>
            ) : (
              <>
                <Section title={scoring.consolidated.status === "complete" ? "D · Índice composto da avaliação" : "D · Consolidado pendente"}>
                  {scoring.consolidated.status === "complete" ? (
                    <>
                      <div className="mb-2 flex items-center gap-2">
                        <span className="text-3xl font-bold text-foreground">{Math.round(scoring.consolidated.score)}</span>
                        <span className="text-sm text-muted-foreground">/ 100</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{scoring.consolidated.note}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-foreground">Consolidado pendente</p>
                      <p className="mt-1 text-xs text-muted-foreground">{scoring.consolidated.note}</p>
                      {scoring.consolidated.partial_average !== null && (
                        <p className="mt-2 rounded-lg bg-secondary/30 p-2 text-xs text-muted-foreground">
                          Resultado parcial dos instrumentos respondidos: <strong className="text-foreground">{Math.round(scoring.consolidated.partial_average)}/100</strong> (não é um índice de aderência ao cargo).
                        </p>
                      )}
                    </>
                  )}
                  <div className="mt-3 grid grid-cols-3 gap-3 text-xs text-muted-foreground">
                    <div><p className="font-semibold text-foreground">Cobertura ponderada</p><p>{Math.round(scoring.consolidated.weighted_coverage * 100)}% dos pesos previstos</p></div>
                    <div><p className="font-semibold text-foreground">Componentes disponíveis</p><p>{scoring.consolidated.components_available} de {scoring.consolidated.components_total}</p></div>
                    <div><p className="font-semibold text-foreground">Questões</p><p>{quizView?.questions_answered ?? 0} respondidas de {quizView?.questions_total ?? 0} · {practicalScored.length + situationalScored} corrigíveis</p></div>
                  </div>
                  <p className="mt-3 text-[10px] italic text-muted-foreground">Pesos (v{scoring.weights.version}): A {Math.round(scoring.weights.technical_knowledge * 100)}% · B {Math.round(scoring.weights.practical_application * 100)}% · C {Math.round(scoring.weights.role_performance * 100)}%. Índice interno do produto — não representa probabilidade de sucesso nem comprovação de adequação profissional, e não é uma medida de confiança estatística.</p>
                </Section>

                <Section title="A · Conhecimento técnico"><ScoreRow value={scoring.technical_knowledge.score} basis={scoring.technical_knowledge.basis} /></Section>
                <Section title="B · Julgamento situacional"><ScoreRow value={scoring.practical_application.score} basis={scoring.practical_application.basis} /></Section>
                <Section title="C · Desempenho no cargo (avaliação do gestor)"><ScoreRow value={scoring.role_performance.score} basis={scoring.role_performance.basis} /></Section>

                <Section title="Memória de cálculo por questão">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="py-1.5 pr-2 font-medium">#</th>
                          <th className="py-1.5 pr-2 font-medium">Tipo</th>
                          <th className="py-1.5 pr-2 font-medium">Competência</th>
                          <th className="py-1.5 pr-2 font-medium">Resposta escolhida</th>
                          <th className="py-1.5 pr-2 font-medium">Pontos (obtidos / possíveis)</th>
                          <th className="py-1.5 font-medium">Critério / situação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(quizView?.details || []).map((d: any, i: number) => (
                          <tr key={d.id ?? i} className="border-b border-border/50 align-top last:border-0">
                            <td className="py-1.5 pr-2 text-muted-foreground">{i + 1}</td>
                            <td className="py-1.5 pr-2 text-muted-foreground">{d.type === "practical" ? "Técnica (gabarito)" : "Situacional (pesos)"}</td>
                            <td className="py-1.5 pr-2 text-foreground">{d.competency || "N/I"}</td>
                            <td className="py-1.5 pr-2 text-muted-foreground">{d.answered ? `${String(d.user_answer).toUpperCase()}${d.chosen_label ? ` — ${d.chosen_label}` : ""}` : "Sem resposta"}</td>
                            <td className="py-1.5 pr-2 text-foreground">{d.status === "scored" ? `${d.points} / ${d.possible}` : `— / ${d.possible}`}</td>
                            <td className="py-1.5 text-muted-foreground">
                              {d.status === "scored"
                                ? (d.type === "practical" ? `Gabarito ${String(d.correct_answer).toUpperCase()}: ${d.is_correct ? "correta" : "incorreta"}` : `Peso da alternativa escolhida${d.criterion ? ` · ${d.criterion}` : ""}`)
                                : <span className="text-amber-700">{d.reason}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-2 text-[10px] italic text-muted-foreground">Pontuação indisponível ou questão sem resposta é um problema de dado/processamento, nunca falta de capacidade da pessoa — e nunca vira nota zero ou máxima por padrão.</p>
                  </div>
                </Section>
              </>
            )}
          </TabsContent>

          <TabsContent value="questionarios">
            <Section title="Questionários e respostas">
              <QuestionnaireViewer
                technicalQuiz={evaluation.technical_quiz}
                selfAssessment={evaluation.self_assessment}
                behavioralItems={behavioralDetail?.items || null}
                behavioralResponses={behavioralDetail?.responses || null}
                behavioralVersionNumber={behavioralDetail?.versionNumber || null}
                calculationRule={behavioralDetail?.calculationRule || null}
                behavioralStatus={evaluation.behavioral_status}
                quizByCompetency={quizView?.by_competency || null}
                quizCompetencyAnalysis={report.quiz_competency_analysis || null}
                quizPatterns={report.quiz_patterns || null}
              />
            </Section>
          </TabsContent>

          <TabsContent value="interesses">
            <Section title="Interesses profissionais">
              <div className="space-y-4">
                {(evaluation.interests?.responses || []).length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-foreground">Respostas originais do colaborador</p>
                    {evaluation.interests.responses.map((r: any, i: number) => (
                      <div key={i} className="rounded-lg border border-border p-2.5 text-sm">
                        <p className="text-xs text-muted-foreground">{r.question}</p>
                        <p className="text-foreground">
                          {r.unsure
                            ? <span className="italic text-muted-foreground">Ainda não sei</span>
                            : r.answer
                            ? r.answer
                            : <span className="italic text-muted-foreground">Não informado</span>}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-muted-foreground">Nenhuma resposta de interesses registrada nesta avaliação.</p>}

                {(evaluation.interests?.work_style_preference || evaluation.interests?.open_to_training) && (
                  <div className="rounded-lg border border-border p-2.5 text-sm">
                    {evaluation.interests.work_style_preference && <p><strong className="text-foreground">Preferência técnica ou liderança:</strong> {evaluation.interests.work_style_preference.replace(/_/g, " ")}</p>}
                    {evaluation.interests.open_to_training && <p><strong className="text-foreground">Disposição para capacitação/transição:</strong> {evaluation.interests.open_to_training.replace(/_/g, " ")}</p>}
                  </div>
                )}

                {report.interests_analysis ? (
                  <div className="space-y-2 rounded-lg bg-secondary/30 p-3 text-sm text-muted-foreground">
                    <p><strong className="text-foreground">Interpretação contextualizada:</strong> {report.interests_analysis.summary}</p>
                    <p><strong className="text-foreground">Relação com o cargo atual:</strong> {report.interests_analysis.relation_to_current_role}</p>
                    <p><strong className="text-foreground">Oportunidades de desenvolvimento:</strong> {report.interests_analysis.development_opportunities}</p>
                    <p className="flex items-start gap-1.5 text-xs italic"><Info className="mt-0.5 h-3 w-3 shrink-0" />{report.interests_analysis.caution_note}</p>
                  </div>
                ) : report.interests_notes ? (
                  <p className="text-sm text-muted-foreground">{report.interests_notes}</p>
                ) : null}
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="gestor">
            <Section title="Avaliação estruturada do gestor">
              {evaluation.manager_assessment?.recorded_at && (
                <p className="mb-3 text-xs text-muted-foreground">
                  Registrado por {evaluation.manager_assessment.recorded_by_name || "N/I"} em {new Date(evaluation.manager_assessment.recorded_at).toLocaleDateString("pt-BR")}
                </p>
              )}
              <ManagerAssessmentForm
                participationId={participationId!}
                initialData={evaluation.manager_assessment}
                onSaved={handleManagerSaved}
              />
            </Section>
          </TabsContent>

          <TabsContent value="comparacao">
            <Section title="Comparação de cargos">
              <RoleComparisonTab participationId={participationId!} />
            </Section>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="mb-5 rounded-xl border border-border bg-card p-5">
    <h2 className="mb-3 font-heading text-sm font-bold uppercase tracking-wide text-muted-foreground">{title}</h2>
    {children}
  </div>
);

const AccordionSection = ({
  value, icon: Icon, title, status, children, scrollTargets,
}: {
  value: string; icon: any; title: string; status?: string; children: React.ReactNode;
  scrollTargets: React.MutableRefObject<Record<string, HTMLElement | null>>;
}) => (
  <AccordionItem value={value} className="rounded-xl border border-border bg-card px-4">
    <AccordionTrigger
      className="py-3 text-sm hover:no-underline"
      ref={(el) => { scrollTargets.current[value] = el; }}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Icon className="h-4 w-4 shrink-0 text-primary" />
        <span className="truncate font-semibold text-foreground">{title}</span>
      </span>
      {status && <span className="ml-auto mr-2 shrink-0 text-xs text-muted-foreground">{status}</span>}
    </AccordionTrigger>
    <AccordionContent>{children}</AccordionContent>
  </AccordionItem>
);

const ListBlock = ({ title, items, empty }: { title?: string; items?: string[]; empty: string }) => (
  <div>
    {title && <p className="mb-1 text-xs font-semibold text-foreground">{title}</p>}
    {items?.length ? (
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{items.map((s, i) => <li key={i}>{s}</li>)}</ul>
    ) : <p className="text-sm text-muted-foreground">{empty}</p>}
  </div>
);

const SkillTable = ({ items }: { items: any[] }) => (
  <div className="space-y-2">
    {(items || []).map((s, i) => (
      <div key={i} className="grid grid-cols-1 gap-1 rounded-lg border border-border p-2.5 text-sm sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{s.name}</p>
          <p className="text-xs text-muted-foreground">{s.note}</p>
          <p className="mt-1 text-[11px] text-muted-foreground"><strong className="text-foreground">Fonte:</strong> {s.basis}</p>
        </div>
        <Badge variant="outline" className="h-fit shrink-0 text-[10px]">{EVIDENCE_LABEL[s.evidence_level] || s.evidence_level}</Badge>
      </div>
    ))}
    {!items?.length && <p className="text-sm text-muted-foreground">Nenhuma competência avaliada.</p>}
  </div>
);

const CompetencyTable = ({ rows }: { rows: any[] }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[520px] text-left text-xs">
      <thead>
        <tr className="border-b border-border text-muted-foreground">
          <th className="py-1.5 pr-2 font-medium">Competência</th>
          <th className="py-1.5 pr-2 font-medium">Questões</th>
          <th className="py-1.5 pr-2 font-medium">Técnica (gabarito)</th>
          <th className="py-1.5 pr-2 font-medium">Situacional</th>
          <th className="py-1.5 font-medium">Amostra</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.competency} className="border-b border-border/50 last:border-0">
            <td className="py-1.5 pr-2 text-foreground">{c.competency}</td>
            <td className="py-1.5 pr-2 text-muted-foreground">{c.question_count}</td>
            <td className="py-1.5 pr-2 text-muted-foreground">{c.practical_total > 0 ? `${c.practical_correct}/${c.practical_total} (${c.practical_percent}%)` : "—"}</td>
            <td className="py-1.5 pr-2 text-muted-foreground">{c.situational_total > 0 ? (c.situational_percent !== null && c.situational_percent !== undefined ? `${c.situational_percent}% (${c.situational_scorable ?? c.situational_total} questão(ões))` : "Não pontuável") : "—"}</td>
            <td className="py-1.5">{c.low_sample && <Badge variant="outline" className="bg-amber-400/10 text-[10px] text-amber-700">Pequena</Badge>}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <p className="mt-1 text-[10px] italic text-muted-foreground">Técnica e situacional nunca são somadas em uma nota única por competência — são evidências de naturezas diferentes.</p>
  </div>
);

const ScoreRow = ({ value, basis }: { value: number | null; basis: string }) => (
  <div>
    <div className="mb-1 flex items-center gap-2">
      <span className="text-2xl font-bold text-foreground">{value !== null ? Math.round(value) : "Não avaliado"}</span>
      {value !== null && <span className="text-sm text-muted-foreground">/ 100</span>}
    </div>
    {value !== null && <Progress value={value} className="mb-2" />}
    <p className="text-xs text-muted-foreground">{basis}</p>
  </div>
);

const MetricCard = ({ icon: Icon, label, value, valueLabel, sub, suffix, action }: { icon: any; label: string; value?: number | null; valueLabel?: string; sub?: string; suffix?: string; action?: { label: string; onClick: () => void } }) => (
  <div className="rounded-xl border border-border bg-card p-3">
    <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5 text-primary" />{label}</div>
    {valueLabel ? (
      <p className="mt-1 text-sm font-bold leading-tight text-foreground">{valueLabel}</p>
    ) : (
      <p className="mt-1 text-xl font-bold text-foreground">
        {value === undefined ? "—" : value === null ? "Não avaliado" : <>{Math.round(value)}{suffix || <span className="text-xs font-normal text-muted-foreground">/100</span>}</>}
      </p>
    )}
    {sub && <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{sub}</p>}
    {action && <Button size="sm" variant="outline" className="mt-2 h-7 px-2 text-[11px]" onClick={action.onClick}>{action.label}</Button>}
  </div>
);

export default RelatorioEquipe;
