import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { MessageSquare, GripVertical, Search, Sparkles, ChevronRight, TrendingUp, AlertTriangle, CheckCircle2, XCircle, Loader2, ClipboardList, Filter, UserCircle, FileText, Download, ExternalLink, Mail, Phone, MapPin, Linkedin, Globe, GraduationCap, Briefcase, Award, Languages, BarChart3, AlertCircle, ArrowRight, Ban, Database, ChevronDown, Settings2, Info, Check, X, Minus } from "lucide-react";
import { getScoreBadge, isAiComprehensive, isEnterpriseV2, getSeniorityLabel, getAnalysisTypeLabel, type AiComprehensiveAnalysis } from "@/lib/skillScore";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PortalHeader from "@/components/portal/PortalHeader";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CustomizePipelineModal, type PipelineStage } from "@/components/dashboard/CustomizePipelineModal";
import { useCompanyId } from "@/hooks/useCompanyId";

type StageId = string;

interface AiAnalysis {
  score: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  recommendation: "fortemente_recomendado" | "recomendado" | "considerar" | "nao_recomendado";
}

interface AssessmentScores {
  score_profissional: number;
  score_habilidades: number;
  score_comportamento: number;
  score_total: number;
  recommendation: string;
  profile_summary: string;
}

interface CandidateProfile {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  bio: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  resume_url: string | null;
  avatar_url: string | null;
  whatsapp: string | null;
  instagram: string | null;
}

interface Education {
  id: string;
  institution: string;
  degree: string;
  field_of_study: string | null;
  start_date: string | null;
  end_date: string | null;
}

interface Experience {
  id: string;
  company_name: string;
  title: string;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean | null;
  description: string | null;
}

interface CandidateSkill {
  id: string;
  skill_name: string;
  proficiency_level: string | null;
}

interface Certification {
  id: string;
  name: string;
  issuing_organization: string | null;
  issue_date: string | null;
}

interface CandidateLanguage {
  id: string;
  language: string;
  proficiency: string | null;
}

interface SkillResponse {
  skill_name: string;
  skill_level: string;
  skill_type?: "technical" | "behavioral";
}

interface AppWithDetails {
  id: string;
  candidate_id: string;
  job_id: string;
  stage: StageId;
  ai_score: number | null;
  ai_analysis: AiAnalysis | null;
  cover_letter: string | null;
  resume_snapshot_url: string | null;
  skill_responses: SkillResponse[];
  created_at: string;
  candidate_name: string;
  candidate_email: string;
  job_title: string;
  skills: string[];
  notes: { id: string; content: string; created_at: string }[];
  assessment: AssessmentScores | null;
  evaluation_data: any;
  requiresBehavioralAssessment: boolean;
  behavioralAttemptId: string | null;
}

interface BehavioralResultDetails {
  status: "in_progress" | "completed";
  version_number: number;
  completed_at: string | null;
  index_d: number;
  index_i: number;
  index_s: number;
  index_c: number;
  calculation_rule: string;
  interpretations: Record<string, { description: string; suggested_questions: string[] }>;
}

const RECOMMENDATION_MAP: Record<string, { label: string; color: string; icon: typeof CheckCircle2 }> = {
  fortemente_recomendado: { label: "Fortemente Recomendado", color: "text-[hsl(142,71%,45%)]", icon: CheckCircle2 },
  recomendado: { label: "Recomendado", color: "text-primary", icon: TrendingUp },
  considerar: { label: "Considerar", color: "text-[hsl(38,92%,50%)]", icon: AlertTriangle },
  nao_recomendado: { label: "Não Recomendado", color: "text-destructive", icon: XCircle },
};

