import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";

interface TeamTestIdentificationFormProps {
  shareToken: string;
  roleMode: "fixed" | "self_reported";
  fixedRoleTitle: string | null;
  defaults: { full_name?: string; email?: string; phone?: string; sector?: string };
  onDone: (state: any) => void;
}

const TeamTestIdentificationForm = ({ shareToken, roleMode, fixedRoleTitle, defaults, onDone }: TeamTestIdentificationFormProps) => {
  const [fullName, setFullName] = useState(defaults.full_name || "");
  const [email, setEmail] = useState(defaults.email || "");
  const [phone, setPhone] = useState(defaults.phone || "");
  const [sector, setSector] = useState(defaults.sector || "");
  const [roleTitle, setRoleTitle] = useState("");
  const [timeInRole, setTimeInRole] = useState("");
  const [activitiesDescription, setActivitiesDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!fullName.trim()) {
      toast.error("Informe seu nome.");
      return;
    }
    if (roleMode === "self_reported" && !roleTitle.trim()) {
      toast.error("Informe seu cargo atual.");
      return;
    }
    setSubmitting(true);
    try {
      let aiProfile: any = null;
      if (roleMode === "self_reported") {
        setStatusMsg("Gerando perfil de referência para o seu cargo...");
        const { data, error } = await supabase.functions.invoke("generate-team-job-profile", {
          body: {
            role_title: roleTitle, sector, time_in_role: timeInRole,
            activities_description: activitiesDescription, test_share_token: shareToken,
          },
        });
        if (error) throw error;
        aiProfile = data.profile;
      }

      setStatusMsg("Registrando sua participação...");
      const { data: state, error: startError } = await (supabase.rpc as any)("start_team_test_participation", {
        p_share_token: shareToken,
        p_full_name: fullName.trim(),
        p_email: email.trim() || null,
        p_phone: phone.trim() || null,
        p_sector: sector.trim() || null,
        p_role_title: roleMode === "fixed" ? fixedRoleTitle : roleTitle.trim(),
        p_time_in_role: timeInRole.trim() || null,
        p_activities_description: activitiesDescription.trim() || null,
        p_profile_confirmation: { confirmed: false },
        p_ai_profile: aiProfile,
      });
      if (startError) throw startError;
      onDone(state);
    } catch (err: any) {
      console.error("start participation failed:", err);
      const msg = err?.message || "";
      if (msg.includes("test_closed")) {
        toast.error("Este teste foi encerrado.");
      } else {
        toast.error("Não foi possível iniciar a avaliação agora. Tente novamente.");
      }
    } finally {
      setSubmitting(false);
      setStatusMsg(null);
    }
  };

  if (submitting) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">{statusMsg || "Processando..."}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-6">
      <h2 className="font-heading text-lg font-bold text-foreground">Antes de começar</h2>
      <p className="text-sm text-muted-foreground">Confirme seus dados para iniciar a avaliação.</p>

      <div><Label>Nome *</Label><Input value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label>E-mail</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><Label>Telefone/contato</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      </div>
      <div><Label>Setor</Label><Input value={sector} onChange={(e) => setSector(e.target.value)} /></div>

      {roleMode === "fixed" ? (
        <div className="rounded-lg bg-secondary/30 p-3 text-sm">
          <p className="text-xs text-muted-foreground">Cargo avaliado neste teste</p>
          <p className="font-medium text-foreground">{fixedRoleTitle}</p>
        </div>
      ) : (
        <div><Label>Seu cargo atual *</Label><Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="Ex: Analista de operações" /></div>
      )}
      <div><Label>Tempo no cargo (opcional)</Label><Input value={timeInRole} onChange={(e) => setTimeInRole(e.target.value)} placeholder="Ex: 1 ano e meio" /></div>
      <div><Label>Atividades que você executa (opcional, ajuda a IA a gerar perguntas mais precisas)</Label><Textarea value={activitiesDescription} onChange={(e) => setActivitiesDescription(e.target.value)} /></div>

      <div className="flex justify-end pt-2">
        <Button onClick={handleSubmit}>Continuar</Button>
      </div>
    </div>
  );
};

export default TeamTestIdentificationForm;
