import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyId } from "@/hooks/useCompanyId";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PortalHeader from "@/components/portal/PortalHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Constants } from "@/integrations/supabase/types";
import {
  CheckCircle2,
  Briefcase,
  Rocket,
  ArrowRight,
  ArrowLeft,
  Loader2,
  PartyPopper,
  Sparkles,
  Building2,
  Eye,
  AlertTriangle,
} from "lucide-react";

const steps = [
  { id: 1, title: "Bem-vindo!", icon: PartyPopper },
  { id: 2, title: "Primeira Vaga", icon: Briefcase },
  { id: 3, title: "Publicar", icon: Rocket },
];

const OnboardingEmpresa = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: companyId } = useCompanyId();
  const queryClient = useQueryClient();

  const [currentStep, setCurrentStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [createdJobId, setCreatedJobId] = useState<string | null>(null);

  // Job form state
  const [title, setTitle] = useState("");
  const [area, setArea] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [contractType, setContractType] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [jobType, setJobType] = useState("aberta");
  const [requiresBehavioralAssessment, setRequiresBehavioralAssessment] = useState(false);

  const { data: hasPublishedBehavioralVersion = false } = useQuery({
    queryKey: ["behavioral-version-published"],
    queryFn: async () => {
      const { count } = await (supabase.from("behavioral_instrument_versions" as any) as any)
        .select("id", { count: "exact", head: true })
        .eq("status", "published");
      return (count || 0) > 0;
    },
  });

  const handleCreateJob = async () => {
    if (!title.trim()) {
      toast.error("Informe o título da vaga");
      return;
    }
    if (!companyId) {
      toast.error("Empresa não encontrada");
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from("jobs")
        .insert({
          title: title.trim(),
          description: description.trim() || null,
          area: area.trim() || null,
          location: location.trim() || null,
          contract_type: (contractType || null) as any,
          experience_level: (experienceLevel || null) as any,
          skills: skillsText ? skillsText.split(",").map((s) => s.trim()).filter(Boolean) : null,
          job_type: jobType,
          requires_behavioral_assessment: requiresBehavioralAssessment && hasPublishedBehavioralVersion,
          company_id: companyId,
          created_by: user!.id,
          status: "rascunho",
        })
        .select("id")
        .single();

      if (error) throw error;

      setCreatedJobId(data.id);
      toast.success("Vaga criada com sucesso!");
      setCurrentStep(3);

      queryClient.invalidateQueries({ queryKey: ["company-jobs"] });
    } catch (err: any) {
      toast.error(err.message || "Erro ao criar vaga");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!createdJobId) return;

    setSaving(true);
    try {
      const { error } = await supabase
        .from("jobs")
        .update({
          status: "publicada",
          published_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", createdJobId);

      if (error) throw error;

      toast.success("Vaga publicada! Candidatos já podem se inscrever.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["company-jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["published-jobs"] }),
      ]);

      // Redirect to dashboard
      setTimeout(() => navigate("/dashboard"), 1500);
    } catch (err: any) {
      toast.error(err.message || "Erro ao publicar");
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = () => {
    navigate("/dashboard");
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <div className="container max-w-2xl py-8 md:py-12">
        {/* Stepper */}
        <div className="mb-10 flex items-center justify-center gap-2">
          {steps.map((step, i) => (
            <div key={step.id} className="flex items-center gap-2">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                  currentStep >= step.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                {currentStep > step.id ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  step.id
                )}
              </div>
              <span
                className={`hidden text-sm font-medium sm:inline ${
                  currentStep >= step.id ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {step.title}
              </span>
              {i < steps.length - 1 && (
                <div
                  className={`mx-2 h-px w-8 sm:w-12 ${
                    currentStep > step.id ? "bg-primary" : "bg-border"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* Step 1: Welcome */}
          {currentStep === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="text-center"
            >
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10">
                <PartyPopper className="h-10 w-10 text-primary" />
              </div>
              <h1 className="font-heading text-2xl font-bold text-foreground md:text-3xl">
                Sua empresa está pronta!
              </h1>
              <p className="mx-auto mt-3 max-w-md text-muted-foreground">
                Vamos criar sua primeira vaga em menos de 2 minutos para que candidatos comecem a se inscrever imediatamente.
              </p>

              <div className="mx-auto mt-8 grid max-w-md gap-4 text-left">
                {[
                  { icon: Briefcase, text: "Crie uma vaga com título e descrição" },
                  { icon: Sparkles, text: "A IA irá ranquear os candidatos automaticamente" },
                  { icon: Building2, text: "Gerencie tudo pelo dashboard da empresa" },
                ].map((item, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 + i * 0.1 }}
                    className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <item.icon className="h-4 w-4 text-primary" />
                    </div>
                    <span className="text-sm text-foreground">{item.text}</span>
                  </motion.div>
                ))}
              </div>

              <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <Button size="lg" onClick={() => setCurrentStep(2)} className="min-w-[200px]">
                  Criar minha primeira vaga
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                <Button variant="ghost" size="lg" onClick={handleSkip}>
                  Pular por agora
                </Button>
              </div>
            </motion.div>
          )}

          {/* Step 2: Create Job */}
          {currentStep === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="mb-6 text-center">
                <h2 className="font-heading text-xl font-bold text-foreground">
                  Crie sua primeira vaga
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Preencha os campos abaixo. Você pode editar depois.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-card)]">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="ob-title">Título da Vaga *</Label>
                    <Input
                      id="ob-title"
                      placeholder="Ex: Analista de Marketing, SDR, Desenvolvedor"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="ob-area">Área</Label>
                      <Input
                        id="ob-area"
                        placeholder="Ex: Marketing, Comercial"
                        value={area}
                        onChange={(e) => setArea(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="ob-location">Localização</Label>
                      <Input
                        id="ob-location"
                        placeholder="Ex: São Paulo, SP"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ob-description">Descrição da Vaga</Label>
                    <Textarea
                      id="ob-description"
                      placeholder="Descreva as responsabilidades e o que você busca no candidato ideal..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={4}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label>Contrato</Label>
                      <Select value={contractType} onValueChange={setContractType}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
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
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          {Constants.public.Enums.experience_level.map((l) => (
                            <SelectItem key={l} value={l}>{l}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Tipo</Label>
                      <Select value={jobType} onValueChange={setJobType}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="aberta">Vaga Aberta</SelectItem>
                          <SelectItem value="banco_talentos">Banco de Talentos</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ob-skills">Habilidades (separadas por vírgula)</Label>
                    <Input
                      id="ob-skills"
                      placeholder="Ex: Excel, Comunicação, Marketing Digital"
                      value={skillsText}
                      onChange={(e) => setSkillsText(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <Label htmlFor="ob-requires-behavioral">Solicitar avaliação comportamental</Label>
                        <p className="text-xs text-muted-foreground">
                          Candidatos responderão um questionário próprio (inspirado em DISC, em desenvolvimento) após o questionário da vaga.
                        </p>
                      </div>
                      <Switch
                        id="ob-requires-behavioral"
                        checked={requiresBehavioralAssessment}
                        onCheckedChange={setRequiresBehavioralAssessment}
                        disabled={!hasPublishedBehavioralVersion}
                      />
                    </div>
                    {!hasPublishedBehavioralVersion && (
                      <p className="flex items-center gap-1 text-xs text-amber-600">
                        <AlertTriangle className="h-3 w-3" />
                        Nenhuma versão do instrumento foi publicada ainda.
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between">
                  <Button variant="ghost" onClick={() => setCurrentStep(1)}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Voltar
                  </Button>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={handleSkip}>
                      Pular
                    </Button>
                    <Button onClick={handleCreateJob} disabled={saving}>
                      {saving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Briefcase className="mr-2 h-4 w-4" />
                      )}
                      Criar Vaga
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 3: Publish */}
          {currentStep === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="text-center"
            >
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10">
                <Rocket className="h-10 w-10 text-primary" />
              </div>
              <h2 className="font-heading text-2xl font-bold text-foreground">
                Vaga criada com sucesso!
              </h2>
              <p className="mx-auto mt-3 max-w-md text-muted-foreground">
                Sua vaga <strong className="text-foreground">{title}</strong> está pronta. Publique agora para que candidatos comecem a se inscrever!
              </p>

              <div className="mx-auto mt-8 max-w-sm rounded-xl border border-border bg-card p-5 text-left shadow-[var(--shadow-card)]">
                <h3 className="font-heading text-base font-semibold text-foreground">{title}</h3>
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {area && <span className="rounded bg-secondary px-2 py-0.5">{area}</span>}
                  {location && <span className="rounded bg-secondary px-2 py-0.5">{location}</span>}
                  {contractType && <span className="rounded bg-secondary px-2 py-0.5">{contractType}</span>}
                  {experienceLevel && <span className="rounded bg-secondary px-2 py-0.5">{experienceLevel}</span>}
                </div>
                {description && (
                  <p className="mt-3 text-sm text-muted-foreground line-clamp-3">{description}</p>
                )}
              </div>

              <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <Button size="lg" onClick={handlePublish} disabled={saving} className="min-w-[200px]">
                  {saving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Rocket className="mr-2 h-4 w-4" />
                  )}
                  Publicar Vaga
                </Button>
                <Button variant="outline" size="lg" onClick={() => navigate("/dashboard")}>
                  <Eye className="mr-2 h-4 w-4" />
                  Ir para o Dashboard
                </Button>
              </div>

              {createdJobId && (
                <p className="mt-4 text-xs text-muted-foreground">
                  Você pode publicar depois em{" "}
                  <button onClick={() => navigate("/gestao-vagas")} className="font-medium text-primary hover:underline">
                    Gestão de Vagas
                  </button>
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default OnboardingEmpresa;