const ATSPipeline = () => {
  const { user, isEmpresa, isAdmin, isSuperAdmin } = useAuth();
  const { data: companyId } = useCompanyId();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedApp, setSelectedApp] = useState<AppWithDetails | null>(null);
  const [noteText, setNoteText] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [scoreFilter, setScoreFilter] = useState<string>("todos");
  const [jobFilter, setJobFilter] = useState<string>("todas");
  const [isCustomizeModalOpen, setIsCustomizeModalOpen] = useState(false);

  const { data: stages = [], isLoading: isLoadingStages } = useQuery({
    queryKey: ["pipeline-stages", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pipeline_stages")
        .select("*")
        .eq("company_id", companyId!)
        .order("order_index", { ascending: true });
      if (error) throw error;
      return data as PipelineStage[];
    },
  });

  const { data: rawApplications = [], isLoading: isLoadingApps } = useQuery({
    queryKey: ["ats-applications", companyId],
    enabled: isEmpresa && !!companyId,
    queryFn: async () => {

      const { data: jobs } = await (supabase.from("jobs") as any)
        .select("id, title, skills, requires_behavioral_assessment")
        .eq("company_id", companyId);

      if (!jobs?.length) return [];

      const jobIds = (jobs as any[]).map((j) => j.id);
      const jobMap = new Map<string, any>((jobs as any[]).map((j) => [j.id, j]));

      const { data: apps, error } = await supabase
        .from("applications")
        .select("*")
        .in("job_id", jobIds)
        .order("created_at", { ascending: false });

      if (error || !apps?.length) return [];

      const candidateIds = [...new Set(apps.map((a) => a.candidate_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", candidateIds);

      const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);

      const appIds = apps.map((a) => a.id);
      const { data: notes } = await supabase
        .from("application_notes")
        .select("*")
        .in("application_id", appIds)
        .order("created_at", { ascending: true });

      const notesByApp = new Map<string, typeof notes>();
      notes?.forEach((n) => {
        const existing = notesByApp.get(n.application_id) || [];
        existing.push(n);
        notesByApp.set(n.application_id, existing);
      });

      const { data: assessments } = await supabase
        .from("candidate_assessments" as any)
        .select("user_id, score_profissional, score_habilidades, score_comportamento, score_total, recommendation, profile_summary")
        .in("user_id", candidateIds);

      const assessmentMap = new Map<string, AssessmentScores>();
      (assessments as any[])?.forEach((a: any) => {
        assessmentMap.set(a.user_id, {
          score_profissional: Number(a.score_profissional) || 0,
          score_habilidades: Number(a.score_habilidades) || 0,
          score_comportamento: Number(a.score_comportamento) || 0,
          score_total: Number(a.score_total) || 0,
          recommendation: a.recommendation || "",
          profile_summary: a.profile_summary || "",
        });
      });

      return apps.map((app): AppWithDetails => {
        const p = profileMap.get(app.candidate_id);
        const job = jobMap.get(app.job_id);
        return {
          id: app.id,
          candidate_id: app.candidate_id,
          job_id: app.job_id,
          stage: (app.stage_id || app.stage) as StageId,
          ai_score: app.ai_score,
          ai_analysis: app.ai_analysis as unknown as AiAnalysis | null,
          cover_letter: app.cover_letter,
          resume_snapshot_url: (app as any).resume_snapshot_url || null,
          skill_responses: ((app as any).skill_responses || []) as SkillResponse[],
          created_at: app.created_at,
          candidate_name: p?.full_name || p?.email || "Candidato",
          candidate_email: p?.email || "",
          job_title: job?.title || "Vaga",
          skills: job?.skills || [],
          notes: (notesByApp.get(app.id) || []).map((n) => ({
            id: n.id,
            content: n.content,
            created_at: n.created_at,
          })),
          assessment: assessmentMap.get(app.candidate_id) || null,
          evaluation_data: (app as any).evaluation_data || null,
          requiresBehavioralAssessment: !!(job as any)?.requires_behavioral_assessment,
          behavioralAttemptId: (app as any).behavioral_attempt_id || null,
        };
      });
    },
  });

  // Candidaturas cuja etapa não corresponde a nenhuma etapa do funil da empresa
  // (stage_id vazio ou de outro funil, por exemplo quando a etapa inicial não
  // pôde ser resolvida no momento da candidatura) ficavam fora de todas as
  // colunas — a candidatura existia, mas "sumia" do quadro. Elas passam a ser
  // exibidas na etapa inicial padrão; ao mover o card, o stage_id é gravado.
  const applications = useMemo(() => {
    if (!stages.length) return rawApplications;
    const stageIds = new Set(stages.map((st) => st.id));
    const initialStage = stages.find((st) => st.is_default_initial) ?? stages[0];
    const slug = (v: string) => v.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "_");
    return rawApplications.map((a) => {
      if (stageIds.has(a.stage as string)) return a;
      const byName = stages.find((st) => slug(st.name) === slug(String(a.stage)));
      return { ...a, stage: (byName ?? initialStage).id as StageId };
    });
  }, [rawApplications, stages]);

  // Fetch full candidate details + fresh evaluation_data when a candidate is selected
  const { data: candidateDetails } = useQuery({
    queryKey: ["candidate-details", selectedApp?.candidate_id, selectedApp?.id],
    enabled: !!selectedApp?.candidate_id,
    staleTime: 0, // Always refetch to get latest data
    queryFn: async () => {
      const candidateId = selectedApp!.candidate_id;

      const [profileRes, eduRes, expRes, skillsRes, certsRes, langsRes, freshAppRes] = await Promise.all([
        supabase.from("profiles").select("full_name, email, phone, city, bio, linkedin_url, portfolio_url, resume_url, avatar_url, whatsapp, instagram").eq("id", candidateId).single(),
        supabase.from("candidate_education").select("*").eq("user_id", candidateId).order("start_date", { ascending: false }),
        supabase.from("candidate_experience").select("*").eq("user_id", candidateId).order("start_date", { ascending: false }),
        supabase.from("candidate_skills").select("*").eq("user_id", candidateId),
        supabase.from("candidate_certifications").select("*").eq("user_id", candidateId),
        supabase.from("candidate_languages").select("*").eq("user_id", candidateId),
        // Fetch fresh application data to get updated evaluation_data and ai_analysis
        supabase.from("applications").select("evaluation_data, ai_score, ai_analysis, behavioral_attempt_id").eq("id", selectedApp!.id).single(),
      ]);

      // Update selectedApp with fresh data if available
      if (freshAppRes.data) {
        const fresh = freshAppRes.data as any;
        setSelectedApp(prev => prev ? {
          ...prev,
          evaluation_data: fresh.evaluation_data,
          ai_score: fresh.ai_score as number | null,
          ai_analysis: fresh.ai_analysis as unknown as any,
          behavioralAttemptId: fresh.behavioral_attempt_id || null,
        } : null);
      }

      // Fetch behavioral assessment result (RLS scopes this to RH of the owning company)
      let behavioral: BehavioralResultDetails | null = null;
      const attemptId = (freshAppRes.data as any)?.behavioral_attempt_id;
      if (attemptId) {
        const [attemptRes, resultRes] = await Promise.all([
          (supabase.from("behavioral_assessment_attempts" as any) as any)
            .select("status, completed_at, version_id")
            .eq("id", attemptId)
            .maybeSingle(),
          (supabase.from("behavioral_assessment_results" as any) as any)
            .select("index_d, index_i, index_s, index_c, calculation_rule")
            .eq("attempt_id", attemptId)
            .maybeSingle(),
        ]);

        if (attemptRes.data && resultRes.data) {
          const [versionRes, interpRes] = await Promise.all([
            (supabase.from("behavioral_instrument_versions" as any) as any)
              .select("version_number")
              .eq("id", attemptRes.data.version_id)
              .maybeSingle(),
            (supabase.from("behavioral_instrument_interpretations" as any) as any)
              .select("dimension, description, suggested_questions")
              .eq("version_id", attemptRes.data.version_id),
          ]);

          const interpretations: Record<string, { description: string; suggested_questions: string[] }> = {};
          (interpRes.data || []).forEach((i: any) => {
            interpretations[i.dimension] = { description: i.description, suggested_questions: i.suggested_questions || [] };
          });

          behavioral = {
            status: attemptRes.data.status,
            version_number: versionRes.data?.version_number ?? 0,
            completed_at: attemptRes.data.completed_at,
            index_d: Number(resultRes.data.index_d),
            index_i: Number(resultRes.data.index_i),
            index_s: Number(resultRes.data.index_s),
            index_c: Number(resultRes.data.index_c),
            calculation_rule: resultRes.data.calculation_rule,
            interpretations,
          };
        }
      }

      return {
        profile: (profileRes.data as CandidateProfile | null),
        education: (eduRes.data || []) as Education[],
        experience: (expRes.data || []) as Experience[],
        skills: (skillsRes.data || []) as CandidateSkill[],
        certifications: (certsRes.data || []) as Certification[],
        languages: (langsRes.data || []) as CandidateLanguage[],
        behavioral,
      };
    },
  });

  const getResumePublicUrl = (resumePath: string) => {
    const { data } = supabase.storage.from("resumes").getPublicUrl(resumePath);
    return data.publicUrl;
  };

  const getResumeSignedUrl = async (resumePath: string) => {
    // Handle both full URLs and relative paths
    let filePath = resumePath;
    if (resumePath.includes("/resumes/")) {
      filePath = resumePath.split("/resumes/").pop() || resumePath;
    }
    // Remove leading slash if present
    if (filePath.startsWith("/")) filePath = filePath.slice(1);
    
    const { data, error } = await supabase.storage.from("resumes").createSignedUrl(filePath, 3600);
    if (error) {
      console.error("[ATS] Signed URL error:", error.message, "for path:", filePath);
      toast.error("Erro ao gerar link do currículo");
      return null;
    }
    return data.signedUrl;
  };

  const handleViewResume = async () => {
    if (!candidateDetails?.profile?.resume_url) return;
    const url = await getResumeSignedUrl(candidateDetails.profile.resume_url);
    if (url) window.open(url, "_blank");
  };

  const handleDownloadResume = async () => {
    if (!candidateDetails?.profile?.resume_url) return;
    const url = await getResumeSignedUrl(candidateDetails.profile.resume_url);
    if (url) {
      const a = document.createElement("a");
      a.href = url;
      a.download = `curriculo-${selectedApp?.candidate_name || "candidato"}.pdf`;
      a.target = "_blank";
      a.click();
    }
  };

  // Unified score: prioritizing AI match score
  const getCombinedScore = (app: AppWithDetails): number => {
    return app.ai_score || 0;
  };

  const filtered = applications.filter((a) => {
    const matchesSearch =
      !searchQuery ||
      a.candidate_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.job_title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.skills.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));

    const combined = getCombinedScore(a);
    let matchesScore = true;
    if (scoreFilter === "90+") matchesScore = combined >= 90;
    else if (scoreFilter === "80-89") matchesScore = combined >= 80 && combined < 90;
    else if (scoreFilter === "60-79") matchesScore = combined >= 60 && combined < 80;
    else if (scoreFilter === "<60") matchesScore = combined > 0 && combined < 60;
    else if (scoreFilter === "sem") matchesScore = combined === 0;

    const matchesJob = jobFilter === "todas" || a.job_id === jobFilter;

    return matchesSearch && matchesScore && matchesJob;
  });

  // Unique jobs available in current applications (for filter dropdown)
  const availableJobs = (() => {
    const map = new Map<string, string>();
    applications.forEach((a) => map.set(a.job_id, a.job_title));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  })();

  const stageLabel = (id: string) => stages.find((s) => s.id === id)?.name ?? id;

  const exportApplicationsCsv = () => {
    if (filtered.length === 0) {
      toast.error("Nenhuma candidatura para exportar com os filtros atuais");
      return;
    }
    const escape = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const headers = ["Nome", "Email", "Vaga", "Score IA", "Data da candidatura", "Etapa atual"];
    const rows = filtered.map((a) => [
      a.candidate_name,
      a.candidate_email,
      a.job_title,
      a.ai_score ?? "0",
      new Date(a.created_at).toLocaleDateString("pt-BR"),
      stageLabel(a.stage),
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escape).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    const jobSlug = jobFilter === "todas"
      ? "todas-vagas"
      : (availableJobs.find(([id]) => id === jobFilter)?.[1] || "vaga")
          .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    a.href = url;
    a.download = `candidaturas-${jobSlug}-${date}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`${filtered.length} candidatura${filtered.length === 1 ? "" : "s"} exportada${filtered.length === 1 ? "" : "s"}`);
  };

  const getStageCount = (stageId: string) => filtered.filter((a) => a.stage === stageId).length;

  const moveCandidate = async (appId: string, newStage: StageId) => {
    // Map pipeline_stages.name -> application_stage enum value
    const STAGE_ENUM_MAP: Record<string, string> = {
      "candidatura": "candidatura_recebida",
      "triagem ia": "triagem_automatica",
      "triagem automatica": "triagem_automatica",
      "triagem automática": "triagem_automatica",
      "análise rh": "analise_rh",
      "analise rh": "analise_rh",
      "teste técnico": "teste_tecnico",
      "teste tecnico": "teste_tecnico",
      "entrevista": "entrevista",
      "proposta": "proposta",
      "contratado": "contratado",
      "reprovado": "reprovado",
    };

    const stageObj = stages.find((s) => s.id === newStage);
    const normalized = stageObj?.name?.toLowerCase().trim();
    const enumValue = (normalized && STAGE_ENUM_MAP[normalized]) || "candidatura_recebida";

    const { error } = await supabase
      .from("applications")
      .update({
        stage_id: newStage,
        stage: enumValue as any,
        updated_at: new Date().toISOString(),
      })
      .eq("id", appId);

    if (error) {
      console.error("moveCandidate error:", error);
      toast.error("Erro ao mover candidato: " + error.message);
      return;
    }
    toast.success("Candidato movido com sucesso");
    queryClient.invalidateQueries({ queryKey: ["ats-applications"] });
  };

  const addNote = async () => {
    if (!noteText.trim() || !selectedApp || !user) return;
    const { error } = await supabase
      .from("application_notes")
      .insert({
        application_id: selectedApp.id,
        author_id: user.id,
        content: noteText.trim(),
      });

    if (error) {
      toast.error("Erro ao adicionar nota");
      return;
    }
    setNoteText("");
    toast.success("Nota adicionada");
    queryClient.invalidateQueries({ queryKey: ["ats-applications"] });
    setSelectedApp((prev) =>
      prev
        ? {
            ...prev,
            notes: [...prev.notes, { id: crypto.randomUUID(), content: noteText.trim(), created_at: new Date().toISOString() }],
          }
        : null
    );
  };

  const runAiAnalysis = async () => {
    if (!selectedApp) return;
    setAnalyzing(true);
    try {
      const { data, error } = await supabase.functions.invoke("analyze-candidate", {
        body: { application_id: selectedApp.id },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const analysis = data.analysis;
      setSelectedApp((prev) =>
        prev ? { ...prev, ai_score: analysis.score, ai_analysis: analysis } : null
      );
      queryClient.invalidateQueries({ queryKey: ["ats-applications"] });
      toast.success("Análise IA concluída!");
    } catch (err: any) {
      toast.error(err.message || "Erro na análise IA");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDragStart = (appId: string) => setDraggedId(appId);
  const handleDrop = (stageId: StageId) => {
    if (draggedId) {
      moveCandidate(draggedId, stageId);
      setDraggedId(null);
    }
  };

  const getInitials = (name: string) =>
    name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();

  const getScoreColor = (score: number | null) => {
    if (!score) return "text-muted-foreground";
    if (score >= 90) return "text-[hsl(142,71%,45%)]";
    if (score >= 80) return "text-primary";
    if (score >= 70) return "text-[hsl(38,92%,50%)]";
    return "text-muted-foreground";
  };

  const formatDate = (date: string | null) => {
    if (!date) return "";
    return new Date(date).toLocaleDateString("pt-BR", { month: "short", year: "numeric" });
  };

  // Auth guard handled by ProtectedRoute in App.tsx

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <PortalHeader />
      <main className="px-4 py-6 lg:px-8 max-w-full overflow-x-hidden">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Pipeline de Seleção</h1>
            <p className="text-sm text-muted-foreground">
              {applications.length} candidatura{applications.length !== 1 ? "s" : ""} no total
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {isEmpresa && (
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => setIsCustomizeModalOpen(true)}
              >
                <Settings2 className="h-4 w-4" />
                <span className="hidden sm:inline">Personalizar Processo</span>
              </Button>
            )}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar candidato..."
                className="w-48 sm:w-72 pl-9"
              />
            </div>
          </div>
        </div>

        {/* Score Filters */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">Score:</span>
          {[
            { id: "todos", label: "Todos" },
            { id: "90+", label: "90+" },
            { id: "80-89", label: "80–89" },
            { id: "60-79", label: "60–79" },
            { id: "<60", label: "< 60" },
            { id: "sem", label: "Sem score" },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setScoreFilter(f.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                scoreFilter === f.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}

          {availableJobs.length > 0 && (
            <div className="ml-2 flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Vaga:</span>
              <Select value={jobFilter} onValueChange={setJobFilter}>
                <SelectTrigger className="h-8 w-56 text-xs">
                  <SelectValue placeholder="Todas as vagas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as vagas</SelectItem>
                  {availableJobs.map(([id, title]) => (
                    <SelectItem key={id} value={id}>{title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            className="ml-auto h-8"
            onClick={exportApplicationsCsv}
            disabled={filtered.length === 0}
            title="Exportar CSV das candidaturas filtradas"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Exportar CSV ({filtered.length})
          </Button>
        </div>

        {/* Stats bar */}
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {stages.map((stage) => (
            <div key={stage.id} className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-center gap-1.5">
                <div className={`h-2 w-2 rounded-full ${stage.color}`} />
                <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground" title={stage.name}>{stage.name}</span>
              </div>
              <p className="mt-1 font-heading text-xl font-bold text-foreground">{getStageCount(stage.id)}</p>
            </div>
          ))}
        </div>

        {/* Kanban */}
        {isLoadingApps || isLoadingStages ? (
          <p className="py-16 text-center text-muted-foreground">Carregando pipeline...</p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-4">
            {stages.map((stage) => {
              const stageCandidates = filtered
                .filter((a) => a.stage === stage.id)
                .sort((a, b) => getCombinedScore(b) - getCombinedScore(a));
              return (
                <div
                  key={stage.id}
                  className="min-w-[260px] flex-shrink-0 rounded-xl border border-border/50 bg-secondary/30 lg:min-w-[200px] lg:flex-1"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(stage.id)}
                >
                  <div className="flex items-center gap-2 border-b border-border/30 p-3">
                    <div className={`h-2.5 w-2.5 rounded-full ${stage.color}`} />
                    <span className="truncate text-xs font-semibold uppercase tracking-wider text-foreground" title={stage.name}>{stage.name}</span>
                    <span className="ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-background px-1.5 text-[10px] font-bold text-muted-foreground">
                      {getStageCount(stage.id)}
                    </span>
                  </div>

                  <div className="space-y-2 p-2">
                    {stageCandidates.map((app, i) => (
                      <motion.div
                        key={app.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.03 }}
                        draggable
                        onDragStart={() => handleDragStart(app.id)}
                        onClick={() => setSelectedApp(app)}
                        className="group cursor-pointer rounded-lg border border-border/50 bg-card p-3 shadow-sm transition-all hover:border-primary/30 hover:shadow-md active:scale-[0.98] overflow-hidden"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                            {getInitials(app.candidate_name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">{app.candidate_name}</p>
                            <p className="truncate text-[11px] text-muted-foreground">{app.job_title}</p>
                          </div>
                          <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40 opacity-0 group-hover:opacity-100" />
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="flex gap-1 min-w-0 flex-1 overflow-hidden">
                            {app.skills.slice(0, 2).map((s) => (
                              <span key={s} className="truncate rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground max-w-[80px]" title={s}>
                                {s}
                              </span>
                            ))}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {app.ai_score != null && app.ai_score > 0 ? (() => {
                              const badge = getScoreBadge(app.ai_score);
                              return (
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                                  {app.ai_score}%
                                </span>
                              );
                            })() : (
                              <span className="text-[10px] text-muted-foreground/50 shrink-0">Sem score</span>
                            )}
                          </div>
                        </div>

                        {app.notes.length > 0 && (
                          <div className="mt-1.5 flex items-center gap-1 text-muted-foreground/60">
                            <MessageSquare className="h-3 w-3" />
                            <span className="text-[10px]">{app.notes.length}</span>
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
        )}
      </main>

      {/* Candidate Detail Dialog */}
      <Dialog open={!!selectedApp} onOpenChange={(open) => !open && setSelectedApp(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {selectedApp && getInitials(selectedApp.candidate_name)}
              </div>
              <div>
                <p className="font-heading text-lg font-bold">{selectedApp?.candidate_name}</p>
                <p className="text-sm font-normal text-muted-foreground">{selectedApp?.job_title}</p>
              </div>
            </DialogTitle>
          </DialogHeader>

          {selectedApp && (() => {
            const currentStageIndex = stages.findIndex(s => s.id === selectedApp.stage);
            const currentStage = stages[currentStageIndex];
            const nextStage = currentStageIndex < stages.length - 1 ? stages[currentStageIndex + 1] : null;
            const isRejected = currentStage?.is_final_negative;

            const handleAdvance = () => {
              if (!nextStage) return;
              moveCandidate(selectedApp.id, nextStage.id);
              setSelectedApp({ ...selectedApp, stage: nextStage.id });
            };

            const handleReject = () => {
              const reprovadaStage = stages.find(s => s.is_final_negative);
              if (reprovadaStage) {
                moveCandidate(selectedApp.id, reprovadaStage.id);
                setSelectedApp({ ...selectedApp, stage: reprovadaStage.id });
              }
            };

            const handleTalentBank = async () => {
              // Move to reprovado and add a note about talent bank
              const { error } = await supabase
                .from("applications")
                .update({ stage: "reprovado" as any, updated_at: new Date().toISOString() })
                .eq("id", selectedApp.id);
              if (error) { toast.error("Erro ao mover candidato"); return; }

              // Add talent bank note
              if (user) {
                await supabase.from("application_notes").insert({
                  application_id: selectedApp.id,
                  author_id: user.id,
                  content: "Candidato movido para Banco de Talentos — perfil interessante para futuras oportunidades.",
                });
              }

              toast.success("Candidato movido para Banco de Talentos");
              queryClient.invalidateQueries({ queryKey: ["ats-applications"] });
              setSelectedApp({ ...selectedApp, stage: "reprovado" as any });
            };

            return (
              <>
                {/* Action Guide */}
                <div className="rounded-xl border border-border bg-secondary/30 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`h-2 w-2 rounded-full ${currentStage?.color || "bg-muted-foreground"}`} />
                      <span className="text-xs font-semibold text-foreground">
                        Etapa atual: {currentStage?.name || selectedApp.stage}
                      </span>
                    </div>
                    {selectedApp.ai_score != null && selectedApp.ai_score > 0 && (() => {
                      const badge = getScoreBadge(selectedApp.ai_score);
                      return (
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                          Score: {selectedApp.ai_score}%
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {/* Advance to next stage */}
                    {nextStage && !isRejected && (
                      <Button
                        size="sm"
                        onClick={handleAdvance}
                        className="gap-1.5"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                        Aprovar → {nextStage.name}
                      </Button>
                    )}

                    {isRejected && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => {
                            moveCandidate(selectedApp.id, "candidatura_recebida");
                            setSelectedApp({ ...selectedApp, stage: "candidatura_recebida" });
                          }}
                          className="gap-1.5"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                          Reativar candidatura
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            if (!confirm("Tem certeza que deseja dispensar (excluir) esta candidatura? Esta ação não pode ser desfeita.")) return;
                            // Delete notes first, then application
                            await supabase.from("application_notes").delete().eq("application_id", selectedApp.id);
                            const { error } = await supabase.from("applications").delete().eq("id", selectedApp.id);
                            if (error) {
                              toast.error("Erro ao dispensar candidato");
                              return;
                            }
                            toast.success("Candidatura dispensada com sucesso");
                            setSelectedApp(null);
                            queryClient.invalidateQueries({ queryKey: ["ats-applications"] });
                          }}
                          className="gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/5"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Dispensar
                        </Button>
                      </>
                    )}

                    {/* Talent Bank */}
                    {!isRejected && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleTalentBank}
                        className="gap-1.5 border-primary/30 text-primary hover:bg-primary/5"
                      >
                        <Database className="h-3.5 w-3.5" />
                        Banco de Talentos
                      </Button>
                    )}

                    {/* Reject */}
                    {!isRejected && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleReject}
                        className="gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/5"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Reprovar
                      </Button>
                    )}
                  </div>

                  {/* Quick jump to any stage */}
                  <details className="mt-2">
                    <summary className="flex cursor-pointer items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground">
                      <ChevronDown className="h-3 w-3" />
                      Mover para outra etapa
                    </summary>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {stages.map((stage) => (
                        <button
                          key={stage.id}
                          disabled={stage.id === selectedApp.stage}
                          onClick={() => {
                            moveCandidate(selectedApp.id, stage.id);
                            setSelectedApp({ ...selectedApp, stage: stage.id });
                          }}
                          className={`flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium transition-colors ${
                            stage.id === selectedApp.stage
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                          }`}
                        >
                          <div className={`h-1.5 w-1.5 rounded-full ${stage.color}`} />
                          {stage.name}
                        </button>
                      ))}
                    </div>
                  </details>
                </div>

                <Tabs defaultValue="perfil" className="mt-2">
                  <TabsList className="w-full">
                    <TabsTrigger value="perfil" className="flex-1">
                      <UserCircle className="mr-1.5 h-3.5 w-3.5" />
                      Perfil
                    </TabsTrigger>
                    <TabsTrigger value="analise" className="flex-1">
                      <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                      Análise IA
                    </TabsTrigger>
                    <TabsTrigger value="avaliacao" className="flex-1">
                      <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
                      Avaliação
                    </TabsTrigger>
                    <TabsTrigger value="comportamental" className="flex-1">
                      <BarChart3 className="mr-1.5 h-3.5 w-3.5" />
                      Perfil Comportamental
                    </TabsTrigger>
                    <TabsTrigger value="info" className="flex-1">Info</TabsTrigger>
                    <TabsTrigger value="notas" className="flex-1">
                      Notas ({selectedApp.notes.length})
                    </TabsTrigger>
                  </TabsList>

              {/* Profile Tab */}
              <TabsContent value="perfil" className="space-y-5 pt-2">
                {candidateDetails ? (
                  <>
                    {/* Contact Info */}
                    <div className="rounded-xl border border-border bg-secondary/30 p-4">
                      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        <UserCircle className="h-4 w-4" /> Dados de Contato
                      </h3>
                      <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                        {candidateDetails.profile?.email && (
                          <div className="flex items-center gap-2 text-foreground">
                            <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{candidateDetails.profile.email}</span>
                          </div>
                        )}
                        {candidateDetails.profile?.phone && (
                          <div className="flex items-center gap-2 text-foreground">
                            <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{candidateDetails.profile.phone}</span>
                          </div>
                        )}
                        {candidateDetails.profile?.city && (
                          <div className="flex items-center gap-2 text-foreground">
                            <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{candidateDetails.profile.city}</span>
                          </div>
                        )}
                        {candidateDetails.profile?.linkedin_url && (
                          <a href={candidateDetails.profile.linkedin_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-primary hover:underline">
                            <Linkedin className="h-3.5 w-3.5" />
                            <span>LinkedIn</span>
                          </a>
                        )}
                        {candidateDetails.profile?.portfolio_url && (
                          <a href={candidateDetails.profile.portfolio_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-primary hover:underline">
                            <Globe className="h-3.5 w-3.5" />
                            <span>Portfólio</span>
                          </a>
                        )}
                        {candidateDetails.profile?.whatsapp && (
                          <a href={`https://wa.me/55${candidateDetails.profile.whatsapp}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-primary hover:underline">
                            <Phone className="h-3.5 w-3.5" />
                            <span>WhatsApp: {candidateDetails.profile.whatsapp}</span>
                          </a>
                        )}
                        {candidateDetails.profile?.instagram && (
                          <a href={`https://instagram.com/${candidateDetails.profile.instagram}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-primary hover:underline">
                            <Globe className="h-3.5 w-3.5" />
                            <span>@{candidateDetails.profile.instagram}</span>
                          </a>
                        )}
                      </div>
                      {candidateDetails.profile?.bio && (
                        <p className="mt-3 text-sm text-muted-foreground">{candidateDetails.profile.bio}</p>
                      )}
                    </div>

                    {/* Resume */}
                    {candidateDetails.profile?.resume_url && (
                      <div className="rounded-xl border border-border bg-secondary/30 p-4">
                        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <FileText className="h-4 w-4" /> Currículo
                        </h3>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={handleViewResume}>
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                            Visualizar Online
                          </Button>
                          <Button variant="outline" size="sm" onClick={handleDownloadResume}>
                            <Download className="mr-1.5 h-3.5 w-3.5" />
                            Baixar
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Experience */}
                    {candidateDetails.experience.length > 0 && (
                      <div>
                        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <Briefcase className="h-4 w-4" /> Experiência Profissional
                        </h3>
                        <div className="space-y-3">
                          {candidateDetails.experience.map((exp) => (
                            <div key={exp.id} className="rounded-lg border border-border bg-card p-3">
                              <p className="text-sm font-semibold text-foreground">{exp.title}</p>
                              <p className="text-xs text-muted-foreground">{exp.company_name}{exp.location ? ` · ${exp.location}` : ""}</p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                                {formatDate(exp.start_date)} — {exp.is_current ? "Atual" : formatDate(exp.end_date)}
                              </p>
                              {exp.description && (
                                <p className="mt-1.5 text-xs text-muted-foreground">{exp.description}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Education */}
                    {candidateDetails.education.length > 0 && (
                      <div>
                        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <GraduationCap className="h-4 w-4" /> Formação Acadêmica
                        </h3>
                        <div className="space-y-3">
                          {candidateDetails.education.map((edu) => (
                            <div key={edu.id} className="rounded-lg border border-border bg-card p-3">
                              <p className="text-sm font-semibold text-foreground">{edu.degree}{edu.field_of_study ? ` em ${edu.field_of_study}` : ""}</p>
                              <p className="text-xs text-muted-foreground">{edu.institution}</p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                                {formatDate(edu.start_date)} — {formatDate(edu.end_date) || "Em andamento"}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Skills */}
                    {candidateDetails.skills.length > 0 && (
                      <div>
                        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <Award className="h-4 w-4" /> Habilidades
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {candidateDetails.skills.map((skill) => (
                            <Badge key={skill.id} variant="secondary">
                              {skill.skill_name}
                              {skill.proficiency_level && <span className="ml-1 text-muted-foreground/70">· {skill.proficiency_level}</span>}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Certifications */}
                    {candidateDetails.certifications.length > 0 && (
                      <div>
                        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <Award className="h-4 w-4" /> Certificações
                        </h3>
                        <div className="space-y-2">
                          {candidateDetails.certifications.map((cert) => (
                            <div key={cert.id} className="rounded-lg border border-border bg-card p-3">
                              <p className="text-sm font-semibold text-foreground">{cert.name}</p>
                              {cert.issuing_organization && <p className="text-xs text-muted-foreground">{cert.issuing_organization}</p>}
                              {cert.issue_date && <p className="text-[11px] text-muted-foreground/70">{formatDate(cert.issue_date)}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Languages */}
                    {candidateDetails.languages.length > 0 && (
                      <div>
                        <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <Languages className="h-4 w-4" /> Idiomas
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {candidateDetails.languages.map((lang) => (
                            <Badge key={lang.id} variant="secondary">
                              {lang.language}
                              {lang.proficiency && <span className="ml-1 text-muted-foreground/70">· {lang.proficiency}</span>}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Empty state if no data */}
                    {!candidateDetails.profile?.phone && !candidateDetails.profile?.city && candidateDetails.experience.length === 0 && candidateDetails.education.length === 0 && candidateDetails.skills.length === 0 && !candidateDetails.profile?.resume_url && (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 text-center">
                        <UserCircle className="mb-3 h-10 w-10 text-muted-foreground/40" />
                        <h3 className="font-heading text-base font-bold text-foreground">Perfil incompleto</h3>
                        <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                          O candidato ainda não preencheu todas as informações do perfil.
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                )}
              </TabsContent>

              {/* AI Analysis Tab */}
              <TabsContent value="analise" className="space-y-4 pt-2">
                {selectedApp.ai_analysis ? (() => {
                  const analysis = selectedApp.ai_analysis;
                  const comprehensive = isAiComprehensive(analysis);
                  const score = selectedApp.ai_score || (analysis as any).score || 0;
                  const badge = getScoreBadge(score);
                  const rec = RECOMMENDATION_MAP[(analysis as any).recommendation];
                  const RecIcon = rec?.icon || TrendingUp;

                  const aiStatus = (analysis as any).ai_status as string | undefined;
                  const aiError = (analysis as any).ai_error as string | undefined;
                  const isProvisional = (analysis as any).type === "skill_score" && !comprehensive;

                  return (
                    <>
                      {(aiStatus === "failed" || aiStatus === "processing" || aiStatus === "pending" || isProvisional) && (
                        <div className={`rounded-lg border px-3 py-2 text-xs ${
                          aiStatus === "failed" ? "border-destructive/30 bg-destructive/5 text-destructive"
                          : aiStatus === "processing" ? "border-primary/30 bg-primary/5 text-primary"
                          : "border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-400"
                        }`}>
                          {aiStatus === "failed" ? (
                            <div className="flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> <strong>Análise IA falhou.</strong> {aiError || "Tente novamente em instantes."} O score exibido é provisório (baseado em skills/perfil).</div>
                          ) : aiStatus === "processing" ? (
                            <div className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> <strong>Analisando candidato...</strong> A análise IA completa será exibida em instantes.</div>
                          ) : aiStatus === "pending" ? (
                            <div className="flex items-center gap-1"><Info className="h-3 w-3" /> <strong>Análise pendente.</strong> Será processada automaticamente em breve.</div>
                          ) : (
                            <div className="flex items-center gap-1"><Info className="h-3 w-3" /> <strong>Score provisório</strong> calculado pelas skills/avaliação. A análise IA completa será processada automaticamente.</div>
                          )}
                        </div>
                      )}
                      {/* Score Header */}
                      <div className="flex items-center gap-4 rounded-xl border border-border bg-secondary/50 p-4">
                        <div className="text-center">
                          <p className={`font-heading text-3xl font-bold ${getScoreColor(score)}`}>
                            {score}%
                          </p>
                          <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="h-12 w-px bg-border" />
                        <div className="flex-1">
                          <div className={`flex items-center gap-2 ${rec?.color || "text-muted-foreground"}`}>
                            <RecIcon className="h-5 w-5" />
                            <span className="font-heading text-sm font-bold">{rec?.label || (analysis as any).recommendation}</span>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{(analysis as any).summary}</p>
                        </div>
                      </div>

                      {/* Pillar Breakdown */}
                      {comprehensive && (() => {
                        const isV2 = isEnterpriseV2(analysis);
                        const pillars = isV2
                          ? [
                              { label: "Experiência Profissional", value: analysis.score_experience, weight: "30%" },
                              { label: "Skills Obrigatórias", value: analysis.score_required_skills, weight: "25%" },
                              { label: "Match de Senioridade", value: analysis.score_seniority, weight: "20%" },
                              { label: "Contexto do Currículo", value: analysis.score_resume_context, weight: "15%" },
                              { label: "Skills Desejáveis", value: analysis.score_desired_skills, weight: "10%" },
                            ]
                          : [
                              { label: "Skills da Vaga", value: analysis.score_skills, weight: "30%" },
                              { label: "Experiência Profissional", value: analysis.score_experience, weight: "25%" },
                              { label: "Contexto do Currículo", value: analysis.score_resume_context, weight: "20%" },
                              { label: "Comportamental", value: analysis.score_behavioral, weight: "15%" },
                              { label: "Formação e Cursos", value: analysis.score_education, weight: "10%" },
                            ];

                        return (
                          <div className="space-y-4">
                            {/* Score Pillars */}
                            <div className="rounded-xl border border-border bg-card p-4">
                              <div className="mb-3 flex items-center justify-between">
                                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                  <BarChart3 className="h-4 w-4" /> Breakdown por Pilar
                                </h3>
                                {isV2 && analysis.analysis_type && (
                                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                                    {getAnalysisTypeLabel(analysis.analysis_type)}
                                  </span>
                                )}
                              </div>
                              <div className="space-y-3">
                                {pillars.map((pillar) => (
                                  <div key={pillar.label}>
                                    <div className="mb-1 flex items-center justify-between">
                                      <span className="text-xs font-medium text-foreground">{pillar.label}</span>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[10px] text-muted-foreground">peso {pillar.weight}</span>
                                        <span className={`text-xs font-bold ${getScoreColor(pillar.value)}`}>{pillar.value}%</span>
                                      </div>
                                    </div>
                                    <Progress value={pillar.value} className="h-2" />
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Parsed Candidate Profile (V2) */}
                            {isV2 && analysis.parsed_candidate && (
                              <div className="rounded-xl border border-border bg-card p-4">
                                <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                  <UserCircle className="h-4 w-4" /> Perfil Detectado pela IA
                                </h3>
                                <div className="grid grid-cols-2 gap-3 text-sm">
                                  <div>
                                    <p className="text-[10px] uppercase text-muted-foreground">Área</p>
                                    <p className="font-medium text-foreground">{analysis.parsed_candidate.detected_area}</p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase text-muted-foreground">Senioridade</p>
                                    <p className="font-medium text-foreground">{getSeniorityLabel(analysis.parsed_candidate.detected_seniority)}</p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase text-muted-foreground">Experiência</p>
                                    <p className="font-medium text-foreground">~{analysis.parsed_candidate.estimated_years} anos</p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] uppercase text-muted-foreground">Empreendedor</p>
                                    <p className="font-medium text-foreground">{analysis.parsed_candidate.has_entrepreneurial_exp ? "Sim" : "Não"}</p>
                                  </div>
                                </div>
                                {analysis.parsed_candidate.detected_skills?.length > 0 && (
                                  <div className="mt-3">
                                    <p className="mb-1.5 text-[10px] uppercase text-muted-foreground">Skills Detectadas</p>
                                    <div className="flex flex-wrap gap-1">
                                      {analysis.parsed_candidate.detected_skills.slice(0, 12).map((skill: string, i: number) => (
                                        <span key={i} className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">{skill}</span>
                                      ))}
                                      {analysis.parsed_candidate.detected_skills.length > 12 && (
                                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">+{analysis.parsed_candidate.detected_skills.length - 12}</span>
                                      )}
                                    </div>
                                  </div>
                                )}
                                {analysis.parsed_candidate.key_experiences?.length > 0 && (
                                  <div className="mt-3">
                                    <p className="mb-1.5 text-[10px] uppercase text-muted-foreground">Experiências-chave</p>
                                    <div className="space-y-1">
                                      {analysis.parsed_candidate.key_experiences.slice(0, 4).map((exp: string, i: number) => (
                                        <p key={i} className="text-xs text-foreground">• {exp}</p>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Seniority Match (V2) */}
                            {isV2 && analysis.parsed_job && analysis.parsed_candidate && (
                              <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                                <div className="flex-1 text-center">
                                  <p className="text-[10px] uppercase text-muted-foreground">Candidato</p>
                                  <p className="font-heading text-sm font-bold text-foreground">{getSeniorityLabel(analysis.parsed_candidate.detected_seniority)}</p>
                                </div>
                                <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                                  analysis.score_seniority >= 80 ? "bg-[hsl(142,71%,45%)]/15 text-[hsl(142,71%,45%)]" :
                                  analysis.score_seniority >= 50 ? "bg-[hsl(38,92%,50%)]/15 text-[hsl(38,92%,50%)]" :
                                  "bg-destructive/15 text-destructive"
                                }`}>
                                  {analysis.score_seniority >= 80 ? <Check className="h-3 w-3" /> : analysis.score_seniority >= 50 ? <Minus className="h-3 w-3" /> : <X className="h-3 w-3" />}
                                </div>
                                <div className="flex-1 text-center">
                                  <p className="text-[10px] uppercase text-muted-foreground">Vaga espera</p>
                                  <p className="font-heading text-sm font-bold text-foreground">{getSeniorityLabel(analysis.parsed_job.expected_seniority)}</p>
                                </div>
                              </div>
                            )}

                            {/* Resume extraction status */}
                            {analysis.resume_parse_status === "parsed" && analysis.resume_text_extracted && (
                              <div className="flex items-center gap-2 rounded-md bg-[hsl(142,71%,45%)]/10 px-3 py-2 text-xs text-[hsl(142,71%,45%)]">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                Currículo lido com sucesso
                                {analysis.extraction_method === "ai_multimodal" && " (OCR/IA)"}
                              </div>
                            )}
                            {analysis.resume_parse_status && !analysis.resume_text_extracted && analysis.resume_parse_status !== "not_available" && (
                              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                {analysis.resume_parse_status === "parse_failed" || analysis.resume_parse_status === "parse_error"
                                  ? "Falha na leitura do currículo — candidato NÃO foi penalizado"
                                  : analysis.resume_parse_status === "download_failed"
                                  ? "Não foi possível baixar o currículo"
                                  : analysis.resume_parse_status === "low_quality"
                                  ? "Extração parcial do currículo"
                                  : "Currículo não disponível"}
                              </div>
                            )}
                            {analysis.resume_parse_status === "not_available" && (
                              <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                Currículo não anexado — análise baseada nos dados do perfil
                              </div>
                            )}

                            {analysis.processed_at && (
                              <p className="text-[10px] text-muted-foreground">
                                Analisado em {new Date(analysis.processed_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                {isV2 && " • Enterprise v2"}
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      {/* Strengths */}
                      {(analysis as any).strengths?.length > 0 && (
                        <div>
                          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[hsl(142,71%,45%)]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Pontos Fortes
                          </p>
                          <div className="space-y-1.5">
                            {(analysis as any).strengths.map((s: string, i: number) => (
                              <div key={i} className="flex items-start gap-2 rounded-md bg-[hsl(142,71%,45%)]/5 px-3 py-2 text-sm text-foreground">
                                <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(142,71%,45%)]" />
                                {s}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Gaps */}
                      {(analysis as any).gaps?.length > 0 && (
                        <div>
                          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[hsl(38,92%,50%)]">
                            <AlertTriangle className="h-3.5 w-3.5" /> Pontos de Atenção
                          </p>
                          <div className="space-y-1.5">
                            {(analysis as any).gaps.map((g: string, i: number) => (
                              <div key={i} className="flex items-start gap-2 rounded-md bg-[hsl(38,92%,50%)]/5 px-3 py-2 text-sm text-foreground">
                                <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(38,92%,50%)]" />
                                {g}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Risks (Enterprise V2) */}
                      {(analysis as any).risks?.length > 0 && (
                        <div>
                          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-destructive">
                            <XCircle className="h-3.5 w-3.5" /> Riscos
                          </p>
                          <div className="space-y-1.5">
                            {(analysis as any).risks.map((r: string, i: number) => (
                              <div key={i} className="flex items-start gap-2 rounded-md bg-destructive/5 px-3 py-2 text-sm text-foreground">
                                <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                                {r}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <Button variant="outline" size="sm" onClick={runAiAnalysis} disabled={analyzing || aiStatus === "processing"} className="w-full">
                        {(analyzing || aiStatus === "processing") ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                        {aiStatus === "processing"
                          ? "Análise em andamento..."
                          : analyzing
                            ? "Analisando..."
                            : aiStatus === "failed"
                              ? "Tentar novamente"
                              : comprehensive
                                ? "Reanalisar com IA"
                                : "Analisar com IA Completa"}
                      </Button>
                    </>
                  );
                })() : (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                      <Sparkles className="h-7 w-7 text-primary" />
                    </div>
                    <h3 className="font-heading text-base font-bold text-foreground">Análise IA não realizada</h3>
                    <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                      A IA analisa currículo, skills, experiência, formação e perfil comportamental para gerar um score de compatibilidade com a vaga.
                    </p>
                    <Button className="mt-4" onClick={runAiAnalysis} disabled={analyzing}>
                      {analyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                      {analyzing ? "Analisando..." : "Analisar Candidato com IA"}
                    </Button>
                  </div>
                )}
              </TabsContent>



              {/* Assessment Tab */}
              <TabsContent value="avaliacao" className="space-y-4 pt-2">
                {(() => {
                  const evalData = (selectedApp as any).evaluation_data;
                  if (!evalData || !evalData.questions) {
                    return (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 text-center">
                        <ClipboardList className="mb-3 h-10 w-10 text-muted-foreground/40" />
                        <h3 className="font-heading text-base font-bold text-foreground">Avaliação não realizada</h3>
                        <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                          O candidato ainda não realizou a avaliação rápida para esta vaga.
                        </p>
                      </div>
                    );
                  }

                  const scores = evalData.scores || {};
                  const aiAnalysis = evalData.ai_analysis;
                  const statusLabel = evalData.status === "timeout" ? "Encerrada por tempo" : "Finalizada";
                  const statusColor = evalData.status === "timeout" ? "text-[hsl(38,92%,50%)]" : "text-[hsl(142,71%,45%)]";

                  const getLevel = (score: number) => {
                    if (score >= 85) return "Excelente";
                    if (score >= 70) return "Bom";
                    if (score >= 50) return "Moderado";
                    return "Baixo";
                  };

                  const RECO_LABELS: Record<string, string> = {
                    forte_para_entrevista: "Forte para Entrevista",
                    bom_potencial: "Bom Potencial – Avaliar em Entrevista",
                    perfil_promissor: "Perfil Promissor – Validação Técnica Necessária",
                    baixa_aderencia: "Baixa Aderência",
                  };

                  return (
                    <>
                      {/* Status */}
                      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/30 p-3">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className={`h-4 w-4 ${statusColor}`} />
                          <span className={`text-sm font-semibold ${statusColor}`}>{statusLabel}</span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {evalData.questions_answered}/{evalData.questions_total} respondidas · {evalData.time_used_seconds}s usado
                        </span>
                      </div>

                      {/* Scores */}
                      {scores.total != null && (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-lg border border-border p-3">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Score Total</p>
                            <p className={`mt-1 font-heading text-2xl font-bold ${getScoreColor(scores.total)}`}>
                              {scores.total}<span className="text-sm font-normal text-muted-foreground">/100</span>
                            </p>
                            <span className="text-[10px] text-muted-foreground">{getLevel(scores.total)}</span>
                          </div>
                          <div className="rounded-lg border border-border p-3">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Sob Pressão</p>
                            <p className={`mt-1 font-heading text-2xl font-bold ${getScoreColor(scores.pressure)}`}>
                              {scores.pressure}<span className="text-sm font-normal text-muted-foreground">/100</span>
                            </p>
                          </div>
                          <div className="rounded-lg border border-border p-3">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Comportamental</p>
                            <p className={`mt-1 font-heading text-2xl font-bold ${getScoreColor(scores.behavioral)}`}>
                              {scores.behavioral}<span className="text-sm font-normal text-muted-foreground">/100</span>
                            </p>
                          </div>
                          <div className="rounded-lg border border-border p-3">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Prático</p>
                            <p className={`mt-1 font-heading text-2xl font-bold ${getScoreColor(scores.practical)}`}>
                              {scores.practical}<span className="text-sm font-normal text-muted-foreground">/100</span>
                            </p>
                            <span className="text-[10px] text-muted-foreground">
                              {evalData.practical_correct}/{evalData.practical_total} corretas
                            </span>
                          </div>
                        </div>
                      )}

                      {/* AI Analysis */}
                      {aiAnalysis && (
                        <div className="space-y-3">
                          <div className="rounded-xl border border-border bg-card p-4">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Análise IA da Avaliação</p>
                            <p className="text-sm text-foreground">{aiAnalysis.summary}</p>
                            {aiAnalysis.recommendation_text && (
                              <p className="mt-2 text-sm font-medium text-primary">
                                {RECO_LABELS[aiAnalysis.recommendation] || aiAnalysis.recommendation}: {aiAnalysis.recommendation_text}
                              </p>
                            )}
                          </div>

                          {aiAnalysis.strengths?.length > 0 && (
                            <div>
                              <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase text-[hsl(142,71%,45%)]">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Pontos Fortes
                              </p>
                              {aiAnalysis.strengths.map((s: string, i: number) => (
                                <div key={i} className="mb-1 flex items-start gap-2 rounded-md bg-[hsl(142,71%,45%)]/5 px-3 py-2 text-sm text-foreground">
                                  <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(142,71%,45%)]" />{s}
                                </div>
                              ))}
                            </div>
                          )}

                          {aiAnalysis.weaknesses?.length > 0 && (
                            <div>
                              <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase text-[hsl(38,92%,50%)]">
                                <AlertTriangle className="h-3.5 w-3.5" /> Pontos de Atenção
                              </p>
                              {aiAnalysis.weaknesses.map((w: string, i: number) => (
                                <div key={i} className="mb-1 flex items-start gap-2 rounded-md bg-[hsl(38,92%,50%)]/5 px-3 py-2 text-sm text-foreground">
                                  <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(38,92%,50%)]" />{w}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Full question list */}
                      {evalData.question_details && (
                        <details className="rounded-xl border border-border bg-card">
                          <summary className="cursor-pointer p-3 text-sm font-semibold text-foreground hover:bg-secondary/30">
                            Ver todas as {evalData.questions_total} perguntas e respostas
                          </summary>
                          <div className="space-y-3 border-t border-border p-3">
                            {evalData.question_details.map((q: any) => {
                              const userOpt = q.options?.find((o: any) => o.value === q.user_answer);
                              const correctOpt = q.correct_answer ? q.options?.find((o: any) => o.value === q.correct_answer) : null;
                              return (
                                <div key={q.id} className="rounded-lg border border-border/50 bg-background p-3">
                                  <div className="mb-2 flex items-center justify-between">
                                    <span className="text-xs font-medium text-foreground">Q{q.id}</span>
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                      q.type === "behavioral" ? "bg-[hsl(280,60%,50%)]/10 text-[hsl(280,60%,50%)]" : "bg-primary/10 text-primary"
                                    }`}>
                                      {q.type === "behavioral" ? "Comportamental" : "Prática"}
                                    </span>
                                  </div>
                                  <p className="mb-2 text-sm text-foreground">{q.text}</p>
                                  <div className="space-y-1">
                                    {q.options?.map((opt: any) => {
                                      const isUser = opt.value === q.user_answer;
                                      const isCorrect = opt.value === q.correct_answer;
                                      let bg = "bg-transparent";
                                      if (isUser && q.type === "practical") {
                                        bg = q.is_correct ? "bg-[hsl(142,71%,45%)]/10" : "bg-destructive/10";
                                      } else if (isUser) {
                                        bg = "bg-primary/10";
                                      } else if (isCorrect) {
                                        bg = "bg-[hsl(142,71%,45%)]/5";
                                      }
                                      return (
                                        <div key={opt.value} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs ${bg}`}>
                                          <span className="font-mono font-bold text-muted-foreground">{opt.value.toUpperCase()}</span>
                                          <span className="flex-1 text-foreground">{opt.label}</span>
                                          {isUser && <span className="text-[10px] font-medium text-primary">← escolhida</span>}
                                          {isCorrect && !isUser && <span className="flex items-center gap-0.5 text-[10px] font-medium text-[hsl(142,71%,45%)]"><Check className="h-2 w-2" /> correta</span>}
                                        </div>
                                      );
                                    })}
                                  </div>
                                  {!q.answered && (
                                    <p className="mt-1 text-[10px] text-muted-foreground">Não respondida</p>
                                  )}
                                  {q.type === "behavioral" && q.answered && (
                                    <p className="mt-1 text-[10px] text-muted-foreground">Score da resposta: {q.answer_score}/100</p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </details>
                      )}

                      {!scores.total && !aiAnalysis && (
                        <div className="rounded-lg bg-muted p-3 text-center text-xs text-muted-foreground">
                          Análise IA pendente. A avaliação será processada em breve.
                        </div>
                      )}
                    </>
                  );
                })()}
              </TabsContent>

              {/* Behavioral Profile Tab */}
              <TabsContent value="comportamental" className="space-y-4 pt-2">
                {(() => {
                  if (!selectedApp.requiresBehavioralAssessment) {
                    return (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 text-center">
                        <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/40" />
                        <h3 className="font-heading text-base font-bold text-foreground">Indisponível</h3>
                        <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                          A avaliação de perfil comportamental não está habilitada para esta vaga.
                        </p>
                      </div>
                    );
                  }

                  if (!selectedApp.behavioralAttemptId) {
                    return (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-12 text-center">
                        <Loader2 className="mb-3 h-10 w-10 text-muted-foreground/40" />
                        <h3 className="font-heading text-base font-bold text-foreground">Pendente</h3>
                        <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                          O candidato ainda não concluiu a avaliação de perfil comportamental para esta candidatura.
                        </p>
                      </div>
                    );
                  }

                  const behavioral = candidateDetails?.behavioral;
                  if (!behavioral) {
                    return (
                      <div className="flex flex-col items-center justify-center py-12">
                        <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
                        <p className="text-sm text-muted-foreground">Carregando resultado...</p>
                      </div>
                    );
                  }

                  const DIMENSIONS: { key: "D" | "I" | "S" | "C"; label: string; value: number; color: string }[] = [
                    { key: "D", label: "Dominância", value: behavioral.index_d, color: "bg-[hsl(0,72%,55%)]" },
                    { key: "I", label: "Influência", value: behavioral.index_i, color: "bg-[hsl(38,92%,50%)]" },
                    { key: "S", label: "Estabilidade", value: behavioral.index_s, color: "bg-[hsl(142,71%,45%)]" },
                    { key: "C", label: "Conformidade", value: behavioral.index_c, color: "bg-primary" },
                  ];

                  return (
                    <>
                      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/30 p-3">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-[hsl(142,71%,45%)]" />
                          <span className="text-sm font-semibold text-[hsl(142,71%,45%)]">Avaliação concluída</span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {behavioral.completed_at ? new Date(behavioral.completed_at).toLocaleDateString("pt-BR") : ""} · metodologia v{behavioral.version_number}
                        </span>
                      </div>

                      <div className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                        Instrumento próprio da Amplify Talentos, inspirado em dimensões comportamentais, ainda em desenvolvimento — não é um teste psicológico validado. Os índices (0 a 100) representam apenas as respostas do candidato ao questionário e são hipóteses de apoio à entrevista, não um veredito. As quatro dimensões são independentes; não é calculado um "perfil predominante" único.
                      </div>

                      <div className="space-y-3">
                        {DIMENSIONS.map((dim) => (
                          <div key={dim.key} className="rounded-lg border border-border p-3">
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-sm font-semibold text-foreground">{dim.key} · {dim.label}</span>
                              <span className="font-heading text-sm font-bold text-foreground">{dim.value}<span className="text-xs font-normal text-muted-foreground">/100</span></span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                              <div className={`h-full ${dim.color}`} style={{ width: `${Math.min(100, Math.max(0, dim.value))}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>

                      <details className="rounded-xl border border-border bg-card">
                        <summary className="cursor-pointer p-3 text-sm font-semibold text-foreground hover:bg-secondary/30">
                          O que explorar na entrevista
                        </summary>
                        <div className="space-y-4 border-t border-border p-3">
                          {DIMENSIONS.map((dim) => {
                            const interp = behavioral.interpretations[dim.key];
                            if (!interp) return null;
                            return (
                              <div key={dim.key}>
                                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{dim.key} · {dim.label}</p>
                                <p className="text-sm text-foreground">{interp.description}</p>
                                {interp.suggested_questions?.length > 0 && (
                                  <ul className="mt-2 space-y-1">
                                    {interp.suggested_questions.map((q, i) => (
                                      <li key={i} className="flex items-start gap-2 rounded-md bg-secondary/40 px-3 py-2 text-xs text-foreground">
                                        <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-primary" />{q}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </details>

                      <p className="text-[10px] text-muted-foreground">
                        Fórmula: {behavioral.calculation_rule}
                      </p>
                    </>
                  );
                })()}
              </TabsContent>

              {/* Info Tab */}
              <TabsContent value="info" className="space-y-5 pt-2">
                <div className="space-y-2 text-sm">
                  <p className="text-muted-foreground">
                    Candidatura: <span className="text-foreground">{new Date(selectedApp.created_at).toLocaleDateString("pt-BR")}</span>
                  </p>
                  <p className="text-muted-foreground">
                    Etapa: <Badge variant="secondary">{stages.find((s) => s.id === selectedApp.stage)?.name}</Badge>
                  </p>
                  {selectedApp.candidate_email && (
                    <p className="text-muted-foreground">
                      Email: <span className="text-foreground">{selectedApp.candidate_email}</span>
                    </p>
                  )}
    </div>

                {/* Application Resume */}
                {selectedApp.resume_snapshot_url && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Currículo da Candidatura</p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={async () => {
                        let filePath = selectedApp.resume_snapshot_url!;
                        if (filePath.includes("/resumes/")) filePath = filePath.split("/resumes/").pop() || filePath;
                        const { data, error } = await supabase.storage.from("resumes").createSignedUrl(filePath, 3600);
                        if (error || !data) { toast.error("Erro ao gerar link do currículo"); return; }
                        window.open(data.signedUrl, "_blank");
                      }}>
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                        Visualizar
                      </Button>
                      <Button variant="outline" size="sm" onClick={async () => {
                        let filePath = selectedApp.resume_snapshot_url!;
                        if (filePath.includes("/resumes/")) filePath = filePath.split("/resumes/").pop() || filePath;
                        const { data, error } = await supabase.storage.from("resumes").createSignedUrl(filePath, 3600);
                        if (error || !data) { toast.error("Erro ao gerar link do currículo"); return; }
                        const a = document.createElement("a");
                        a.href = data.signedUrl;
                        a.download = `curriculo-${selectedApp.candidate_name}.pdf`;
                        a.target = "_blank";
                        a.click();
                      }}>
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Baixar
                      </Button>
                    </div>
                  </div>
                )}

                {selectedApp.cover_letter && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Carta de Apresentação</p>
                    <p className="rounded-md bg-secondary p-3 text-sm text-foreground">{selectedApp.cover_letter}</p>
                  </div>
                )}

                {/* Score Breakdown */}
                {selectedApp.ai_score != null && selectedApp.ai_score > 0 && (
                  <div className="rounded-xl border border-border bg-secondary/30 p-4">
                    <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <BarChart3 className="h-4 w-4" /> Score de Aderência
                    </h3>
                    <div className="mb-3 flex items-center gap-3">
                      {(() => {
                        const badge = getScoreBadge(selectedApp.ai_score!);
                        return (
                          <>
                            <span className="text-3xl font-bold text-foreground">{selectedApp.ai_score}%</span>
                            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.className}`}>
                              {badge.label}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                    {selectedApp.ai_analysis && (selectedApp.ai_analysis as any).type === "skill_score" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-background p-2.5">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Técnico</p>
                          <p className="text-lg font-bold text-foreground">{(selectedApp.ai_analysis as any).score_tecnico ?? 0}%</p>
                        </div>
                        <div className="rounded-lg bg-background p-2.5">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Comportamental</p>
                          <p className="text-lg font-bold text-foreground">{(selectedApp.ai_analysis as any).score_comportamental ?? 0}%</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Skill Responses from Application */}
                {selectedApp.skill_responses && selectedApp.skill_responses.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Autoavaliação de Habilidades</p>
                    <div className="space-y-1.5">
                      {selectedApp.skill_responses.map((sr, i) => {
                        const levelLabels: Record<string, string> = {
                          nenhum: "Sem conhecimento",
                          iniciante: "Iniciante",
                          intermediario: "Intermediário",
                          avancado: "Avançado",
                          baixo: "Baixo",
                          medio: "Médio",
                          alto: "Alto",
                          muito_alto: "Muito alto",
                        };
                        const levelColors: Record<string, string> = {
                          nenhum: "text-muted-foreground",
                          baixo: "text-muted-foreground",
                          iniciante: "text-[hsl(38,92%,50%)]",
                          medio: "text-[hsl(38,92%,50%)]",
                          intermediario: "text-primary",
                          alto: "text-primary",
                          avancado: "text-[hsl(142,71%,45%)]",
                          muito_alto: "text-[hsl(142,71%,45%)]",
                        };
                        return (
                          <div key={i} className="flex items-center justify-between rounded-md bg-secondary px-3 py-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-foreground">{sr.skill_name}</span>
                              {sr.skill_type && (
                                <span className="rounded bg-background px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
                                  {sr.skill_type === "behavioral" ? "Comp." : "Téc."}
                                </span>
                              )}
                            </div>
                            <span className={`text-sm font-semibold ${levelColors[sr.skill_level] || "text-foreground"}`}>
                              {levelLabels[sr.skill_level] || sr.skill_level}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedApp.skills.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Habilidades da Vaga</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedApp.skills.map((s) => (
                        <Badge key={s} variant="secondary">{s}</Badge>
                      ))}
                    </div>
                  </div>
                )}

              </TabsContent>

              {/* Notes Tab */}
              <TabsContent value="notas" className="space-y-3 pt-2">
                {selectedApp.notes.length > 0 && (
                  <div className="space-y-2">
                    {selectedApp.notes.map((note) => (
                      <div key={note.id} className="rounded-md bg-secondary p-2.5 text-sm text-foreground">
                        {note.content}
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {new Date(note.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </p>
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
              </TabsContent>
            </Tabs>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
      <CustomizePipelineModal
        open={isCustomizeModalOpen}
        onOpenChange={setIsCustomizeModalOpen}
        companyId={companyId || ""}
      />
    </div>
  );
};

export default ATSPipeline;
