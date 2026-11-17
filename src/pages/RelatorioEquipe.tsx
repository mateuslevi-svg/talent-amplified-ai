import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Loader2, ArrowLeft, AlertTriangle, RefreshCw, History, Info } from "lucide-react";
import ManagerAssessmentForm from "@/components/team/ManagerAssessmentForm";
import QuestionnaireViewer from "@/components/team/QuestionnaireViewer";
import RoleComparisonTab from "@/components/team/RoleComparisonTab";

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

const SCORE_COMPONENT_LABEL: Record<string, string> = {
  technical_knowledge: "A · Conhecimento técnico",
  practical_application: "B · Aplicação prática/situacional",
  role_performance: "C · Desempenho no cargo",
};

const RelatorioEquipe = () => {
  const { participationId } = useParams();
  const queryClient = useQueryClient();
  const [reanalyzing, setReanalyzing] = useState(false);
  const [calculatingScores, setCalculatingScores] = useState(false);
  const [activeTab, setActiveTab] = useState("resumo");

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

  const handleReanalyze = async () => {
    if (!participationId) return;
    setReanalyzing(true);
    try {
      const { error } = await supabase.functions.invoke("analyze-team-evaluation", { body: { participation_id: participationId, force: true } });
      if (error) throw error;
      toast.success("Reanálise concluída. A versão anterior foi preservada no histórico.");
      queryClient.invalidateQueries({ queryKey: ["team-participation-report", participationId] });
    } catch (err) {
      console.error("reanalyze failed:", err);
      toast.error("Não foi possível reanalisar agora.");
    } finally {
      setReanalyzing(false);
    }
  };

  const handleCalculateScores = async () => {
    if (!participationId) return;
    setCalculatingScores(true);
    try {
      const { error } = await supabase.functions.invoke("backfill-team-scores", { body: { participation_id: participationId } });
      if (error) throw error;
      toast.success("Scores calculados a partir das respostas já salvas.");
      queryClient.invalidateQueries({ queryKey: ["team-participation-report", participationId] });
    } catch (err) {
      console.error("calculate scores failed:", err);
      toast.error("Não foi possível calcular os scores agora.");
    } finally {
      setCalculatingScores(false);
    }
  };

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
  const quiz = report.quiz_scores;
  const behavioral = report.behavioral_indices;
  const scoring = report.scoring;
  const history = Array.isArray(evaluation.report_history) ? evaluation.report_history : [];

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container max-w-3xl py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link to="/equipe" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />Voltar
          </Link>
          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><History className="h-3.5 w-3.5" />v{report.report_version || 1} · {history.length} versão(ões) anterior(es)</span>
            )}
            <Button size="sm" variant="outline" onClick={handleReanalyze} disabled={reanalyzing}>
              {reanalyzing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
              Reanalisar com os dados atuais
            </Button>
          </div>
        </div>

        {evaluation.status !== "report_ready" && report && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-800">
            <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /> Novos dados disponíveis — reanálise necessária. O relatório abaixo é o <strong>anterior</strong> à complementação mais recente.</span>
            <Button size="sm" variant="outline" onClick={handleReanalyze} disabled={reanalyzing}>
              {reanalyzing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
              Reanalisar agora
            </Button>
          </div>
        )}

        <div className="mb-6 rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-heading text-xl font-bold text-foreground">{member?.full_name}</h1>
              <p className="text-sm text-muted-foreground">{version?.role_title_input}{member?.sector ? ` · ${member.sector}` : ""}</p>
            </div>
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700">{RECOMMENDATION_LABEL[report.recommendation] || report.recommendation}</Badge>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Gerado em {new Date(report.generated_at || evaluation.report_generated_at).toLocaleDateString("pt-BR")} · versão do perfil criada em {version?.created_at ? new Date(version.created_at).toLocaleDateString("pt-BR") : "N/D"}
          </p>
          {report.alternative_roles?.[0] && (
            <p className="mt-2 text-sm text-foreground">Cargo sugerido pela IA: <strong>{report.alternative_roles[0].name}</strong></p>
          )}
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-4">
            <TabsTrigger value="resumo">Resumo</TabsTrigger>
            <TabsTrigger value="scores">Scores</TabsTrigger>
            <TabsTrigger value="questionarios">Questionários e respostas</TabsTrigger>
            <TabsTrigger value="gestor">Avaliação do gestor</TabsTrigger>
            <TabsTrigger value="comparacao">Comparação de cargos</TabsTrigger>
          </TabsList>

          <TabsContent value="resumo">
            <Section title="Resumo executivo"><p className="text-sm text-muted-foreground">{report.summary_exec}</p></Section>

            {report.integrated_analysis && (
              <Section title="Análise integrada">
                <div className="space-y-3">
                  <div>
                    <p className="mb-1 text-xs font-semibold text-foreground">Convergências entre fontes</p>
                    {report.integrated_analysis.convergences?.length ? (
                      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{report.integrated_analysis.convergences.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
                    ) : <p className="text-sm text-muted-foreground">Nenhuma destacada.</p>}
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-semibold text-foreground">Divergências entre fontes</p>
                    {report.integrated_analysis.divergences?.length ? (
                      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{report.integrated_analysis.divergences.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
                    ) : <p className="text-sm text-muted-foreground">Nenhuma identificada.</p>}
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-semibold text-foreground">Hipóteses a verificar</p>
                    {report.integrated_analysis.hypotheses_to_verify?.length ? (
                      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{report.integrated_analysis.hypotheses_to_verify.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
                    ) : <p className="text-sm text-muted-foreground">Nenhuma.</p>}
                  </div>
                </div>
              </Section>
            )}

            <Section title="Cargo e experiência">
              <div className="space-y-2 text-sm text-muted-foreground">
                <p><strong className="text-foreground">Cargo informado:</strong> {evaluation.role_title_input || "N/I"}{evaluation.time_in_role ? ` · ${evaluation.time_in_role}` : ""}</p>
                {evaluation.activities_description && (
                  <p><strong className="text-foreground">Atividades descritas pelo colaborador:</strong> {evaluation.activities_description}</p>
                )}
                {evaluation.experience_confirmation?.notes && (
                  <p><strong className="text-foreground">Observações sobre experiência:</strong> {evaluation.experience_confirmation.notes}</p>
                )}
                {(evaluation.report_input_snapshot?.candidate_experience_snapshot?.length || evaluation.report_input_snapshot?.candidate_education_snapshot?.length) ? (
                  <ul className="list-disc space-y-0.5 pl-5">
                    {(evaluation.report_input_snapshot?.candidate_experience_snapshot || []).map((e: any, i: number) => (
                      <li key={`e${i}`}>{e.title} @ {e.company_name}{e.is_current ? " (atual)" : ""}</li>
                    ))}
                    {(evaluation.report_input_snapshot?.candidate_education_snapshot || []).map((e: any, i: number) => (
                      <li key={`ed${i}`}>{e.degree} — {e.institution}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs italic">Nenhuma experiência ou formação cadastrada no perfil no momento da análise.</p>
                )}
              </div>
            </Section>

            <Section title="Aderência ao cargo atual"><p className="text-sm text-muted-foreground">{report.adherence_current_role}</p></Section>
            <div className="mb-2 flex justify-end">
              <Button size="sm" variant="ghost" className="text-xs" onClick={() => setActiveTab("questionarios")}>Ver evidências »</Button>
            </div>
            <Section title="Hard skills"><SkillList items={report.hard_skills_assessment} /></Section>
            <Section title="Soft skills"><SkillList items={report.soft_skills_assessment} /></Section>

            <Section title="Perfil comportamental">
              {behavioral ? (
                <div className="space-y-2">
                  {(["index_d", "index_i", "index_s", "index_c"] as const).map((k, i) => (
                    <div key={k}>
                      <div className="mb-1 flex justify-between text-xs"><span className="font-medium text-foreground">{["Dominância (D)", "Influência (I)", "Estabilidade (S)", "Conformidade (C)"][i]}</span><span>{behavioral[k]}/100</span></div>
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
            </Section>

            {quiz && (
              <Section title="Questionário técnico e situacional (resumo)">
                <p className="text-sm text-muted-foreground">Percentual técnico: {quiz.practical_percent ?? "N/D"}% · Percentual situacional: {quiz.situational_percent ?? "N/D"}%</p>
                <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground"><Info className="mt-0.5 h-3 w-3 shrink-0" />Mede conhecimento teórico sobre a resposta esperada, não execução real — ver aba "Scores" para a distinção entre A, B e C.</p>
              </Section>
            )}

            <Section title="Interesses profissionais">
              <div className="space-y-3">
                {(evaluation.interests?.responses || []).length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-foreground">Respostas originais do colaborador</p>
                    {evaluation.interests.responses.map((r: any, i: number) => (
                      <div key={i} className="rounded-lg border border-border p-2.5 text-sm">
                        <p className="text-xs text-muted-foreground">{r.question}</p>
                        <p className="text-foreground">{r.unsure ? <span className="italic text-muted-foreground">Ainda não sei</span> : (r.answer || <span className="italic text-muted-foreground">Sem resposta</span>)}</p>
                      </div>
                    ))}
                    {(evaluation.interests.work_style_preference || evaluation.interests.open_to_training) && (
                      <div className="rounded-lg border border-border p-2.5 text-sm">
                        {evaluation.interests.work_style_preference && <p><strong className="text-foreground">Preferência de atuação:</strong> {evaluation.interests.work_style_preference.replace(/_/g, " ")}</p>}
                        {evaluation.interests.open_to_training && <p><strong className="text-foreground">Disposição para capacitação/transição:</strong> {evaluation.interests.open_to_training.replace(/_/g, " ")}</p>}
                      </div>
                    )}
                  </div>
                )}
                {report.interests_analysis ? (
                  <div className="space-y-2 rounded-lg bg-secondary/30 p-3 text-sm text-muted-foreground">
                    <p><strong className="text-foreground">Interpretação contextualizada:</strong> {report.interests_analysis.summary}</p>
                    <p><strong className="text-foreground">Relação com o cargo atual:</strong> {report.interests_analysis.relation_to_current_role}</p>
                    <p><strong className="text-foreground">Oportunidades de desenvolvimento:</strong> {report.interests_analysis.development_opportunities}</p>
                    <p className="flex items-start gap-1.5 text-xs italic"><Info className="mt-0.5 h-3 w-3 shrink-0" />{report.interests_analysis.caution_note}</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{report.interests_notes}</p>
                )}
              </div>
            </Section>

            <Section title="Comparação com cargos sugeridos">
              {(report.alternative_roles || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum cargo alternativo sugerido com fundamento suficiente.</p>
              ) : (
                <div className="space-y-3">
                  {report.alternative_roles.map((r: any, i: number) => (
                    <div key={i} className="rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-foreground">{r.name}</p>
                        <Badge variant="outline" className="text-[10px]">Sugestão da IA</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{r.reasons}</p>
                      <p className="mt-2 text-xs"><strong className="text-foreground">Competências exigidas:</strong> {(r.required_competencies || []).join(", ") || "—"}</p>
                      <p className="mt-1 text-xs"><strong className="text-foreground">Evidências favoráveis:</strong> {(r.evidence || []).join("; ") || "—"}</p>
                      <p className="mt-1 text-xs"><strong className="text-foreground">Competências transferíveis:</strong> {(r.transferable_skills || []).join(", ") || "—"}</p>
                      <p className="mt-1 text-xs"><strong className="text-foreground">Lacunas:</strong> {(r.gaps || []).join(", ") || "—"}</p>
                      <p className="mt-1 text-xs"><strong className="text-foreground">Próximos passos:</strong> {(r.next_steps || []).join("; ") || "—"}</p>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Justificativas e evidências">
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {(report.strengths || []).map((s: string, i: number) => <li key={`s${i}`}>{s}</li>)}
              </ul>
            </Section>

            <Section title="Contradições entre fontes">
              {(report.contradictions || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma contradição identificada entre as fontes disponíveis.</p>
              ) : (
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {report.contradictions.map((s: string, i: number) => <li key={i}>{s}</li>)}
                </ul>
              )}
            </Section>

            <Section title="Plano de desenvolvimento">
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
            </Section>

            <Section title="Limitações da evidência disponível">
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {(report.evidence_limitations || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
              </ul>
            </Section>

            <Section title="O que ainda precisa ser verificado">
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {(report.pending_verification || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
              </ul>
            </Section>

            <Section title="Roteiro de conversa com o gestor">
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {(report.validation_questions || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
              </ul>
            </Section>
          </TabsContent>

          <TabsContent value="scores">
            <p className="mb-4 flex items-start gap-1.5 rounded-lg bg-secondary/30 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Como cada etapa alimenta os scores: o questionário técnico (gabarito objetivo) vira o score A; as questões situacionais do mesmo questionário viram o score B; a avaliação estruturada do gestor vira o score C. Experiência, autoavaliação, comportamental e interesses <strong>não</strong> entram em nenhum score — servem só para a análise qualitativa (abas Resumo e Questionários), para não contar a mesma evidência duas vezes.
            </p>
            {!scoring ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-center">
                <p className="mb-3 text-sm text-muted-foreground">Esta avaliação foi concluída antes do modelo de scores auditáveis. O cálculo é determinístico e usa só as respostas já salvas — não depende de gerar o texto do relatório de novo. Ele não gera as seções narrativas novas (análise por competência, análise integrada, interpretação de interesses); para isso, use "Reanalisar com os dados atuais" acima.</p>
                <Button size="sm" onClick={handleCalculateScores} disabled={calculatingScores}>
                  {calculatingScores ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Calcular scores
                </Button>
              </div>
            ) : (
              <>
                <Section title="D · Score consolidado de aderência">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-3xl font-bold text-foreground">{scoring.consolidated.score !== null ? Math.round(scoring.consolidated.score) : "—"}</span>
                    <span className="text-sm text-muted-foreground">/ 100</span>
                    {scoring.consolidated.preliminary && <Badge variant="outline" className="bg-amber-400/10 text-amber-700">Preliminar</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{scoring.consolidated.note}</p>
                  <p className="mt-2 text-xs text-muted-foreground">Cobertura: {Math.round(scoring.consolidated.coverage * 100)}% dos componentes disponíveis.</p>
                  {scoring.consolidated.components_used?.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {scoring.consolidated.components_used.map((c: any) => (
                        <p key={c.key} className="text-xs text-muted-foreground">{SCORE_COMPONENT_LABEL[c.key]}: {Math.round(c.value)}/100 · peso usado {Math.round(c.weight * 100)}%</p>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-[10px] italic text-muted-foreground">Pesos propostos (v{scoring.weights.version}): A {Math.round(scoring.weights.technical_knowledge * 100)}% · B {Math.round(scoring.weights.practical_application * 100)}% · C {Math.round(scoring.weights.role_performance * 100)}%. {scoring.weights.note} Este é um índice interno do produto, não uma medida validada externamente.</p>
                </Section>

                <Section title="A · Conhecimento técnico">
                  <ScoreRow value={scoring.technical_knowledge.score} basis={scoring.technical_knowledge.basis} />
                </Section>
                <Section title="B · Aplicação prática e situacional">
                  <ScoreRow value={scoring.practical_application.score} basis={scoring.practical_application.basis} />
                </Section>
                <Section title="C · Desempenho no cargo">
                  <ScoreRow value={scoring.role_performance.score} basis={scoring.role_performance.basis} />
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
                quizByCompetency={quiz?.by_competency || null}
                quizCompetencyAnalysis={report.quiz_competency_analysis || null}
                quizPatterns={report.quiz_patterns || null}
              />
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
                onSaved={() => queryClient.invalidateQueries({ queryKey: ["team-participation-report", participationId] })}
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

const SkillList = ({ items }: { items: any[] }) => (
  <div className="space-y-2">
    {(items || []).map((s, i) => (
      <div key={i} className="flex items-start justify-between gap-3 rounded-lg border border-border p-2.5 text-sm">
        <div>
          <p className="font-medium text-foreground">{s.name}</p>
          <p className="text-xs text-muted-foreground">{s.note} <span className="italic">(base: {s.basis})</span></p>
        </div>
        <Badge variant="outline" className="shrink-0 text-[10px]">{EVIDENCE_LABEL[s.evidence_level] || s.evidence_level}</Badge>
      </div>
    ))}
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

export default RelatorioEquipe;
