import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Building2, Globe, MapPin, Save, Loader2, Upload, Users, Briefcase } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyId } from "@/hooks/useCompanyId";
import { useCompanyPlan } from "@/hooks/useCompanyPlan";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";

const PLAN_LABELS: Record<string, string> = { starter: "Starter", growth: "Growth", enterprise: "Enterprise" };

const ConfigEmpresa = () => {
  const { user, isEmpresa } = useAuth();
  const { data: companyId, isLoading: loadingCompany } = useCompanyId();
  const { data: plan } = useCompanyPlan();
  const queryClient = useQueryClient();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [industry, setIndustry] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [website, setWebsite] = useState("");
  const [employeeCount, setEmployeeCount] = useState("");
  const [logoUrl, setLogoUrl] = useState("");

  useEffect(() => {
    if (!companyId) return;
    (async () => {
      const { data } = await supabase
        .from("companies")
        .select("*")
        .eq("id", companyId)
        .single();
      if (data) {
        setName(data.name || "");
        setSlug(data.slug || "");
        setDescription(data.description || "");
        setIndustry(data.industry || "");
        setCity(data.city || "");
        setState(data.state || "");
        setWebsite(data.website || "");
        setEmployeeCount(data.employee_count || "");
        setLogoUrl(data.logo_url || "");
      }
      setLoading(false);
    })();
  }, [companyId]);

  const handleSave = async () => {
    if (!companyId || !name.trim()) {
      toast.error("Nome da empresa é obrigatório");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from("companies")
        .update({
          name: name.trim(),
          description: description.trim() || null,
          industry: industry.trim() || null,
          city: city.trim() || null,
          state: state.trim() || null,
          website: website.trim() || null,
          employee_count: employeeCount.trim() || null,
          logo_url: logoUrl.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", companyId);

      if (error) throw error;
      toast.success("Dados da empresa atualizados!");
      queryClient.invalidateQueries({ queryKey: ["company-id"] });
    } catch (err: any) {
      toast.error("Erro ao salvar: " + (err.message || ""));
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !companyId) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo deve ter no máximo 2MB");
      return;
    }

    const ext = file.name.split(".").pop();
    const path = `${companyId}/logo.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("resumes")
      .upload(path, file, { upsert: true });

    if (uploadError) {
      toast.error("Erro ao enviar logo");
      return;
    }

    const { data: urlData } = supabase.storage.from("resumes").getPublicUrl(path);
    setLogoUrl(urlData.publicUrl);
    toast.success("Logo enviado!");
  };

  if (loadingCompany || loading) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (!companyId) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="flex items-center justify-center py-20">
          <div className="text-center">
            <Building2 className="mx-auto h-12 w-12 text-muted-foreground" />
            <h1 className="mt-4 font-heading text-xl font-bold">Nenhuma empresa vinculada</h1>
            <p className="mt-2 text-sm text-muted-foreground">Registre sua empresa para acessar as configurações.</p>
            <a href="/cadastro-empresa" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
              Registrar Empresa →
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-8 flex items-center gap-3">
            <Building2 className="h-8 w-8 text-primary" />
            <div>
              <h1 className="font-heading text-3xl font-bold text-foreground">Configurações da Empresa</h1>
              <p className="text-sm text-muted-foreground">Gerencie o perfil e dados da sua organização</p>
            </div>
          </div>

          {/* Plan info */}
          {plan && (
            <Card className="mb-6">
              <CardContent className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <Badge variant="outline" className="text-sm">
                    Plano {PLAN_LABELS[plan.plan_name] || plan.plan_name}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {plan.max_jobs >= 9999 ? "∞" : plan.max_jobs} vagas · {plan.ai_analyses_used}/{plan.max_ai_analyses_per_month >= 9999 ? "∞" : plan.max_ai_analyses_per_month} IA
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Company form */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Dados da Empresa</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Logo */}
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Logo" className="h-full w-full object-cover" />
                  ) : (
                    <Building2 className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <div>
                  <Label htmlFor="logo-upload" className="cursor-pointer text-sm font-medium text-primary hover:underline">
                    <Upload className="mr-1 inline h-4 w-4" />
                    Alterar logo
                  </Label>
                  <input id="logo-upload" type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                  <p className="text-xs text-muted-foreground">PNG ou JPG, máx. 2MB</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    Nome *
                  </Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-muted-foreground" />
                    Setor
                  </Label>
                  <Input value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="Tecnologia, Saúde..." />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    Cidade
                  </Label>
                  <Input value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Estado</Label>
                  <Input value={state} onChange={(e) => setState(e.target.value)} maxLength={2} placeholder="SP" />
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    Nº Funcionários
                  </Label>
                  <Input value={employeeCount} onChange={(e) => setEmployeeCount(e.target.value)} placeholder="10-50" />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-muted-foreground" />
                  Website
                </Label>
                <Input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://suaempresa.com.br" />
              </div>

              <div className="space-y-2">
                <Label>Descrição</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  placeholder="Descreva sua empresa, cultura e valores..."
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button onClick={handleSave} disabled={saving} size="lg">
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Salvar Alterações
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};

export default ConfigEmpresa;
