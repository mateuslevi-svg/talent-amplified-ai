import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Loader2, ArrowLeft, AlertTriangle } from "lucide-react";

const RECOMMENDATION_LABEL: Record<string, string> = {
  permanencia: "Permanência no cargo atual",
  permanencia_com_plano: "Permanência com plano de desenvolvimento",
  explorar_outra_funcao: "Explorar outra função",
  evidencia_insuficiente: "Evidência insuficiente para recomendar",
};

const EVIDENCE_LABEL: Record<string, string> = {
  demonstrado: "Demonstrado",
  parcial: "Parcial",
  nao_avaliado: "Não avaliado",
};

const RelatorioEquipe = () => {
  const { participationId } = useParams();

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

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container max-w-3xl py-8">
        <Link to="/equipe" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />Voltar
        </Link>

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

        <Section title="Resumo executivo"><p className="text-sm text-muted-foreground">{report.summary_exec}</p></Section>

        <Section title="Aderência ao cargo atual"><p className="text-sm text-muted-foreground">{report.adherence_current_role}</p></Section>

        <Section title="Hard skills">
          <SkillList items={report.hard_skills_assessment} />
        </Section>

        <Section title="Soft skills">
          <SkillList items={report.soft_skills_assessment} />
        </Section>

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
            <p className="text-sm text-muted-foreground">Não avaliado.</p>
          )}
          <p className="mt-3 text-sm text-muted-foreground">{report.behavioral_notes}</p>
        </Section>

        {quiz && (
          <Section title="Questionário técnico e situacional">
            <p className="text-sm text-muted-foreground">Percentual técnico: {quiz.practical_percent ?? "N/D"}% · Percentual situacional: {quiz.situational_percent ?? "N/D"}%</p>
          </Section>
        )}

        <Section title="Interesses profissionais"><p className="text-sm text-muted-foreground">{report.interests_notes}</p></Section>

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
                  <p className="mt-2 text-xs"><strong className="text-foreground">Competências transferíveis:</strong> {(r.transferable_skills || []).join(", ") || "—"}</p>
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

        <Section title="Plano de desenvolvimento">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {(report.development_needs || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
          </ul>
        </Section>

        <Section title="Limitações da evidência disponível">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {(report.evidence_limitations || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
          </ul>
        </Section>

        <Section title="Roteiro de conversa com o gestor">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {(report.validation_questions || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
          </ul>
        </Section>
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

export default RelatorioEquipe;
