import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Building2, Search, Plus, Pencil, Loader2, Globe, MapPin, Users, X, Save, Trash2, LogIn } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useImpersonation } from "@/contexts/ImpersonationContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { CheckCircle2, XCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

interface Company {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  city: string | null;
  state: string | null;
  website: string | null;
  description: string | null;
  employee_count: string | null;
  plan_code: string;
  subscription_status: string;
  subscription_active: boolean;
  trial_ends_at: string | null;
  created_at: string;
  member_count?: number;
  job_count?: number;
}

const STATUS_LABELS: Record<string, string> = {
  starter: "Starter",
  active: "Ativo",
  trialing: "Trial",
  past_due: "Pendente",
  canceled: "Cancelado",
  inactive: "Inativo",
};


const STATUS_COLORS: Record<string, string> = {
  free: "bg-muted text-muted-foreground",
  active: "bg-green-100 text-green-800",
  trialing: "bg-blue-100 text-blue-800",
  past_due: "bg-yellow-100 text-yellow-800",
  canceled: "bg-red-100 text-red-800",
  inactive: "bg-muted text-muted-foreground",
};

const PLAN_LABELS: Record<string, string> = {
  starter: "Starter",
  growth: "Growth",
  enterprise: "Enterprise",
};

const GestaoEmpresas = () => {
  const { isSuperAdmin } = useAuth();
  const { startImpersonation } = useImpersonation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [verification, setVerification] = useState<null | {
    companyName: string;
    planName: string;
    planSlug: string;
    status: string;
    isActive: boolean;
    features: { key: string; value: string; enabled: boolean }[];
  }>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingCompany, setDeletingCompany] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form state
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formIndustry, setFormIndustry] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formState, setFormState] = useState("");
  const [formWebsite, setFormWebsite] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formEmployeeCount, setFormEmployeeCount] = useState("");
  const [formPlanCode, setFormPlanCode] = useState("starter");
  const [formSubscriptionStatus, setFormSubscriptionStatus] = useState("free");

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("companies")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch member counts
      const { data: profiles } = await supabase
        .from("profiles")
        .select("company_id")
        .not("company_id", "is", null);

      // Fetch job counts
      const { data: jobs } = await supabase
        .from("jobs")
        .select("company_id");

      const memberCounts: Record<string, number> = {};
      const jobCounts: Record<string, number> = {};

      (profiles || []).forEach((p) => {
        if (p.company_id) {
          memberCounts[p.company_id] = (memberCounts[p.company_id] || 0) + 1;
        }
      });

      (jobs || []).forEach((j) => {
        if (j.company_id) {
          jobCounts[j.company_id] = (jobCounts[j.company_id] || 0) + 1;
        }
      });

      setCompanies(
        (data || []).map((c) => ({
          ...c,
          member_count: memberCounts[c.id] || 0,
          job_count: jobCounts[c.id] || 0,
        }))
      );
    } catch (err: any) {
      toast.error("Erro ao carregar empresas: " + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  };

  const resetForm = () => {
    setFormName("");
    setFormSlug("");
    setFormIndustry("");
    setFormCity("");
    setFormState("");
    setFormWebsite("");
    setFormDescription("");
    setFormEmployeeCount("");
    setFormPlanCode("starter");
    setFormSubscriptionStatus("free");
  };

  const openCreate = () => {
    setEditingCompany(null);
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (company: Company) => {
    setEditingCompany(company);
    setFormName(company.name);
    setFormSlug(company.slug);
    setFormIndustry(company.industry || "");
    setFormCity(company.city || "");
    setFormState(company.state || "");
    setFormWebsite(company.website || "");
    setFormDescription(company.description || "");
    setFormEmployeeCount(company.employee_count || "");
    setFormPlanCode(company.plan_code || "starter");
    setFormSubscriptionStatus(company.subscription_status || "free");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      toast.error("Nome da empresa é obrigatório");
      return;
    }

    const slug = formSlug.trim() || generateSlug(formName);

    if (!slug) {
      toast.error("Slug inválido");
      return;
    }

    const PLAN_LIMITS: Record<string, { max_jobs: number; max_candidates_per_job: number; max_ai_analyses_per_month: number }> = {
      starter: { max_jobs: 3, max_candidates_per_job: 50, max_ai_analyses_per_month: 10 },
      growth: { max_jobs: 20, max_candidates_per_job: 500, max_ai_analyses_per_month: 100 },
      enterprise: { max_jobs: 9999, max_candidates_per_job: 9999, max_ai_analyses_per_month: 9999 },
    };

    setSaving(true);
    try {
      let companyId: string | null = editingCompany?.id ?? null;

      if (editingCompany) {
        const { error } = await supabase
          .from("companies")
          .update({
            name: formName.trim(),
            slug,
            industry: formIndustry.trim() || null,
            city: formCity.trim() || null,
            state: formState.trim() || null,
            website: formWebsite.trim() || null,
            description: formDescription.trim() || null,
            employee_count: formEmployeeCount.trim() || null,
            plan_code: formPlanCode,
            subscription_status: formSubscriptionStatus,
            subscription_active: formSubscriptionStatus === "active" || formSubscriptionStatus === "trialing" || formSubscriptionStatus === "free",
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingCompany.id);

        if (error) throw error;
        toast.success("Empresa atualizada!");
      } else {
        const { data: inserted, error } = await supabase.from("companies").insert({
          name: formName.trim(),
          slug,
          industry: formIndustry.trim() || null,
          city: formCity.trim() || null,
          state: formState.trim() || null,
          website: formWebsite.trim() || null,
          description: formDescription.trim() || null,
          employee_count: formEmployeeCount.trim() || null,
          plan_code: formPlanCode,
          subscription_status: formSubscriptionStatus,
          subscription_active: true,
        }).select("id").single();

        if (error) {
          if (error.message.includes("duplicate") || error.message.includes("unique")) {
            toast.error("Já existe uma empresa com esse slug");
          } else {
            throw error;
          }
          return;
        }
        companyId = inserted?.id ?? null;
        toast.success("Empresa criada com sucesso!");
      }

      // Sync company_plans limits to match the selected plan
      if (companyId) {
        const limits = PLAN_LIMITS[formPlanCode] || PLAN_LIMITS.starter;
        const { data: existingPlan } = await supabase
          .from("company_plans")
          .select("id")
          .eq("company_id", companyId)
          .maybeSingle();

        if (existingPlan) {
          await supabase
            .from("company_plans")
            .update({
              plan_name: formPlanCode,
              ...limits,
              updated_at: new Date().toISOString(),
            })
            .eq("company_id", companyId);
        } else {
          await supabase.from("company_plans").insert({
            company_id: companyId,
            plan_name: formPlanCode,
            ...limits,
          });
        }
      }

      // Sync subscription row so feature gates (useCompanyPlan) recognize the manually-assigned plan
      if (companyId) {
        const { data: planRow } = await supabase
          .from("plans")
          .select("id")
          .eq("slug", formPlanCode)
          .maybeSingle();

        if (planRow) {
          const subStatus = formSubscriptionStatus === "free" ? "active" : formSubscriptionStatus;
          const { data: existingSub } = await supabase
            .from("subscriptions")
            .select("id")
            .eq("company_id", companyId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (existingSub) {
            await supabase
              .from("subscriptions")
              .update({
                plan_id: planRow.id,
                status: subStatus,
                is_trial: formSubscriptionStatus === "trialing",
                updated_at: new Date().toISOString(),
              })
              .eq("id", existingSub.id);
          } else {
            await supabase.from("subscriptions").insert({
              company_id: companyId,
              plan_id: planRow.id,
              status: subStatus,
              is_trial: formSubscriptionStatus === "trialing",
              stripe_customer_id: `manual_${companyId}`,
              stripe_subscription_id: `manual_${companyId}_${Date.now()}`,
              billing_cycle: "monthly",
            });
          }
        }
      }

      // ===== Front-end verification: re-read what useCompanyPlan would see =====
      if (companyId) {
        const { data: verifySub } = await supabase
          .from("subscriptions")
          .select(`
            status,
            is_trial,
            plans ( name, slug, plan_features ( feature_key, limit_value ) )
          `)
          .eq("company_id", companyId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const planObj: any = verifySub?.plans;
        const isActive = !!verifySub && (verifySub.status === "active" || verifySub.status === "trialing");

        if (planObj && planObj.slug === formPlanCode && isActive) {
          const features = (planObj.plan_features || []).map((f: any) => {
            const raw = typeof f.limit_value === "string" ? f.limit_value : JSON.stringify(f.limit_value);
            const enabled = raw === "true" || raw === '"true"' || (Number.isFinite(Number(raw)) && Number(raw) > 0);
            return { key: f.feature_key, value: raw.replace(/^"|"$/g, ""), enabled };
          });

          setVerification({
            companyName: formName.trim(),
            planName: planObj.name,
            planSlug: planObj.slug,
            status: verifySub.status,
            isActive: true,
            features,
          });
        } else {
          setVerification({
            companyName: formName.trim(),
            planName: planObj?.name || formPlanCode,
            planSlug: planObj?.slug || formPlanCode,
            status: verifySub?.status || "—",
            isActive: false,
            features: [],
          });
        }

        // Invalidate caches so any open session re-fetches the plan
        queryClient.invalidateQueries({ queryKey: ["company-plan", companyId] });
        queryClient.invalidateQueries({ queryKey: ["company-plan"] });
      }

      setDialogOpen(false);
      fetchCompanies();
    } catch (err: any) {
      toast.error("Erro: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingCompany) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-company", {
        body: { company_id: deletingCompany.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Empresa "${deletingCompany.name}" excluída com sucesso`);
      setDeletingCompany(null);
      fetchCompanies();
    } catch (err: any) {
      toast.error("Erro ao excluir: " + err.message);
    } finally {
      setDeleting(false);
    }
  };

  const filteredCompanies = companies.filter((c) => {
    const matchesSearch =
      !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.slug.toLowerCase().includes(search.toLowerCase()) ||
      (c.city && c.city.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = statusFilter === "all" || c.subscription_status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const stats = {
    total: companies.length,
    active: companies.filter((c) => c.subscription_status === "active").length,
    trialing: companies.filter((c) => c.subscription_status === "trialing").length,
    free: companies.filter((c) => c.subscription_status === "free").length,
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container mx-auto max-w-7xl px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          {/* Header */}
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Building2 className="h-8 w-8 text-primary" />
              <div>
                <h1 className="font-heading text-3xl font-bold text-foreground">Gestão de Empresas</h1>
                <p className="text-sm text-muted-foreground">Cadastre e gerencie as empresas da plataforma</p>
              </div>
            </div>
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Nova Empresa
            </Button>
          </div>

          {/* Stats */}
          <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Building2 className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-xs text-muted-foreground">Total</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="h-3 w-3 rounded-full bg-green-500" />
                <div>
                  <p className="text-2xl font-bold">{stats.active}</p>
                  <p className="text-xs text-muted-foreground">Ativas</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="h-3 w-3 rounded-full bg-blue-500" />
                <div>
                  <p className="text-2xl font-bold">{stats.trialing}</p>
                  <p className="text-xs text-muted-foreground">Trial</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="h-3 w-3 rounded-full bg-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{stats.free}</p>
                  <p className="text-xs text-muted-foreground">Gratuito</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filters */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, slug ou cidade..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="free">Gratuito</SelectItem>
                <SelectItem value="active">Ativo</SelectItem>
                <SelectItem value="trialing">Trial</SelectItem>
                <SelectItem value="past_due">Pendente</SelectItem>
                <SelectItem value="canceled">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : filteredCompanies.length === 0 ? (
            <div className="py-20 text-center">
              <Building2 className="mx-auto h-12 w-12 text-muted-foreground" />
              <p className="mt-4 text-muted-foreground">Nenhuma empresa encontrada</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Empresa</TableHead>
                    <TableHead>Localização</TableHead>
                    <TableHead>Plano</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-center">Membros</TableHead>
                    <TableHead className="text-center">Vagas</TableHead>
                    <TableHead>Criada em</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCompanies.map((company) => (
                    <TableRow key={company.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{company.name}</p>
                          <p className="text-xs text-muted-foreground">{company.slug}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        {company.city || company.state ? (
                          <span className="text-sm">
                            {[company.city, company.state].filter(Boolean).join(", ")}
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{PLAN_LABELS[company.plan_code] || company.plan_code}</Badge>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            STATUS_COLORS[company.subscription_status] || STATUS_COLORS.inactive
                          }`}
                        >
                          {STATUS_LABELS[company.subscription_status] || company.subscription_status}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">{company.member_count}</TableCell>
                      <TableCell className="text-center">{company.job_count}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(company.created_at).toLocaleDateString("pt-BR")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {isSuperAdmin && (
                            <Button
                              size="sm"
                              onClick={async () => {
                                await startImpersonation(company.id, company.name);
                                toast.success(`Entrando em ${company.name}...`);
                                navigate("/dashboard");
                              }}
                              className="bg-orange-500 text-white hover:bg-orange-600"
                            >
                              <LogIn className="mr-1 h-4 w-4" />
                              Entrar
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => openEdit(company)}>
                            <Pencil className="mr-1 h-4 w-4" />
                            Editar
                          </Button>
                          {isSuperAdmin && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeletingCompany(company)}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="mr-1 h-4 w-4" />
                              Excluir
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </motion.div>
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingCompany ? "Editar Empresa" : "Nova Empresa"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nome *</Label>
                <Input
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (!editingCompany) setFormSlug(generateSlug(e.target.value));
                  }}
                  placeholder="Nome da empresa"
                />
              </div>
              <div className="space-y-2">
                <Label>Slug *</Label>
                <Input
                  value={formSlug}
                  onChange={(e) => setFormSlug(e.target.value)}
                  placeholder="slug-da-empresa"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Setor</Label>
                <Input value={formIndustry} onChange={(e) => setFormIndustry(e.target.value)} placeholder="Tecnologia, Saúde..." />
              </div>
              <div className="space-y-2">
                <Label>Nº Funcionários</Label>
                <Input value={formEmployeeCount} onChange={(e) => setFormEmployeeCount(e.target.value)} placeholder="10-50" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Cidade</Label>
                <Input value={formCity} onChange={(e) => setFormCity(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Estado</Label>
                <Input value={formState} onChange={(e) => setFormState(e.target.value)} maxLength={2} placeholder="SP" />
              </div>
              <div className="space-y-2">
                <Label>Plano</Label>
                <Select value={formPlanCode} onValueChange={setFormPlanCode}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="starter">Starter</SelectItem>
                    <SelectItem value="growth">Growth</SelectItem>
                    <SelectItem value="enterprise">Enterprise</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Status da Assinatura</Label>
              <Select value={formSubscriptionStatus} onValueChange={setFormSubscriptionStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Gratuito</SelectItem>
                  <SelectItem value="trialing">Trial</SelectItem>
                  <SelectItem value="active">Ativo (Upgrade liberado)</SelectItem>
                  <SelectItem value="past_due">Pendente</SelectItem>
                  <SelectItem value="canceled">Cancelado</SelectItem>
                  <SelectItem value="inactive">Inativo</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Defina como "Ativo" para liberar o acesso completo ao plano selecionado, sem precisar de pagamento.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Website</Label>
              <Input type="url" value={formWebsite} onChange={(e) => setFormWebsite(e.target.value)} placeholder="https://empresa.com.br" />
            </div>

            <div className="space-y-2">
              <Label>Descrição</Label>
              <Textarea
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                rows={3}
                placeholder="Descrição da empresa..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                {editingCompany ? "Salvar" : "Criar Empresa"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingCompany} onOpenChange={(open) => !open && setDeletingCompany(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir empresa permanentemente?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. Todos os dados de <strong>{deletingCompany?.name}</strong> serão excluídos permanentemente, incluindo vagas, candidaturas, pipeline, planos e usuários vinculados (que serão desvinculados da empresa).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDelete(); }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Excluir definitivamente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!verification} onOpenChange={(open) => !open && setVerification(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {verification?.isActive ? (
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              ) : (
                <XCircle className="h-5 w-5 text-destructive" />
              )}
              Verificação do Plano
            </DialogTitle>
            <DialogDescription>
              Validação em tempo real dos recursos liberados para <strong>{verification?.companyName}</strong>.
            </DialogDescription>
          </DialogHeader>

          {verification && (
            <div className="space-y-4 pt-2">
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Plano ativo</span>
                  <Badge variant="outline" className="font-medium">{verification.planName}</Badge>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Status</span>
                  <span className={verification.isActive ? "font-medium text-green-600" : "font-medium text-destructive"}>
                    {verification.isActive ? "Ativo - Recursos liberados" : "Inativo"}
                  </span>
                </div>
              </div>

              {verification.isActive ? (
                verification.features.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">Recursos do plano</p>
                    <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                      {verification.features.map((f) => (
                        <div key={f.key} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            {f.enabled ? (
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                            ) : (
                              <XCircle className="h-4 w-4 text-muted-foreground" />
                            )}
                            <span className="font-mono text-xs">{f.key}</span>
                          </div>
                          <span className="text-xs text-muted-foreground">{f.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Plano ativo, mas nenhum recurso configurado em <code>plan_features</code>.
                  </p>
                )
              ) : (
                <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                  A assinatura não foi sincronizada corretamente. Verifique se existe um plano com slug
                  <code className="mx-1">{verification.planSlug}</code> na tabela <code>plans</code>.
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                A empresa pode precisar atualizar a página para ver os recursos liberados na sua sessão.
              </p>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button onClick={() => setVerification(null)}>Fechar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GestaoEmpresas;
