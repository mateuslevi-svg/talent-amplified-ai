import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Pencil, Trash2, Eye, EyeOff, Search, ChevronLeft, ChevronRight, Link2, ExternalLink, AlertTriangle, Copy, Archive, ArchiveRestore, Download, ShieldCheck, Clock, Settings2, Trash, Check, RefreshCw, Calendar, Lightbulb } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyJobs, useJobApplicationCounts, useJobHiredCounts } from "@/hooks/useJobs";
import { useCompanyPlan } from "@/hooks/useCompanyPlan";
import { useCompanyId } from "@/hooks/useCompanyId";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import { UpgradeModal } from "@/components/dashboard/UpgradeModal";
import type { Tables } from "@/integrations/supabase/types";
import { LocationSelect } from "@/components/LocationSelect";

import { Constants } from "@/integrations/supabase/types";

type Job = Tables<"jobs">;

const GestaoVagas = () => {
  const { user, isEmpresa } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: jobs = [], isLoading, error: jobsError } = useCompanyJobs();
  const { data: plan } = useCompanyPlan();
  
  // Get company info for the shared link
  const { data: companyId } = useCompanyId();
  const { data: company } = useQuery({
    queryKey: ["company-info", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data: company } = await supabase.from("companies").select("id, name, slug").eq("id", companyId!).single();
      return company;
    }
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [saving, setSaving] = useState(false);
  const [jobToDelete, setJobToDelete] = useState<Job | null>(null);
  const [deleteCandidateCount, setDeleteCandidateCount] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeFeature, setUpgradeFeature] = useState("");

  const [jobToPause, setJobToPause] = useState<Job | null>(null);
  const [pauseActiveCount, setPauseActiveCount] = useState<number | null>(null);
  const [pausing, setPausing] = useState(false);

  // Secure Link state
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [secureLinkDialogOpen, setSecureLinkDialogOpen] = useState(false);
  const [expirationDays, setExpirationDays] = useState("7");
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

  const { data: secureLinks = [], refetch: refetchSecureLinks } = useQuery({
    queryKey: ["secure-job-links", company?.id],
    enabled: !!company?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("public_job_links")
        .select("*")
        .eq("company_id", company.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  const generateSecureLink = async () => {
    if (!company?.id) return;
    setIsGeneratingLink(true);
    try {
      const expiresAt = expirationDays === "never" 
        ? null 
        : new Date(Date.now() + parseInt(expirationDays) * 24 * 60 * 60 * 1000).toISOString();
      
      const { error } = await supabase
        .from("public_job_links")
        .insert({
          company_id: company.id,
          expires_at: expiresAt,
          created_by: user?.id
        });
      
      if (error) throw error;
      toast.success("Link seguro gerado com sucesso!");
      refetchSecureLinks();
    } catch (err: any) {
      toast.error("Erro ao gerar link: " + err.message);
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const toggleLinkStatus = async (linkId: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from("public_job_links")
        .update({ is_active: !currentStatus })
        .eq("id", linkId);
      if (error) throw error;
      refetchSecureLinks();
      toast.success(currentStatus ? "Link desativado" : "Link reativado");
    } catch (err: any) {
      toast.error("Erro ao atualizar link");
    }
  };

  const deleteLink = async (linkId: string) => {
    try {
      const { error } = await supabase
        .from("public_job_links")
        .delete()
        .eq("id", linkId);
      if (error) throw error;
      refetchSecureLinks();
      toast.success("Link excluído");
    } catch (err: any) {
      toast.error("Erro ao excluir link");
    }
  };

  const renewLink = async (linkId: string) => {
    try {
      const expiresAt = expirationDays === "never" 
        ? null 
        : new Date(Date.now() + parseInt(expirationDays) * 24 * 60 * 60 * 1000).toISOString();
      
      const { error } = await supabase
        .from("public_job_links")
        .update({ 
          expires_at: expiresAt,
          is_active: true,
          updated_at: new Date().toISOString()
        } as any)
        .eq("id", linkId);
      
      if (error) throw error;
      refetchSecureLinks();
      toast.success("Link renovado com sucesso!");
    } catch (err: any) {
      toast.error("Erro ao renovar link");
    }
  };

  const regenerateToken = async (linkId: string) => {
    try {
      // Generate a new random 16-byte hex string (32 chars)
      const newToken = Array.from(crypto.getRandomValues(new Uint8Array(16)))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');

      const { error } = await supabase
        .from("public_job_links")
        .update({ 
          token: newToken,
          updated_at: new Date().toISOString()
        } as any)
        .eq("id", linkId);
      
      if (error) throw error;
      refetchSecureLinks();
      toast.success("Token regenerado! O link antigo parou de funcionar.");
    } catch (err: any) {
      toast.error("Erro ao regenerar token");
    }
  };

  // Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("todos");
  const [filterArea, setFilterArea] = useState<string>("todas");
  const [filterContract, setFilterContract] = useState<string>("todos");
  const [filterJobType, setFilterJobType] = useState<string>("todos");
  const [sortBy, setSortBy] = useState<string>("created_desc");
  const [activeTab, setActiveTab] = useState<"ativas" | "arquivadas">("ativas");
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  // Application counts per job
  const jobIds = jobs.map((j) => j.id);
  const { data: applicationCounts = {} } = useJobApplicationCounts(jobIds);
  const archivedJobIds = jobs.filter((j) => j.status === "fechada").map((j) => j.id);
  const { data: hiredCounts = {} } = useJobHiredCounts(archivedJobIds);

  // Split jobs by tab (archived = status 'fechada')
  const archivedJobs = jobs.filter((j) => j.status === "fechada");
  const activeTabJobs = jobs.filter((j) => j.status !== "fechada");
  const tabJobs = activeTab === "arquivadas" ? archivedJobs : activeTabJobs;

  // Derived filter options (scoped to current tab)
  const areas = [...new Set(tabJobs.map(j => j.area).filter(Boolean))] as string[];

  const filteredJobs = tabJobs.filter((job) => {
    const matchesSearch = !searchQuery ||
      job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.area || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.location || "").toLowerCase().includes(searchQuery.toLowerCase());
    // Status filter only applies to "ativas" tab
    const matchesStatus = activeTab === "arquivadas" || filterStatus === "todos" || job.status === filterStatus;
    const matchesArea = filterArea === "todas" || job.area === filterArea;
    const matchesContract = filterContract === "todos" || job.contract_type === filterContract;
    const matchesJobType = filterJobType === "todos" || (job as any).job_type === filterJobType;
    return matchesSearch && matchesStatus && matchesArea && matchesContract && matchesJobType;
  });

  const sortedJobs = [...filteredJobs].sort((a, b) => {
    switch (sortBy) {
      case "created_asc":
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      case "applications_desc":
        return (applicationCounts[b.id] || 0) - (applicationCounts[a.id] || 0);
      case "applications_asc":
        return (applicationCounts[a.id] || 0) - (applicationCounts[b.id] || 0);
      case "created_desc":
      default:
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
  });

  const totalPages = Math.max(1, Math.ceil(sortedJobs.length / ITEMS_PER_PAGE));
  const paginatedJobs = sortedJobs.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  // Reset page when filters change
  const handleFilterChange = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setCurrentPage(1);
  };

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [area, setArea] = useState("");
  const [location, setLocation] = useState("");
  const [isRemote, setIsRemote] = useState(false);
  const [contractType, setContractType] = useState<string>("");
  const [experienceLevel, setExperienceLevel] = useState<string>("");
  const [salaryMin, setSalaryMin] = useState("");
  const [salaryMax, setSalaryMax] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [requirementsText, setRequirementsText] = useState("");
  const [responsibilitiesText, setResponsibilitiesText] = useState("");
  const [jobType, setJobType] = useState("aberta");
  const [requiresBehavioralAssessment, setRequiresBehavioralAssessment] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const { data: hasPublishedBehavioralVersion = false } = useQuery({
    queryKey: ["behavioral-version-published"],
    queryFn: async () => {
      const { count } = await (supabase.from("behavioral_instrument_versions" as any) as any)
        .select("id", { count: "exact", head: true })
        .eq("status", "published");
      return (count || 0) > 0;
    },
  });

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = "Título é obrigatório";
    else if (title.trim().length < 3) errors.title = "Título deve ter pelo menos 3 caracteres";
    else if (title.trim().length > 120) errors.title = "Título deve ter no máximo 120 caracteres";

    if (description && description.trim().length > 5000)
      errors.description = "Descrição deve ter no máximo 5000 caracteres";

    if (!contractType) errors.contractType = "Selecione o tipo de contrato";
    if (!experienceLevel) errors.experienceLevel = "Selecione o nível";
    if (!isRemote && !location.trim())
      errors.location = "Informe a localização ou marque como remota";

    const min = salaryMin ? Number(salaryMin) : null;
    const max = salaryMax ? Number(salaryMax) : null;
    if (salaryMin && (Number.isNaN(min as number) || (min as number) < 0))
      errors.salaryMin = "Salário mínimo inválido";
    if (salaryMax && (Number.isNaN(max as number) || (max as number) < 0))
      errors.salaryMax = "Salário máximo inválido";
    if (min !== null && max !== null && !errors.salaryMin && !errors.salaryMax && max < min)
      errors.salaryMax = "Salário máximo deve ser maior ou igual ao mínimo";

    setFormErrors(errors);
    return errors;
  };

  // Auth guard handled by ProtectedRoute in App.tsx

  // Plan limits
  const activeJobsCount = jobs.filter(j => j.status !== "fechada").length;
  const jobLimitReached = plan ? activeJobsCount >= plan.max_jobs : false;
  const aiLimitReached = plan ? plan.ai_analyses_used >= plan.max_ai_analyses_per_month : false;

  const openCreateDialog = () => {
    if (jobLimitReached) {
      setUpgradeFeature("Vagas Ativas");
      setShowUpgradeModal(true);
      return;
    }
    setEditingJob(null);
    setTitle(""); setDescription(""); setArea(""); setLocation("");
    setIsRemote(false); setContractType(""); setExperienceLevel("");
    setSalaryMin(""); setSalaryMax(""); setSkillsText("");
    setRequirementsText(""); setResponsibilitiesText("");
    setJobType("aberta");
    setRequiresBehavioralAssessment(false);
    setFormErrors({});
    setDialogOpen(true);
  };


  const openEditDialog = (job: Job) => {
    setEditingJob(job);
    setTitle(job.title);
    setDescription(job.description || "");
    setArea(job.area || "");
    setLocation(job.location || "");
    setIsRemote(job.is_remote || false);
    setContractType(job.contract_type || "");
    setExperienceLevel(job.experience_level || "");
    setSalaryMin(job.salary_min?.toString() || "");
    setSalaryMax(job.salary_max?.toString() || "");
    setSkillsText(job.skills?.join(", ") || "");
    setRequirementsText(job.requirements?.join("\n") || "");
    setResponsibilitiesText(job.responsibilities?.join("\n") || "");
    setJobType((job as any).job_type || "aberta");
    setRequiresBehavioralAssessment(!!(job as any).requires_behavioral_assessment);
    setFormErrors({});
    setDialogOpen(true);
  };

  const openDuplicateDialog = (job: Job) => {
    if (jobLimitReached) {
      setUpgradeFeature("Vagas Ativas");
      setShowUpgradeModal(true);
      return;
    }

    setEditingJob(null); // Treat as new job
    setTitle(`${job.title} (cópia)`);
    setDescription(job.description || "");
    setArea(job.area || "");
    setLocation(job.location || "");
    setIsRemote(job.is_remote || false);
    setContractType(job.contract_type || "");
    setExperienceLevel(job.experience_level || "");
    setSalaryMin(job.salary_min?.toString() || "");
    setSalaryMax(job.salary_max?.toString() || "");
    setSkillsText(job.skills?.join(", ") || "");
    setRequirementsText(job.requirements?.join("\n") || "");
    setResponsibilitiesText(job.responsibilities?.join("\n") || "");
    setJobType((job as any).job_type || "aberta");
    setRequiresBehavioralAssessment(!!(job as any).requires_behavioral_assessment && hasPublishedBehavioralVersion);
    setFormErrors({});
    setDialogOpen(true);
    toast.info("Vaga duplicada como rascunho. Revise e salve.");
  };

  const handleSave = async () => {
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      toast.error("Corrija os campos destacados antes de continuar");
      return;
    }
    setSaving(true);

    try {
      if (!companyId) {
        toast.error("Seu perfil não está vinculado a uma empresa.");
        setSaving(false);
        return;
      }

      const jobData = {
        title: title.trim(),
        description: description.trim() || null,
        area: area.trim() || null,
        location: location.trim() || null,
        is_remote: isRemote,
        contract_type: (contractType || null) as any,
        experience_level: (experienceLevel || null) as any,
        salary_min: salaryMin ? Number(salaryMin) : null,
        salary_max: salaryMax ? Number(salaryMax) : null,
        skills: skillsText ? skillsText.split(",").map(s => s.trim()).filter(Boolean) : null,
        requirements: requirementsText ? requirementsText.split("\n").map(s => s.trim()).filter(Boolean) : null,
        responsibilities: responsibilitiesText ? responsibilitiesText.split("\n").map(s => s.trim()).filter(Boolean) : null,
        job_type: jobType,
        requires_behavioral_assessment: requiresBehavioralAssessment && hasPublishedBehavioralVersion,
      };

      if (editingJob) {
        const { error } = await supabase
          .from("jobs")
          .update({ ...jobData, updated_at: new Date().toISOString() })
          .eq("id", editingJob.id);
        if (error) throw error;
        toast.success("Vaga atualizada!");
      } else {
        const { error } = await supabase
          .from("jobs")
          .insert({
            ...jobData,
            company_id: companyId,
            created_by: user!.id,
            status: "rascunho",
          });
        if (error) throw error;
        toast.success("Vaga criada!");
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["company-jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["published-jobs"] }),
      ]);
    } catch (err: any) {
      toast.error(err.message || "Erro ao salvar vaga");
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (job: Job) => {
    // Pausing a published job requires confirmation
    if (job.status === "publicada") {
      setJobToPause(job);
      setPauseActiveCount(null);
      const { count, error } = await supabase
        .from("applications")
        .select("id", { count: "exact", head: true })
        .eq("job_id", job.id)
        .not("stage", "in", "(reprovado,contratado)");
      setPauseActiveCount(error ? 0 : count ?? 0);
      return;
    }
    // Publishing (from rascunho/pausada) — direct action
    const { error } = await supabase
      .from("jobs")
      .update({
        status: "publicada",
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    if (error) { toast.error("Erro ao publicar vaga"); return; }
    toast.success("Vaga publicada!");
    queryClient.invalidateQueries({ queryKey: ["company-jobs"] });
    queryClient.invalidateQueries({ queryKey: ["published-jobs"] });
  };

  const confirmPauseJob = async () => {
    if (!jobToPause) return;
    setPausing(true);
    const { error } = await supabase
      .from("jobs")
      .update({ status: "pausada", updated_at: new Date().toISOString() })
      .eq("id", jobToPause.id);
    setPausing(false);
    if (error) { toast.error("Erro ao pausar vaga"); return; }
    toast.success("Vaga pausada. Candidaturas em andamento foram preservadas.");
    setJobToPause(null);
    setPauseActiveCount(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["company-jobs"] }),
      queryClient.invalidateQueries({ queryKey: ["published-jobs"] }),
    ]);
  };

  const archiveJob = async (job: Job) => {
    const { error } = await supabase
      .from("jobs")
      .update({
        status: "fechada",
        closed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    if (error) { toast.error("Erro ao arquivar vaga"); return; }
    toast.success("Vaga arquivada. Histórico de candidaturas preservado.");
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["company-jobs"] }),
      queryClient.invalidateQueries({ queryKey: ["published-jobs"] }),
    ]);
  };

  const unarchiveJob = async (job: Job) => {
    const { error } = await supabase
      .from("jobs")
      .update({
        status: "pausada",
        closed_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    if (error) { toast.error("Erro ao desarquivar vaga"); return; }
    toast.success("Vaga desarquivada como Pausada. Republique quando desejar.");
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["company-jobs"] }),
      queryClient.invalidateQueries({ queryKey: ["published-jobs"] }),
    ]);
  };

  const requestDeleteJob = async (job: Job) => {
    setJobToDelete(job);
    setDeleteCandidateCount(null);
    const { count, error } = await supabase
      .from("applications")
      .select("id", { count: "exact", head: true })
      .eq("job_id", job.id);
    if (error) {
      setDeleteCandidateCount(0);
    } else {
      setDeleteCandidateCount(count ?? 0);
    }
  };

  const confirmDeleteJob = async () => {
    if (!jobToDelete) return;
    setDeleting(true);
    const { error, count } = await supabase
      .from("jobs")
      .delete({ count: "exact" })
      .eq("id", jobToDelete.id);
    setDeleting(false);
    if (error) { toast.error("Erro ao excluir: " + error.message); return; }
    if (count === 0) { toast.error("Não foi possível excluir a vaga. Verifique suas permissões."); return; }
    toast.success("Vaga excluída");
    setJobToDelete(null);
    setDeleteCandidateCount(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["company-jobs"] }),
      queryClient.invalidateQueries({ queryKey: ["published-jobs"] }),
    ]);
  };

  const statusLabel: Record<string, string> = {
    rascunho: "Rascunho",
    publicada: "Publicada",
    pausada: "Pausada",
    fechada: "Fechada",
  };

  const exportCsv = () => {
    if (sortedJobs.length === 0) {
      toast.error("Nenhuma vaga para exportar com os filtros atuais");
      return;
    }
    const escape = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const headers = ["Título", "Status", "Área", "Contrato", "Candidaturas", "Data de criação"];
    const rows = sortedJobs.map((j) => [
      j.title,
      statusLabel[j.status] ?? j.status,
      j.area ?? "",
      j.contract_type ?? "",
      applicationCounts[j.id] ?? 0,
      new Date(j.created_at).toLocaleDateString("pt-BR"),
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escape).join(",")).join("\n");
    // BOM for Excel UTF-8
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `vagas-${date}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`${sortedJobs.length} vaga${sortedJobs.length === 1 ? "" : "s"} exportada${sortedJobs.length === 1 ? "" : "s"}`);
  };

  const statusVariant = (s: string) => {
    if (s === "publicada") return "default" as const;
    if (s === "pausada") return "secondary" as const;
    return "outline" as const;
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <main className="container py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground text-center sm:text-left">Gestão de Vagas</h1>
            <p className="text-sm text-muted-foreground text-center sm:text-left">{jobs.length} vagas cadastradas</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-end">
            {company && (
              <Button
                variant="outline"
                className="border-primary/20 text-primary hover:bg-primary/5"
                onClick={() => setSecureLinkDialogOpen(true)}
              >
                <ShieldCheck className="mr-2 h-4 w-4" />
                Link de Vagas
              </Button>
            )}
            <Button variant="outline" onClick={exportCsv} disabled={sortedJobs.length === 0}>
              <Download className="mr-2 h-4 w-4" />
              Exportar
            </Button>
            <Button onClick={openCreateDialog} disabled={jobLimitReached}>
              <Plus className="mr-2 h-4 w-4" />
              Nova Vaga
            </Button>
          </div>
        </div>

        {/* Plan limits banner */}
        {plan && (jobLimitReached || aiLimitReached) && (
          <div className="mb-5 flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/30">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm">
              {jobLimitReached && (
                <p className="text-amber-800 dark:text-amber-200">
                  <strong>Limite de vagas atingido:</strong> {activeJobsCount}/{plan.max_jobs >= 9999 ? "∞" : plan.max_jobs} vagas ativas (plano {plan.plan_name}).
                </p>
              )}
              {aiLimitReached && (
                <p className="text-amber-800 dark:text-amber-200">
                  <strong>Limite de análises IA atingido:</strong> {plan.ai_analyses_used}/{plan.max_ai_analyses_per_month >= 9999 ? "∞" : plan.max_ai_analyses_per_month} este mês.
                </p>
              )}
            </div>
          </div>
        )}

        {plan && !jobLimitReached && !aiLimitReached && (
          <div className="mb-5 flex items-center gap-4 text-xs text-muted-foreground">
            <span>Vagas ativas: {activeJobsCount}/{plan.max_jobs >= 9999 ? "∞" : plan.max_jobs}</span>
            <span>·</span>
            <span>Análises IA: {plan.ai_analyses_used}/{plan.max_ai_analyses_per_month >= 9999 ? "∞" : plan.max_ai_analyses_per_month}</span>

            <span>·</span>
            <span className="capitalize">Plano {plan.plan_name}</span>
          </div>
        )}

        {/* Tabs: Ativas / Arquivadas */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => { setActiveTab(v as "ativas" | "arquivadas"); setCurrentPage(1); }}
          className="mb-5"
        >
          <TabsList>
            <TabsTrigger value="ativas">
              Ativas <span className="ml-2 text-xs text-muted-foreground">({activeTabJobs.length})</span>
            </TabsTrigger>
            <TabsTrigger value="arquivadas">
              <Archive className="mr-1.5 h-3.5 w-3.5" />
              Arquivadas <span className="ml-2 text-xs text-muted-foreground">({archivedJobs.length})</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Archived metrics panel */}
        {activeTab === "arquivadas" && archivedJobs.length > 0 && (() => {
          const totalApps = archivedJobs.reduce((sum, j) => sum + (applicationCounts[j.id] ?? 0), 0);
          const avgApps = archivedJobs.length > 0 ? totalApps / archivedJobs.length : 0;
          const withCandidates = archivedJobs.filter((j) => (applicationCounts[j.id] ?? 0) > 0).length;
          const totalHired = archivedJobs.reduce((sum, j) => sum + (hiredCounts[j.id] ?? 0), 0);
          const jobsWithHire = archivedJobs.filter((j) => (hiredCounts[j.id] ?? 0) > 0).length;
          const conversionRate = totalApps > 0 ? (totalHired / totalApps) * 100 : 0;
          const closedDates = archivedJobs.map((j) => j.closed_at ? new Date(j.closed_at).getTime() : null).filter((t): t is number => t !== null);
          const lastClosed = closedDates.length > 0 ? new Date(Math.max(...closedDates)) : null;
          // Tempo médio entre criação e arquivamento (em dias)
          const durations = archivedJobs
            .map((j) => {
              if (!j.closed_at) return null;
              const created = new Date(j.created_at).getTime();
              const closed = new Date(j.closed_at).getTime();
              const diffDays = (closed - created) / (1000 * 60 * 60 * 24);
              return diffDays >= 0 ? diffDays : null;
            })
            .filter((d): d is number => d !== null);
          const avgDuration = durations.length > 0
            ? durations.reduce((a, b) => a + b, 0) / durations.length
            : null;
          return (
            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Vagas arquivadas</p>
                <p className="mt-1 font-heading text-2xl font-bold text-foreground">{archivedJobs.length}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Total candidaturas</p>
                <p className="mt-1 font-heading text-2xl font-bold text-foreground">{totalApps}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Média {avgApps.toFixed(1)}/vaga · {withCandidates} com candidatos</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Contratados</p>
                <p className="mt-1 font-heading text-2xl font-bold text-foreground">{totalHired}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{jobsWithHire} vaga{jobsWithHire === 1 ? "" : "s"} com contratação</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Tempo médio</p>
                <p className="mt-1 font-heading text-2xl font-bold text-foreground">
                  {avgDuration !== null ? `${avgDuration.toFixed(0)}d` : "—"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Criação → arquivamento · Conv. {conversionRate.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Último arquivamento</p>
                <p className="mt-1 font-heading text-base font-semibold text-foreground">
                  {lastClosed ? lastClosed.toLocaleDateString("pt-BR") : "—"}
                </p>
              </div>
            </div>
          );
        })()}

        {/* Filters */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              placeholder="Buscar por título, área ou localização..."
              className="pl-9"
            />
          </div>
          {activeTab === "ativas" && (
            <Select value={filterStatus} onValueChange={handleFilterChange(setFilterStatus)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                <SelectItem value="rascunho">Rascunho</SelectItem>
                <SelectItem value="publicada">Publicada</SelectItem>
                <SelectItem value="pausada">Pausada</SelectItem>
              </SelectContent>
            </Select>
          )}
          {areas.length > 0 && (
            <Select value={filterArea} onValueChange={handleFilterChange(setFilterArea)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Área" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as áreas</SelectItem>
                {areas.map((a) => (
                  <SelectItem key={a} value={a}>{a}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={filterContract} onValueChange={handleFilterChange(setFilterContract)}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Contrato" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos contratos</SelectItem>
              {Constants.public.Enums.contract_type.map((t) => (
                <SelectItem key={t} value={t}>{t}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterJobType} onValueChange={handleFilterChange(setFilterJobType)}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              <SelectItem value="aberta">Em Aberto</SelectItem>
              <SelectItem value="banco_talentos">Banco de Talentos</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={(v) => { setSortBy(v); setCurrentPage(1); }}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="Ordenar por" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="created_desc">Mais recentes</SelectItem>
              <SelectItem value="created_asc">Mais antigas</SelectItem>
              <SelectItem value="applications_desc">Mais candidaturas</SelectItem>
              <SelectItem value="applications_asc">Menos candidaturas</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : filteredJobs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-16 text-center">
            <p className="font-heading text-base font-medium text-muted-foreground">
              {activeTab === "arquivadas"
                ? (archivedJobs.length === 0 ? "Nenhuma vaga arquivada" : "Nenhuma vaga arquivada com esses filtros")
                : (activeTabJobs.length === 0 ? "Nenhuma vaga ativa" : "Nenhuma vaga encontrada com esses filtros")}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {activeTab === "arquivadas"
                ? "Vagas arquivadas preservam o histórico de candidaturas."
                : (activeTabJobs.length === 0 ? "Crie sua primeira vaga clicando no botão acima." : "Tente ajustar os filtros.")}
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {paginatedJobs.map((job, i) => (
                <motion.div
                  key={job.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-card"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-heading text-base font-semibold text-foreground">{job.title}</h3>
                      <Badge variant={statusVariant(job.status)}>{statusLabel[job.status]}</Badge>
                      <Badge variant={(job as any).job_type === "banco_talentos" ? "secondary" : "outline"} className={(job as any).job_type === "banco_talentos" ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-emerald-100 text-emerald-800 border-emerald-200"}>
                        {(job as any).job_type === "banco_talentos" ? "Banco de Talentos" : "Em Aberto"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {job.area && `${job.area} · `}{job.location || "Sem localização"}{job.is_remote ? " · Remoto" : ""}
                      {" · "}
                      <span className="font-medium text-foreground">
                        {applicationCounts[job.id] ?? 0} candidatura{(applicationCounts[job.id] ?? 0) === 1 ? "" : "s"}
                      </span>
                      {" · Criada em "}
                      {new Date(job.created_at).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => window.open(`/vaga/${job.slug || job.id}`, "_blank")}
                      title="Visualizar vaga"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        const url = `${window.location.origin}/vaga/${job.slug || job.id}`;
                        navigator.clipboard.writeText(url);
                        toast.success("Link copiado!");
                      }}
                      title="Copiar link da vaga"
                    >
                      <Link2 className="h-4 w-4" />
                    </Button>
                    {job.status === "publicada" ? (
                      <Button variant="ghost" size="icon" onClick={() => togglePublish(job)} title="Pausar vaga">
                        <EyeOff className="h-4 w-4" />
                      </Button>
                    ) : job.status !== "fechada" ? (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => togglePublish(job)}
                        title="Publicar vaga"
                        className="h-8 gap-1.5 px-2.5"
                      >
                        <Eye className="h-4 w-4" />
                        <span className="text-xs font-medium">Publicar</span>
                      </Button>
                    ) : null}
                    <Button variant="ghost" size="icon" onClick={() => openEditDialog(job)} title="Editar">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => openDuplicateDialog(job)} title="Duplicar vaga">
                      <Copy className="h-4 w-4" />
                    </Button>
                    {job.status === "fechada" ? (
                      <Button variant="ghost" size="icon" onClick={() => unarchiveJob(job)} title="Desarquivar vaga">
                        <ArchiveRestore className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button variant="ghost" size="icon" onClick={() => archiveJob(job)} title="Arquivar vaga (preserva candidaturas)">
                        <Archive className="h-4 w-4" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => requestDeleteJob(job)} title="Excluir">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </motion.div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Mostrando {(currentPage - 1) * ITEMS_PER_PAGE + 1}–{Math.min(currentPage * ITEMS_PER_PAGE, filteredJobs.length)} de {filteredJobs.length}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    Anterior
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    {currentPage} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                  >
                    Próxima
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingJob ? "Editar Vaga" : "Nova Vaga"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Título *</Label>
                <span className={`text-xs ${title.length > 120 ? "text-destructive" : "text-muted-foreground"}`}>
                  {title.length}/120
                </span>
              </div>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, 120))}
                maxLength={120}
                placeholder="Ex: Desenvolvedor Full Stack"
                aria-invalid={!!formErrors.title}
                className={formErrors.title ? "border-destructive focus-visible:ring-destructive" : ""}
              />
              {formErrors.title && <p className="text-xs text-destructive">{formErrors.title}</p>}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Descrição</Label>
                <span className={`text-xs ${description.length > 5000 ? "text-destructive" : "text-muted-foreground"}`}>
                  {description.length}/5000
                </span>
              </div>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 5000))}
                maxLength={5000}
                rows={4}
                placeholder="Descreva a vaga..."
                aria-invalid={!!formErrors.description}
                className={formErrors.description ? "border-destructive focus-visible:ring-destructive" : ""}
              />
              {formErrors.description && <p className="text-xs text-destructive">{formErrors.description}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Área</Label>
                <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Tecnologia, Marketing..." />
              </div>
              <div className="space-y-2">
                <Label>Localização {!isRemote && <span className="text-destructive">*</span>}</Label>
                <LocationSelect
                  value={location}
                  onChange={setLocation}
                  disabled={isRemote}
                  invalid={!!formErrors.location}
                />
                {formErrors.location && <p className="text-xs text-destructive">{formErrors.location}</p>}
              </div>
              <div className="space-y-2">
                <Label>Tipo de Contrato *</Label>
                <Select value={contractType} onValueChange={setContractType}>
                  <SelectTrigger
                    aria-invalid={!!formErrors.contractType}
                    className={formErrors.contractType ? "border-destructive focus:ring-destructive" : ""}
                  >
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {Constants.public.Enums.contract_type.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formErrors.contractType && <p className="text-xs text-destructive">{formErrors.contractType}</p>}
              </div>
              <div className="space-y-2">
                <Label>Nível *</Label>
                <Select value={experienceLevel} onValueChange={setExperienceLevel}>
                  <SelectTrigger
                    aria-invalid={!!formErrors.experienceLevel}
                    className={formErrors.experienceLevel ? "border-destructive focus:ring-destructive" : ""}
                  >
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {Constants.public.Enums.experience_level.map((l) => (
                      <SelectItem key={l} value={l}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formErrors.experienceLevel && <p className="text-xs text-destructive">{formErrors.experienceLevel}</p>}
              </div>
              <div className="space-y-2">
                <Label>Salário Mínimo (R$)</Label>
                <Input
                  type="number"
                  min="0"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  aria-invalid={!!formErrors.salaryMin}
                  className={formErrors.salaryMin ? "border-destructive focus-visible:ring-destructive" : ""}
                />
                {formErrors.salaryMin && <p className="text-xs text-destructive">{formErrors.salaryMin}</p>}
              </div>
              <div className="space-y-2">
                <Label>Salário Máximo (R$)</Label>
                <Input
                  type="number"
                  min="0"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                  aria-invalid={!!formErrors.salaryMax}
                  className={formErrors.salaryMax ? "border-destructive focus-visible:ring-destructive" : ""}
                />
                {formErrors.salaryMax && <p className="text-xs text-destructive">{formErrors.salaryMax}</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Tipo da Vaga</Label>
              <Select value={jobType} onValueChange={setJobType}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="aberta">Em Aberto</SelectItem>
                  <SelectItem value="banco_talentos">Banco de Talentos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isRemote} onChange={(e) => setIsRemote(e.target.checked)} className="rounded" />
              Vaga remota
            </label>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="requires-behavioral">Solicitar avaliação comportamental</Label>
                  <p className="text-xs text-muted-foreground">
                    Candidatos responderão um questionário próprio (inspirado em DISC, em desenvolvimento) após o questionário da vaga. O RH verá o resultado na ficha da candidatura.
                  </p>
                </div>
                <Switch
                  id="requires-behavioral"
                  checked={requiresBehavioralAssessment}
                  onCheckedChange={setRequiresBehavioralAssessment}
                  disabled={!hasPublishedBehavioralVersion}
                />
              </div>
              {!hasPublishedBehavioralVersion && (
                <p className="flex items-center gap-1 text-xs text-amber-600">
                  <AlertTriangle className="h-3 w-3" />
                  Nenhuma versão do instrumento foi publicada ainda. Fale com a administração da plataforma.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Habilidades (separadas por vírgula)</Label>
              <Input value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="React, Node.js, TypeScript" />
            </div>
            <div className="space-y-2">
              <Label>Requisitos (um por linha)</Label>
              <Textarea value={requirementsText} onChange={(e) => setRequirementsText(e.target.value)} rows={3} placeholder="5+ anos de experiência..." />
            </div>
            <div className="space-y-2">
              <Label>Responsabilidades (uma por linha)</Label>
              <Textarea value={responsibilitiesText} onChange={(e) => setResponsibilitiesText(e.target.value)} rows={3} placeholder="Desenvolver e manter aplicações..." />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? "Salvando..." : editingJob ? "Salvar Alterações" : "Criar Vaga"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pause confirmation dialog */}
      <AlertDialog
        open={!!jobToPause}
        onOpenChange={(open) => {
          if (!open && !pausing) {
            setJobToPause(null);
            setPauseActiveCount(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Pausar vaga?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  A vaga <strong className="text-foreground">"{jobToPause?.title}"</strong> deixará de aparecer no portal público e não receberá novas candidaturas até ser republicada.
                </p>
                {pauseActiveCount === null ? (
                  <p className="text-sm text-muted-foreground">Verificando candidaturas em andamento...</p>
                ) : pauseActiveCount > 0 ? (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/30">
                    <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4" /> {pauseActiveCount} candidatura{pauseActiveCount === 1 ? "" : "s"} em andamento
                    </p>
                    <p className="mt-1 text-amber-700 dark:text-amber-300">
                      Candidatos ativos no pipeline (fora de Reprovado e Contratado) continuarão visíveis e podem ser movidos normalmente. Apenas a recepção de novas candidaturas será interrompida.
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhuma candidatura em andamento. A pausa não afeta candidatos ativos.</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pausing}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmPauseJob(); }}
              disabled={pausing || pauseActiveCount === null}
            >
              {pausing ? "Pausando..." : "Pausar vaga"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Secure Link Management Dialog */}
      <Dialog open={secureLinkDialogOpen} onOpenChange={setSecureLinkDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Links de Vagas Seguros
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
              <h4 className="flex items-center gap-2 font-semibold text-primary">
                <Plus className="h-4 w-4" />
                Gerar novo link seguro
              </h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Links seguros usam tokens únicos e podem ter data de expiração para maior segurança.
              </p>
              
              <div className="mt-4 flex flex-wrap items-end gap-4">
                <div className="flex-1 space-y-2 min-w-[200px]">
                  <Label>Expiração</Label>
                  <Select value={expirationDays} onValueChange={setExpirationDays}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">24 horas</SelectItem>
                      <SelectItem value="7">7 dias</SelectItem>
                      <SelectItem value="30">30 dias</SelectItem>
                      <SelectItem value="90">90 dias</SelectItem>
                      <SelectItem value="never">Nunca expira</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={generateSecureLink} disabled={isGeneratingLink} className="w-full sm:w-auto">
                  {isGeneratingLink ? "Gerando..." : "Gerar Link"}
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-semibold text-foreground flex items-center gap-2">
                <Settings2 className="h-4 w-4" />
                Links Gerados
              </h4>
              
              <div className="max-h-[300px] overflow-y-auto pr-2 space-y-3">
                {secureLinks.length === 0 ? (
                  <p className="text-center py-8 text-sm text-muted-foreground border border-dashed rounded-lg">
                    Nenhum link seguro gerado ainda.
                  </p>
                ) : (
                  secureLinks.map((link) => {
                    const isExpired = link.expires_at && new Date(link.expires_at) < new Date();
                    const url = `${window.location.origin}/?token=${link.token}`;
                    
                    return (
                      <div 
                        key={link.id} 
                        className={`flex flex-col gap-3 rounded-lg border p-3 transition-all duration-300 ${
                          !link.is_active || isExpired 
                            ? "bg-muted/50 border-muted opacity-70" 
                            : "bg-card border-border hover:border-primary/30 shadow-sm"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant={link.is_active && !isExpired ? "default" : "secondary"}>
                              {link.is_active && !isExpired ? "Ativo" : isExpired ? "Expirado" : "Inativo"}
                            </Badge>
                            {link.expires_at && (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className={`flex items-center gap-1 text-[11px] cursor-help ${isExpired ? "text-destructive font-semibold" : "text-muted-foreground"}`}>
                                      <Clock className="h-3 w-3" />
                                      {isExpired ? "Expirado em: " : "Expira em: "} 
                                      {new Date(link.expires_at).toLocaleDateString("pt-BR")}
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>{isExpired ? "Este link não pode mais ser usado" : "Após esta data o link será desativado automaticamente"}</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={`h-8 w-8 transition-all ${copiedLinkId === link.id ? "text-emerald-500 bg-emerald-50" : "text-muted-foreground hover:text-primary"}`}
                                    onClick={() => {
                                      if (!link.is_active) {
                                        toast.warning("Atenção: Este link está desativado e não funcionará para os candidatos.");
                                      } else if (isExpired) {
                                        toast.warning("Atenção: Este link já expirou e não exibirá mais as vagas.");
                                      }
                                      
                                      navigator.clipboard.writeText(url);
                                      setCopiedLinkId(link.id);
                                      toast.success("Link seguro copiado!");
                                      setTimeout(() => setCopiedLinkId(null), 2000);
                                    }}
                                  >
                                    {copiedLinkId === link.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Copiar link com token público</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>

                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-blue-500 hover:bg-blue-50"
                                    onClick={() => renewLink(link.id)}
                                  >
                                    <Calendar className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Renovar expiração ({expirationDays === 'never' ? 'Permanente' : `${expirationDays} dias`})</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>

                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-indigo-500 hover:bg-indigo-50"
                                    onClick={() => {
                                      if (confirm("Ao regenerar o token, o link atual parará de funcionar imediatamente. Deseja continuar?")) {
                                        regenerateToken(link.id);
                                      }
                                    }}
                                  >
                                    <RefreshCw className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Regenerar token (invalida o link atual)</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>

                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className={`h-8 w-8 ${link.is_active ? "text-amber-500 hover:bg-amber-50" : "text-emerald-500 hover:bg-emerald-50"}`}
                                    onClick={() => toggleLinkStatus(link.id, link.is_active)}
                                  >
                                    {link.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>{link.is_active ? "Desativar link" : "Ativar link"}</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>

                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                    onClick={() => deleteLink(link.id)}
                                  >
                                    <Trash className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Excluir permanentemente</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </div>
                        </div>
                        <div className="relative group">
                          <code className="block w-full overflow-hidden text-ellipsis whitespace-nowrap rounded bg-muted px-2 py-1 text-[11px] font-mono text-muted-foreground border">
                            {url}
                          </code>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog */}
      <AlertDialog
        open={!!jobToDelete}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setJobToDelete(null);
            setDeleteCandidateCount(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir vaga?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  Você está prestes a excluir permanentemente a vaga{" "}
                  <strong className="text-foreground">"{jobToDelete?.title}"</strong>.
                </p>
                {deleteCandidateCount === null ? (
                  <p className="text-sm text-muted-foreground">Verificando candidaturas vinculadas...</p>
                ) : deleteCandidateCount > 0 ? (
                  <div className="space-y-2">
                    <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
                      <p className="flex items-center gap-1.5 font-medium text-destructive">
                        <AlertTriangle className="h-4 w-4" /> {deleteCandidateCount} candidatura{deleteCandidateCount === 1 ? "" : "s"} será{deleteCandidateCount === 1 ? "" : "ão"} afetada{deleteCandidateCount === 1 ? "" : "s"}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        Todos os dados de candidatos vinculados a esta vaga serão removidos do pipeline. Esta ação não pode ser desfeita.
                      </p>
                    </div>
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/30">
                      <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-200">
                        <Lightbulb className="h-4 w-4" /> Recomendado: arquive em vez de excluir
                      </p>
                      <p className="mt-1 text-amber-700 dark:text-amber-300">
                        Arquivar muda o status para "Fechada" e preserva o histórico de candidaturas para análise futura.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhuma candidatura vinculada. A exclusão é segura.</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            {deleteCandidateCount !== null && deleteCandidateCount > 0 && (
              <Button
                variant="outline"
                disabled={deleting}
                onClick={async () => {
                  if (!jobToDelete) return;
                  await archiveJob(jobToDelete);
                  setJobToDelete(null);
                  setDeleteCandidateCount(null);
                }}
              >
                <Archive className="mr-2 h-4 w-4" />
                Arquivar
              </Button>
            )}
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmDeleteJob(); }}
              disabled={deleting || deleteCandidateCount === null}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Excluindo..." : "Excluir vaga"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <UpgradeModal 
        isOpen={showUpgradeModal} 
        onClose={() => setShowUpgradeModal(false)} 
        featureName={upgradeFeature}
      />
    </div>
  );
};


export default GestaoVagas;
