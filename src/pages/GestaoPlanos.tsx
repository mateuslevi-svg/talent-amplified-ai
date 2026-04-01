import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { CreditCard, Building2, Search, Pencil, Loader2, Shield, Zap, Crown, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

interface CompanyPlan {
  id: string;
  company_id: string;
  plan_name: string;
  max_jobs: number;
  max_candidates_per_job: number;
  max_ai_analyses_per_month: number;
  ai_analyses_used: number;
  is_active: boolean;
  started_at: string;
  expires_at: string | null;
  company_name?: string;
  company_slug?: string;
}

const PLAN_PRESETS: Record<string, { max_jobs: number; max_candidates_per_job: number; max_ai_analyses_per_month: number }> = {
  free: { max_jobs: 3, max_candidates_per_job: 50, max_ai_analyses_per_month: 10 },
  pro: { max_jobs: 15, max_candidates_per_job: 200, max_ai_analyses_per_month: 100 },
  enterprise: { max_jobs: 999, max_candidates_per_job: 999, max_ai_analyses_per_month: 999 },
};

const PLAN_LABELS: Record<string, { label: string; icon: typeof Zap; color: string }> = {
  free: { label: "Gratuito", icon: Shield, color: "bg-muted text-muted-foreground" },
  pro: { label: "Pro", icon: Zap, color: "bg-primary/10 text-primary" },
  enterprise: { label: "Enterprise", icon: Crown, color: "bg-amber-500/10 text-amber-600" },
};

const GestaoPlanos = () => {
  const { isSuperAdmin } = useAuth();
  const [plans, setPlans] = useState<CompanyPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editingPlan, setEditingPlan] = useState<CompanyPlan | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit state
  const [editPlanName, setEditPlanName] = useState("free");
  const [editMaxJobs, setEditMaxJobs] = useState(3);
  const [editMaxCandidates, setEditMaxCandidates] = useState(50);
  const [editMaxAI, setEditMaxAI] = useState(10);
  const [editActive, setEditActive] = useState(true);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch companies and their plans
      const { data: companies } = await supabase
        .from("companies")
        .select("id, name, slug");

      const { data: planData } = await supabase
        .from("company_plans")
        .select("*");

      const merged: CompanyPlan[] = (companies || []).map((c) => {
        const plan = (planData || []).find((p: any) => p.company_id === c.id);
        return {
          id: plan?.id || "",
          company_id: c.id,
          plan_name: plan?.plan_name || "free",
          max_jobs: plan?.max_jobs || 3,
          max_candidates_per_job: plan?.max_candidates_per_job || 50,
          max_ai_analyses_per_month: plan?.max_ai_analyses_per_month || 10,
          ai_analyses_used: plan?.ai_analyses_used || 0,
          is_active: plan?.is_active ?? true,
          started_at: plan?.started_at || "",
          expires_at: plan?.expires_at || null,
          company_name: c.name,
          company_slug: c.slug,
        };
      });

      setPlans(merged);
    } catch (err) {
      console.error("Error fetching plans:", err);
      toast.error("Erro ao carregar planos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const openEdit = (plan: CompanyPlan) => {
    setEditingPlan(plan);
    setEditPlanName(plan.plan_name);
    setEditMaxJobs(plan.max_jobs);
    setEditMaxCandidates(plan.max_candidates_per_job);
    setEditMaxAI(plan.max_ai_analyses_per_month);
    setEditActive(plan.is_active);
    setDialogOpen(true);
  };

  const applyPreset = (preset: string) => {
    setEditPlanName(preset);
    const p = PLAN_PRESETS[preset];
    if (p) {
      setEditMaxJobs(p.max_jobs);
      setEditMaxCandidates(p.max_candidates_per_job);
      setEditMaxAI(p.max_ai_analyses_per_month);
    }
  };

  const handleSave = async () => {
    if (!editingPlan) return;
    setSaving(true);
    try {
      if (editingPlan.id) {
        // Update existing plan
        const { error } = await supabase
          .from("company_plans")
          .update({
            plan_name: editPlanName,
            max_jobs: editMaxJobs,
            max_candidates_per_job: editMaxCandidates,
            max_ai_analyses_per_month: editMaxAI,
            is_active: editActive,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingPlan.id);

        if (error) throw error;
      } else {
        // Create plan for company without one
        const { error } = await supabase
          .from("company_plans")
          .insert({
            company_id: editingPlan.company_id,
            plan_name: editPlanName,
            max_jobs: editMaxJobs,
            max_candidates_per_job: editMaxCandidates,
            max_ai_analyses_per_month: editMaxAI,
            is_active: editActive,
          });

        if (error) throw error;
      }

      toast.success("Plano atualizado com sucesso!");
      setDialogOpen(false);
      await fetchPlans();
    } catch (err: any) {
      console.error("Error saving plan:", err);
      toast.error("Erro ao salvar plano: " + (err.message || ""));
    } finally {
      setSaving(false);
    }
  };

  const filteredPlans = plans.filter((p) => {
    const term = search.toLowerCase();
    return (
      (p.company_name || "").toLowerCase().includes(term) ||
      p.plan_name.toLowerCase().includes(term)
    );
  });

  const stats = {
    total: plans.length,
    free: plans.filter((p) => p.plan_name === "free").length,
    pro: plans.filter((p) => p.plan_name === "pro").length,
    enterprise: plans.filter((p) => p.plan_name === "enterprise").length,
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <Shield className="mx-auto h-12 w-12 text-destructive" />
          <h1 className="mt-4 font-heading text-2xl font-bold text-foreground">Acesso Restrito</h1>
          <p className="mt-2 text-sm text-muted-foreground">Apenas Super Administradores podem acessar esta página.</p>
          <a href="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">← Voltar ao início</a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container mx-auto px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div className="mb-8 flex items-center gap-3">
            <CreditCard className="h-8 w-8 text-primary" />
            <div>
              <h1 className="font-heading text-3xl font-bold text-foreground">Gestão de Planos</h1>
              <p className="text-sm text-muted-foreground">Gerencie os planos e limites de cada empresa</p>
            </div>
          </div>

          {/* Stats */}
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: "Total Empresas", value: stats.total, icon: Building2 },
              { label: "Gratuito", value: stats.free, icon: Shield },
              { label: "Pro", value: stats.pro, icon: Zap },
              { label: "Enterprise", value: stats.enterprise, icon: Crown },
            ].map((s) => (
              <Card key={s.label}>
                <CardContent className="flex items-center gap-3 p-4">
                  <s.icon className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-2xl font-bold text-foreground">{s.value}</p>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Plan Tiers Overview */}
          <div className="mb-6 grid gap-4 md:grid-cols-3">
            {(["free", "pro", "enterprise"] as const).map((tier) => {
              const preset = PLAN_PRESETS[tier];
              const meta = PLAN_LABELS[tier];
              const Icon = meta.icon;
              return (
                <Card key={tier} className="relative overflow-hidden">
                  <div className={`absolute inset-x-0 top-0 h-1 ${tier === "free" ? "bg-muted-foreground/30" : tier === "pro" ? "bg-primary" : "bg-amber-500"}`} />
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Icon className="h-4 w-4" />
                      {meta.label}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm text-muted-foreground">
                    <p className="flex items-center gap-2"><Check className="h-3 w-3 text-primary" /> {preset.max_jobs === 999 ? "Ilimitadas" : preset.max_jobs} vagas</p>
                    <p className="flex items-center gap-2"><Check className="h-3 w-3 text-primary" /> {preset.max_candidates_per_job === 999 ? "Ilimitados" : preset.max_candidates_per_job} candidatos/vaga</p>
                    <p className="flex items-center gap-2"><Check className="h-3 w-3 text-primary" /> {preset.max_ai_analyses_per_month === 999 ? "Ilimitadas" : preset.max_ai_analyses_per_month} análises IA/mês</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative mb-6">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar empresa..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Plano</TableHead>
                      <TableHead>Vagas</TableHead>
                      <TableHead>Cand./Vaga</TableHead>
                      <TableHead>IA Usadas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPlans.map((p) => {
                      const meta = PLAN_LABELS[p.plan_name] || PLAN_LABELS.free;
                      const Icon = meta.icon;
                      return (
                        <TableRow key={p.company_id}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{p.company_name}</p>
                              <p className="text-xs text-muted-foreground">{p.company_slug}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`${meta.color} text-xs`}>
                              <Icon className="mr-1 h-3 w-3" />
                              {meta.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">{p.max_jobs === 999 ? "∞" : p.max_jobs}</TableCell>
                          <TableCell className="text-sm">{p.max_candidates_per_job === 999 ? "∞" : p.max_candidates_per_job}</TableCell>
                          <TableCell>
                            <span className="text-sm">
                              {p.ai_analyses_used}/{p.max_ai_analyses_per_month === 999 ? "∞" : p.max_ai_analyses_per_month}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant={p.is_active ? "default" : "secondary"} className="text-[10px]">
                              {p.is_active ? "Ativo" : "Inativo"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button size="sm" variant="outline" onClick={() => openEdit(p)}>
                              <Pencil className="mr-1 h-3 w-3" />
                              Editar
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filteredPlans.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                          Nenhuma empresa encontrada.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              Editar Plano — {editingPlan?.company_name}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            {/* Plan presets */}
            <div className="space-y-2">
              <Label>Plano</Label>
              <div className="grid grid-cols-3 gap-2">
                {(["free", "pro", "enterprise"] as const).map((tier) => {
                  const meta = PLAN_LABELS[tier];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={tier}
                      onClick={() => applyPreset(tier)}
                      className={`flex flex-col items-center gap-1 rounded-lg border p-3 transition-colors ${
                        editPlanName === tier
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:border-primary/50"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="text-xs font-medium">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Limits */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Max Vagas</Label>
                <Input
                  type="number"
                  min={1}
                  value={editMaxJobs}
                  onChange={(e) => setEditMaxJobs(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Cand./Vaga</Label>
                <Input
                  type="number"
                  min={1}
                  value={editMaxCandidates}
                  onChange={(e) => setEditMaxCandidates(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">IA/Mês</Label>
                <Input
                  type="number"
                  min={0}
                  value={editMaxAI}
                  onChange={(e) => setEditMaxAI(Number(e.target.value))}
                />
              </div>
            </div>

            {/* Active toggle */}
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <div className={`h-3 w-3 rounded-full ${editActive ? "bg-green-500" : "bg-destructive"}`} />
              <div className="flex-1">
                <p className="text-sm font-medium">Status do Plano</p>
                <p className="text-xs text-muted-foreground">{editActive ? "Empresa ativa" : "Empresa suspensa"}</p>
              </div>
              <Button
                size="sm"
                variant={editActive ? "outline" : "destructive"}
                onClick={() => setEditActive(!editActive)}
              >
                {editActive ? "Desativar" : "Ativar"}
              </Button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Salvar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GestaoPlanos;
