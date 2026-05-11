import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { CreditCard, Building2, Search, Pencil, Loader2, Shield, Zap, Crown, Check, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

interface CompanyPlan {
  id: string;
  company_id: string;
  plan_slug: string;
  max_jobs: number;
  max_users: number;
  max_ai: number;
  ai_used: number;
  status: string;
  company_name?: string;
  company_slug?: string;
}

const PLAN_PRESETS: Record<string, { max_jobs: number; max_users: number; max_ai: number }> = {
  starter: { max_jobs: 3, max_users: 2, max_ai: 50 },
  growth: { max_jobs: 10, max_users: 5, max_ai: 500 },
  enterprise: { max_jobs: 999999, max_users: 999999, max_ai: 999999 },
};

const PLAN_LABELS: Record<string, { label: string; icon: typeof Zap; color: string }> = {
  starter: { label: "Starter", icon: Shield, color: "bg-muted text-muted-foreground" },
  growth: { label: "Growth", icon: Sparkles, color: "bg-primary/10 text-primary border-primary/20" },
  enterprise: { label: "Enterprise", icon: Crown, color: "bg-orange-500/10 text-orange-600 border-orange-500/20" },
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
  const [editPlanSlug, setEditPlanSlug] = useState("starter");
  const [editMaxJobs, setEditMaxJobs] = useState(3);
  const [editMaxUsers, setEditMaxUsers] = useState(2);
  const [editMaxAI, setEditMaxAI] = useState(50);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const { data: companies } = await supabase.from("companies").select("id, name, slug");
      const { data: subs } = await supabase.from("subscriptions").select("*, plans(slug)").order("created_at", { ascending: false });
      const { data: usage } = await supabase.from("feature_usage").select("*");

      const merged: CompanyPlan[] = (companies || []).map((c) => {
        const sub = (subs || []).find((s: any) => s.company_id === c.id);
        const planSlug = sub?.plans?.slug || "starter";
        const preset = PLAN_PRESETS[planSlug] || PLAN_PRESETS.starter;
        
        const aiUsed = usage?.find(u => u.company_id === c.id && u.feature_key === 'max_ai_analysis')?.current_usage || 0;

        return {
          id: sub?.id || "",
          company_id: c.id,
          plan_slug: planSlug,
          max_jobs: preset.max_jobs,
          max_users: preset.max_users,
          max_ai: preset.max_ai,
          ai_used: aiUsed,
          status: sub?.status || "inactive",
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
    setEditPlanSlug(plan.plan_slug);
    setEditMaxJobs(plan.max_jobs);
    setEditMaxUsers(plan.max_users);
    setEditMaxAI(plan.max_ai);
    setDialogOpen(true);
  };

  const applyPreset = (slug: string) => {
    setEditPlanSlug(slug);
    const p = PLAN_PRESETS[slug];
    if (p) {
      setEditMaxJobs(p.max_jobs);
      setEditMaxUsers(p.max_users);
      setEditMaxAI(p.max_ai);
    }
  };

  const handleSave = async () => {
    if (!editingPlan) return;
    setSaving(true);
    try {
      // Logic here would ideally update plan_id in subscriptions or features in plan_features
      // For this demo, we'll notify that we need to adjust subscription plan
      toast.info("Em um ambiente real, isso mudaria o plan_id da assinatura e as features no Stripe.");
      
      // Simulating database logic update
      const { data: targetPlan } = await supabase.from("plans").select("id").eq("slug", editPlanSlug).single();
      
      if (editingPlan.id) {
         await supabase.from("subscriptions").update({ plan_id: targetPlan?.id }).eq("id", editingPlan.id);
      }

      toast.success("Plano atualizado com sucesso!");
      setDialogOpen(false);
      await fetchPlans();
    } catch (err: any) {
      toast.error("Erro ao salvar: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredPlans = plans.filter((p) => {
    const term = search.toLowerCase();
    return (p.company_name || "").toLowerCase().includes(term) || p.plan_slug.toLowerCase().includes(term);
  });

  if (!isSuperAdmin) return null;

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8 flex items-center gap-3">
          <CreditCard className="h-8 w-8 text-primary" />
          <div>
            <h1 className="font-heading text-3xl font-bold">Gestão SaaS de Planos</h1>
            <p className="text-sm text-muted-foreground">Controle administrativo de assinaturas e limites enterprise</p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "Total Empresas", value: plans.length, icon: Building2 },
            { label: "Starter", value: plans.filter(p => p.plan_slug === 'starter').length, icon: Shield },
            { label: "Growth", value: plans.filter(p => p.plan_slug === 'growth').length, icon: Sparkles },
            { label: "Enterprise", value: plans.filter(p => p.plan_slug === 'enterprise').length, icon: Crown },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent className="flex items-center gap-3 p-4">
                <s.icon className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar empresa..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>

        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Plano</TableHead>
                  <TableHead>Vagas</TableHead>
                  <TableHead>Usuários</TableHead>
                  <TableHead>IA Usadas</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPlans.map((p) => {
                  const meta = PLAN_LABELS[p.plan_slug] || PLAN_LABELS.starter;
                  const Icon = meta.icon;
                  return (
                    <TableRow key={p.company_id}>
                      <TableCell>
                        <p className="font-medium">{p.company_name}</p>
                        <p className="text-xs text-muted-foreground">{p.company_slug}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`${meta.color} text-[10px] font-bold uppercase tracking-wider`}>
                          <Icon className="mr-1 h-3 w-3" /> {meta.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm font-medium">{p.max_jobs >= 9999 ? "∞" : p.max_jobs}</TableCell>
                      <TableCell className="text-sm font-medium">{p.max_users >= 9999 ? "∞" : p.max_users}</TableCell>
                      <TableCell className="text-sm font-medium">{p.ai_used} / {p.max_ai >= 9999 ? "∞" : p.max_ai}</TableCell>
                      <TableCell>
                        <Badge variant={p.status === 'active' ? 'default' : 'secondary'} className="text-[9px]">
                          {p.status.toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /></Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Ajustar Assinatura — {editingPlan?.company_name}</DialogTitle></DialogHeader>
            <div className="space-y-6 mt-4">
              <div className="space-y-2">
                <Label>Selecionar Novo Tier</Label>
                <div className="grid grid-cols-3 gap-2">
                  {(['starter', 'growth', 'enterprise'] as const).map(slug => (
                    <button
                      key={slug}
                      onClick={() => applyPreset(slug)}
                      className={`flex flex-col items-center gap-2 rounded-2xl border p-4 transition-all ${
                        editPlanSlug === slug ? "border-primary bg-primary/5 ring-2 ring-primary" : "border-border hover:border-primary/50"
                      }`}
                    >
                      {PLAN_LABELS[slug].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Max Vagas</Label>
                  <Input type="number" value={editMaxJobs} onChange={e => setEditMaxJobs(Number(e.target.value))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Max Usuários</Label>
                  <Input type="number" value={editMaxUsers} onChange={e => setEditMaxUsers(Number(e.target.value))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">IA / Mês</Label>
                  <Input type="number" value={editMaxAI} onChange={e => setEditMaxAI(Number(e.target.value))} />
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
                <Button onClick={handleSave} disabled={saving}>{saving ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : null} Aplicar Mudanças</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default GestaoPlanos;
