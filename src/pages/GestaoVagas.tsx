import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Plus, Pencil, Trash2, Eye, EyeOff, Search, ChevronLeft, ChevronRight, Link2, Share2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyJobs } from "@/hooks/useJobs";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import type { Tables } from "@/integrations/supabase/types";
import { Constants } from "@/integrations/supabase/types";

type Job = Tables<"jobs">;

const GestaoVagas = () => {
  const { user, roles, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: jobs = [], isLoading } = useCompanyJobs();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [saving, setSaving] = useState(false);

  // Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("todos");
  const [filterArea, setFilterArea] = useState<string>("todas");
  const [filterContract, setFilterContract] = useState<string>("todos");
  const [filterJobType, setFilterJobType] = useState<string>("todos");
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  // Derived filter options
  const areas = [...new Set(jobs.map(j => j.area).filter(Boolean))] as string[];

  const filteredJobs = jobs.filter((job) => {
    const matchesSearch = !searchQuery ||
      job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.area || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.location || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === "todos" || job.status === filterStatus;
    const matchesArea = filterArea === "todas" || job.area === filterArea;
    const matchesContract = filterContract === "todos" || job.contract_type === filterContract;
    const matchesJobType = filterJobType === "todos" || (job as any).job_type === filterJobType;
    return matchesSearch && matchesStatus && matchesArea && matchesContract && matchesJobType;
  });

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / ITEMS_PER_PAGE));
  const paginatedJobs = filteredJobs.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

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

  const isEmpresa = roles.includes("empresa") || roles.includes("admin");

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container py-16 text-center">
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isEmpresa) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container py-16 text-center">
          <h1 className="font-heading text-2xl font-bold text-foreground">Acesso Restrito</h1>
          <p className="mt-2 text-muted-foreground">Esta página é exclusiva para empresas.</p>
        </div>
      </div>
    );
  }

  const openCreateDialog = () => {
    setEditingJob(null);
    setTitle(""); setDescription(""); setArea(""); setLocation("");
    setIsRemote(false); setContractType(""); setExperienceLevel("");
    setSalaryMin(""); setSalaryMax(""); setSkillsText("");
    setRequirementsText(""); setResponsibilitiesText("");
    setJobType("aberta");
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
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!title.trim()) { toast.error("Título é obrigatório"); return; }
    setSaving(true);

    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user!.id)
        .single();

      if (!profile?.company_id) {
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
            company_id: profile.company_id,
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
    const newStatus = job.status === "publicada" ? "pausada" : "publicada";
    const { error } = await supabase
      .from("jobs")
      .update({
        status: newStatus,
        published_at: newStatus === "publicada" ? new Date().toISOString() : job.published_at,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    if (error) { toast.error("Erro ao atualizar status"); return; }
    toast.success(newStatus === "publicada" ? "Vaga publicada!" : "Vaga pausada");
    queryClient.invalidateQueries({ queryKey: ["company-jobs"] });
    queryClient.invalidateQueries({ queryKey: ["published-jobs"] });
  };

  const deleteJob = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir esta vaga?")) return;
    const { error, count } = await supabase.from("jobs").delete({ count: "exact" }).eq("id", id);
    if (error) { toast.error("Erro ao excluir: " + error.message); return; }
    if (count === 0) { toast.error("Não foi possível excluir a vaga. Verifique suas permissões."); return; }
    toast.success("Vaga excluída");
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
            <h1 className="font-heading text-2xl font-bold text-foreground">Gestão de Vagas</h1>
            <p className="text-sm text-muted-foreground">{jobs.length} vagas cadastradas</p>
          </div>
          <Button onClick={openCreateDialog}>
            <Plus className="mr-2 h-4 w-4" />
            Nova Vaga
          </Button>
        </div>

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
          <Select value={filterStatus} onValueChange={handleFilterChange(setFilterStatus)}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              <SelectItem value="rascunho">Rascunho</SelectItem>
              <SelectItem value="publicada">Publicada</SelectItem>
              <SelectItem value="pausada">Pausada</SelectItem>
              <SelectItem value="fechada">Fechada</SelectItem>
            </SelectContent>
          </Select>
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
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : filteredJobs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-16 text-center">
            <p className="font-heading text-base font-medium text-muted-foreground">
              {jobs.length === 0 ? "Nenhuma vaga cadastrada" : "Nenhuma vaga encontrada com esses filtros"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {jobs.length === 0 ? "Crie sua primeira vaga clicando no botão acima." : "Tente ajustar os filtros."}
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
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        const url = `${window.location.origin}/vagas/${job.id}`;
                        navigator.clipboard.writeText(url);
                        toast.success("Link copiado!");
                      }}
                      title="Copiar link da vaga"
                    >
                      <Link2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        const url = `${window.location.origin}/vagas/${job.id}`;
                        const text = `Confira esta vaga: ${job.title}`;
                        window.open(`https://wa.me/?text=${encodeURIComponent(text + " " + url)}`, "_blank");
                      }}
                      title="Compartilhar no WhatsApp"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        const url = `${window.location.origin}/vagas/${job.id}`;
                        window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, "_blank");
                      }}
                      title="Compartilhar no LinkedIn"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => togglePublish(job)} title={job.status === "publicada" ? "Pausar" : "Publicar"}>
                      {job.status === "publicada" ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => openEditDialog(job)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => deleteJob(job.id)}>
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
              <Label>Título *</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Desenvolvedor Full Stack" />
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="Descreva a vaga..." />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Área</Label>
                <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Tecnologia, Marketing..." />
              </div>
              <div className="space-y-2">
                <Label>Localização</Label>
                <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="São Paulo, SP" />
              </div>
              <div className="space-y-2">
                <Label>Tipo de Contrato</Label>
                <Select value={contractType} onValueChange={setContractType}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {Constants.public.Enums.contract_type.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Nível</Label>
                <Select value={experienceLevel} onValueChange={setExperienceLevel}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {Constants.public.Enums.experience_level.map((l) => (
                      <SelectItem key={l} value={l}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Salário Mínimo (R$)</Label>
                <Input type="number" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Salário Máximo (R$)</Label>
                <Input type="number" value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} />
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
    </div>
  );
};

export default GestaoVagas;
