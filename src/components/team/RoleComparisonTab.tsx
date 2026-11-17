import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyId } from "@/hooks/useCompanyId";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Plus, Sparkles, ArrowLeft, RefreshCw, Copy, History, AlertTriangle } from "lucide-react";

interface RoleComparisonTabProps {
  participationId: string;
}

type Phase = "list" | "form" | "generating" | "review" | "saving" | "comparing" | "result";

const MATCH_LABEL: Record<string, { label: string; className: string }> = {
  evidenciada: { label: "Evidenciada", className: "bg-emerald-500/15 text-emerald-700" },
  parcial: { label: "Parcialmente evidenciada", className: "bg-primary/15 text-primary" },
  autodeclarada: { label: "Autodeclarada", className: "bg-amber-400/15 text-amber-700" },
  lacuna: { label: "Lacuna demonstrada", className: "bg-destructive/15 text-destructive" },
  nao_avaliado: { label: "Não avaliado", className: "bg-muted text-muted-foreground" },
};

const RoleComparisonTab = ({ participationId }: RoleComparisonTabProps) => {
  const { user } = useAuth();
  const { data: companyId } = useCompanyId();
  const queryClient = useQueryClient();

  const [phase, setPhase] = useState<Phase>("list");
  const [roleTitle, setRoleTitle] = useState("");
  const [segment, setSegment] = useState("");
  const [seniority, setSeniority] = useState("");
  const [contextNotes, setContextNotes] = useState("");
  const [profile, setProfile] = useState<any>(null);
  const [activeComparisonId, setActiveComparisonId] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<any>(null);
  const [generatingSupplement, setGeneratingSupplement] = useState(false);
  const [supplementLink, setSupplementLink] = useState<string | null>(null);

  const { data: comparisons, refetch } = useQuery({
    queryKey: ["team-role-comparisons", participationId],
    queryFn: async () => {
      const { data, error } = await (supabase.from("team_role_comparisons" as any) as any)
        .select("*")
        .eq("participation_id", participationId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const resetForm = () => {
    setRoleTitle(""); setSegment(""); setSeniority(""); setContextNotes("");
    setProfile(null); setActiveComparisonId(null); setActiveResult(null); setSupplementLink(null);
  };

  const handleGenerateProfile = async () => {
    if (!roleTitle.trim()) {
      toast.error("Informe o cargo desejado.");
      return;
    }
    setPhase("generating");
    try {
      const { data, error } = await supabase.functions.invoke("generate-team-job-profile", {
        body: { role_title: roleTitle, sector: segment, time_in_role: seniority, activities_description: contextNotes },
      });
      if (error) throw error;
      setProfile(data.profile);
      setPhase("review");
      if (data.profile.fallback) toast.warning("IA indisponível — revise manualmente os campos abaixo.");
    } catch (err) {
      console.error("generate profile for comparison failed:", err);
      toast.error("Não foi possível gerar o perfil agora.");
      setPhase("form");
    }
  };

  const handleApproveAndCompare = async () => {
    if (!profile || !user || !companyId) {
      toast.error("Nenhuma empresa resolvida — não é possível salvar.");
      return;
    }
    setPhase("saving");
    try {
      const { data: version, error: versionError } = await supabase
        .from("team_job_profile_versions" as any)
        .insert({
          company_id: companyId,
          role_title_input: roleTitle.trim(),
          sector: segment.trim() || null,
          time_in_role: seniority.trim() || null,
          activities_description: contextNotes.trim() || null,
          generated_by: "comparacao",
          ai_profile: profile,
          reviewed_profile: profile,
          assumptions: profile.assumptions || [],
          status: "approved",
          created_by: user.id,
          approved_at: new Date().toISOString(),
          approved_by: user.id,
        })
        .select()
        .single() as any;
      if (versionError) throw versionError;

      const { data: comparison, error: compError } = await supabase
        .from("team_role_comparisons" as any)
        .insert({
          participation_id: participationId,
          compared_role_title: roleTitle.trim(),
          segment: segment.trim() || null,
          seniority: seniority.trim() || null,
          context_notes: contextNotes.trim() || null,
          job_profile_version_id: version.id,
          status: "profile_ready",
          created_by: user.id,
        })
        .select()
        .single() as any;
      if (compError) throw compError;

      setActiveComparisonId(comparison.id);
      setPhase("comparing");
      const { data: cmpData, error: cmpError } = await supabase.functions.invoke("compare-team-role", { body: { comparison_id: comparison.id } });
      if (cmpError) throw cmpError;
      setActiveResult(cmpData.result);
      setPhase("result");
      refetch();
    } catch (err) {
      console.error("approve/compare failed:", err);
      toast.error("Não foi possível calcular a comparação agora.");
      setPhase("review");
    }
  };

  const handleRecalculate = async (comparisonId: string) => {
    setActiveComparisonId(comparisonId);
    setPhase("comparing");
    try {
      const { data, error } = await supabase.functions.invoke("compare-team-role", { body: { comparison_id: comparisonId } });
      if (error) throw error;
      setActiveResult(data.result);
      setPhase("result");
      refetch();
      toast.success("Comparação recalculada. A versão anterior foi preservada.");
    } catch (err) {
      console.error("recalculate failed:", err);
      toast.error("Não foi possível recalcular agora.");
      setPhase("list");
    }
  };

  const openExisting = (c: any) => {
    setActiveComparisonId(c.id);
    setActiveResult(c.comparison_result);
    setRoleTitle(c.compared_role_title);
    setPhase(c.comparison_result ? "result" : "list");
  };

  const handleGenerateSupplement = async () => {
    if (!activeComparisonId || !activeResult || !companyId || !user) return;
    setGeneratingSupplement(true);
    try {
      const comparison = comparisons?.find((c) => c.id === activeComparisonId);
      const { data: targetVersion } = await (supabase.from("team_job_profile_versions" as any) as any)
        .select("reviewed_profile").eq("id", comparison.job_profile_version_id).single();
      const fullProfile = targetVersion?.reviewed_profile || {};
      const gapNames = new Set(
        activeResult.crosswalk.filter((c: any) => c.match_level === "lacuna" || c.match_level === "nao_avaliado").map((c: any) => c.requirement)
      );
      const gapProfile = {
        ...fullProfile,
        hard_skills: (fullProfile.hard_skills || []).filter((s: any) => gapNames.has(s.name)),
        soft_skills: (fullProfile.soft_skills || []).filter((s: any) => gapNames.has(s.name)),
      };

      const { data: version, error: versionError } = await supabase
        .from("team_job_profile_versions" as any)
        .insert({
          company_id: companyId,
          role_title_input: `${activeResult.compared_role_title} (avaliação complementar)`,
          generated_by: "comparacao",
          ai_profile: gapProfile,
          reviewed_profile: gapProfile,
          assumptions: [],
          status: "approved",
          created_by: user.id,
          approved_at: new Date().toISOString(),
          approved_by: user.id,
        })
        .select()
        .single() as any;
      if (versionError) throw versionError;

      const { data: test, error: testError } = await supabase
        .from("team_tests" as any)
        .insert({
          title: `Avaliação complementar — ${activeResult.compared_role_title}`,
          description: `Avaliação direcionada às competências ainda não avaliadas para o cargo de ${activeResult.compared_role_title}.`,
          role_mode: "fixed",
          fixed_role_title: `${activeResult.compared_role_title} (complementar)`,
          job_profile_version_id: version.id,
          created_by: user.id,
        })
        .select()
        .single() as any;
      if (testError) throw testError;

      await (supabase.from("team_role_comparisons" as any) as any).update({ supplement_test_id: test.id }).eq("id", activeComparisonId);

      const link = `${window.location.origin}/teste-equipe?token=${test.share_token}`;
      setSupplementLink(link);
      navigator.clipboard.writeText(link);
      toast.success("Avaliação complementar criada e link copiado.");
      refetch();
    } catch (err) {
      console.error("generate supplement failed:", err);
      toast.error("Não foi possível gerar a avaliação complementar.");
    } finally {
      setGeneratingSupplement(false);
    }
  };

  // ───────────────────────────── List ─────────────────────────────
  if (phase === "list") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-sm font-bold text-foreground">Comparações de cargo</h3>
          <Button size="sm" onClick={() => { resetForm(); setPhase("form"); }}><Plus className="mr-1.5 h-3.5 w-3.5" />Nova comparação</Button>
        </div>
        {!comparisons?.length ? (
          <p className="text-sm text-muted-foreground">Nenhuma comparação ainda. Use "Nova comparação" para avaliar este colaborador para outro cargo, sem precisar cadastrar uma vaga.</p>
        ) : (
          <div className="space-y-2">
            {comparisons.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">{c.compared_role_title}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.status === "calculated" ? `Aderência: ${c.comparison_result?.scoring?.adherence_score != null ? Math.round(c.comparison_result.scoring.adherence_score) + "/100" : "sem base para calcular"}` : c.status === "analysis_failed" ? "Falha ao calcular" : "Perfil pendente de cálculo"}
                    {" · v"}{c.comparison_version || 1}
                    {c.comparison_history?.length > 0 && <> · <History className="inline h-3 w-3" /> {c.comparison_history.length} anterior(es)</>}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => openExisting(c)}>Abrir</Button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────── Form ─────────────────────────────
  if (phase === "form") {
    return (
      <div className="space-y-4">
        <button onClick={() => setPhase("list")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Voltar</button>
        <div><Label>Cargo desejado *</Label><Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="Ex: Social Media, Comprador, Customer Success..." /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Segmento/tipo de empresa (opcional)</Label><Input value={segment} onChange={(e) => setSegment(e.target.value)} placeholder="Ex: Agência de marketing" /></div>
          <div><Label>Senioridade (opcional)</Label><Input value={seniority} onChange={(e) => setSeniority(e.target.value)} placeholder="Ex: Pleno" /></div>
        </div>
        <div><Label>Principais atividades e contexto (opcional)</Label><Textarea value={contextNotes} onChange={(e) => setContextNotes(e.target.value)} /></div>
        <div className="flex justify-end">
          <Button onClick={handleGenerateProfile}><Sparkles className="mr-2 h-4 w-4" />Gerar perfil com IA</Button>
        </div>
      </div>
    );
  }

  if (phase === "generating" || phase === "saving" || phase === "comparing") {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          {phase === "generating" ? `Gerando perfil de referência para "${roleTitle}"...` : phase === "saving" ? "Salvando perfil aprovado..." : "Calculando comparação de evidências..."}
        </p>
      </div>
    );
  }

  // ───────────────────────────── Review profile ─────────────────────────────
  if (phase === "review" && profile) {
    return (
      <div className="space-y-4">
        <button onClick={() => setPhase("form")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Voltar</button>
        <h3 className="font-heading text-sm font-bold text-foreground">Revise o perfil de referência de "{roleTitle}"</h3>
        <p className="text-sm text-muted-foreground">{profile.objective}</p>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">Responsabilidades</p>
          <ul className="list-disc pl-5 text-sm text-muted-foreground">{(profile.responsibilities || []).map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">Hard skills</p>
          {(profile.hard_skills || []).map((s: any, i: number) => (
            <p key={i} className="text-sm text-muted-foreground">[{s.importance}] {s.name} — {s.observable_criterion}</p>
          ))}
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">Soft skills</p>
          {(profile.soft_skills || []).map((s: any, i: number) => (
            <p key={i} className="text-sm text-muted-foreground">[{s.importance}] {s.name} — {s.observable_criterion}</p>
          ))}
        </div>
        {profile.assumptions?.length > 0 && (
          <div className="rounded-lg bg-amber-400/10 p-3 text-xs text-amber-700">
            <p className="font-semibold">Premissas assumidas pela IA:</p>
            <ul className="mt-1 list-disc pl-4">{profile.assumptions.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul>
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={handleApproveAndCompare}>Aprovar e calcular comparação</Button>
        </div>
      </div>
    );
  }

  // ───────────────────────────── Result ─────────────────────────────
  if (phase === "result" && activeResult) {
    const scoring = activeResult.scoring || {};
    return (
      <div className="space-y-4">
        <button onClick={() => { setPhase("list"); setActiveResult(null); }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Voltar à lista</button>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground">Cargo atual: <strong className="text-foreground">{activeResult.current_role_title}</strong></p>
              <p className="text-sm font-semibold text-foreground">Comparado com: {activeResult.compared_role_title}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => activeComparisonId && handleRecalculate(activeComparisonId)}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Recalcular
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">v{activeResult.comparison_version} · Os critérios deste cargo são diferentes dos usados na avaliação original — os scores não são diretamente equivalentes.</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          {scoring.adherence_score === null ? (
            <div className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle className="h-4 w-4" />Sem base para calcular — nenhuma evidência pertinente encontrada. Gere uma avaliação complementar abaixo.</div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="text-3xl font-bold text-foreground">{Math.round(scoring.adherence_score)}</span>
                <span className="text-sm text-muted-foreground">/ 100 · aderência nos critérios avaliados</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Cobertura ponderada dos requisitos: {Math.round((scoring.coverage || 0) * 100)}% · essenciais avaliados: {scoring.essential_evaluated}/{scoring.essential_total}</p>
              {scoring.coverage < 0.6 && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700"><AlertTriangle className="h-3.5 w-3.5" />Resultado parcial — cobertura baixa dos requisitos do cargo.</p>
              )}
            </>
          )}
          {scoring.essential_gaps?.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">Requisitos essenciais ainda sem evidência: {scoring.essential_gaps.join(", ")}</p>
          )}
          <p className="mt-2 text-[10px] italic text-muted-foreground">Pesos v{scoring.weights?.version}: essencial = peso {scoring.weights?.essencial}, desejável = peso {scoring.weights?.desejavel}. {scoring.weights?.note}</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-2 text-sm font-semibold text-foreground">Resumo</p>
          <p className="text-sm text-muted-foreground">{activeResult.summary}</p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-foreground">Competências do cargo comparado</p>
          {activeResult.crosswalk.map((c: any, i: number) => (
            <div key={i} className="rounded-lg border border-border p-3 text-sm">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">{c.requirement}</span>
                <Badge variant="outline" className="text-[10px]">{c.importance}</Badge>
                <Badge variant="outline" className={`text-[10px] ${MATCH_LABEL[c.match_level]?.className}`}>{MATCH_LABEL[c.match_level]?.label || c.match_level}</Badge>
              </div>
              <p className="text-xs text-muted-foreground"><strong className="text-foreground">Evidência:</strong> {c.evidence_found || "—"} ({c.evidence_origin})</p>
              {c.gap_or_missing && <p className="text-xs text-muted-foreground"><strong className="text-foreground">Falta:</strong> {c.gap_or_missing}</p>}
              <p className="text-xs italic text-muted-foreground">{c.justification}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <ListBox title="Competências transferíveis" items={activeResult.transferable_skills} />
          <ListBox title="Requisitos exclusivos do novo cargo" items={activeResult.unique_requirements} />
          <ListBox title="Atividades com suporte nas evidências" items={activeResult.activities_supported} />
          <ListBox title="Atividades que exigem desenvolvimento" items={activeResult.activities_needing_development} />
          <ListBox title="Atividades que exigem avaliação adicional" items={activeResult.activities_needing_further_assessment} />
          <ListBox title="Próximos passos" items={activeResult.next_steps} />
        </div>

        <div className="rounded-xl border border-dashed border-border p-4 text-center">
          <p className="mb-2 text-sm text-muted-foreground">Faltam evidências para algumas competências? Gere uma avaliação direcionada só para elas.</p>
          {supplementLink ? (
            <div className="flex items-center justify-center gap-2">
              <Input readOnly value={supplementLink} className="max-w-xs text-xs" />
              <Button size="icon" variant="outline" onClick={() => { navigator.clipboard.writeText(supplementLink); toast.success("Link copiado!"); }}><Copy className="h-4 w-4" /></Button>
            </div>
          ) : (
            <Button variant="outline" onClick={handleGenerateSupplement} disabled={generatingSupplement}>
              {generatingSupplement ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Gerar avaliação complementar
            </Button>
          )}
        </div>
      </div>
    );
  }

  return null;
};

const ListBox = ({ title, items }: { title: string; items: string[] }) => (
  <div className="rounded-lg border border-border p-3">
    <p className="mb-1 text-xs font-semibold text-foreground">{title}</p>
    {!items?.length ? (
      <p className="text-xs text-muted-foreground">—</p>
    ) : (
      <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">{items.map((it, i) => <li key={i}>{it}</li>)}</ul>
    )}
  </div>
);

export default RoleComparisonTab;
