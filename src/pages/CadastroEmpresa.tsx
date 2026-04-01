import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import { Building2, Globe, MapPin, Briefcase, Loader2 } from "lucide-react";

const CadastroEmpresa = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);

  const [companyName, setCompanyName] = useState("");
  const [industry, setIndustry] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [website, setWebsite] = useState("");

  const generateSlug = (name: string) =>
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error("Você precisa estar logado para registrar uma empresa.");
      navigate("/login");
      return;
    }

    if (!companyName.trim()) {
      toast.error("Informe o nome da empresa");
      return;
    }

    setLoading(true);
    try {
      const slug = generateSlug(companyName);

      const { data, error } = await supabase.rpc("register_company", {
        _company_name: companyName.trim(),
        _slug: slug,
        _industry: industry.trim() || null,
        _city: city.trim() || null,
        _state: state.trim() || null,
        _website: website.trim() || null,
      });

      if (error) {
        console.error("[RegisterCompany] Error:", error);
        if (error.message.includes("already belongs")) {
          toast.error("Você já pertence a uma empresa.");
        } else if (error.message.includes("slug already taken")) {
          toast.error("Já existe uma empresa com esse nome. Tente um nome diferente.");
        } else {
          toast.error("Erro ao registrar empresa: " + error.message);
        }
        return;
      }

      toast.success("Empresa registrada com sucesso! Redirecionando para o dashboard...");
      
      // Force session refresh to pick up new role
      await supabase.auth.refreshSession();
      
      // Small delay then redirect
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 1000);
    } catch (err: any) {
      console.error("[RegisterCompany] Unexpected error:", err);
      toast.error("Erro inesperado. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg"
        >
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
              <Building2 className="h-7 w-7 text-primary" />
            </div>
            <h1 className="font-heading text-2xl font-bold text-foreground">
              Registrar sua Empresa
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Crie o perfil da sua empresa e comece a recrutar talentos
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="company-name" className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  Nome da Empresa *
                </Label>
                <Input
                  id="company-name"
                  placeholder="Ex: Amplify Growth"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="industry" className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-muted-foreground" />
                  Setor / Indústria
                </Label>
                <Input
                  id="industry"
                  placeholder="Ex: Tecnologia, Saúde, Marketing"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="city" className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    Cidade
                  </Label>
                  <Input
                    id="city"
                    placeholder="Ex: São Paulo"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="state">Estado</Label>
                  <Input
                    id="state"
                    placeholder="Ex: SP"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    maxLength={2}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="website" className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-muted-foreground" />
                  Website
                </Label>
                <Input
                  id="website"
                  type="url"
                  placeholder="https://suaempresa.com.br"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                <p className="text-xs text-muted-foreground">
                  <strong className="text-foreground">Plano Gratuito:</strong> Inclui até 3 vagas ativas,
                  50 candidatos por vaga e 10 análises de IA por mês. Você pode fazer upgrade a qualquer momento.
                </p>
              </div>

              <Button type="submit" className="w-full" disabled={loading} size="lg">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Registrando...
                  </>
                ) : (
                  "Registrar Empresa"
                )}
              </Button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default CadastroEmpresa;
