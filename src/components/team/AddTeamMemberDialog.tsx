import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Sparkles, Plus, Trash2, Copy, CheckCircle2 } from "lucide-react";

interface SkillRow {
  name: string;
  importance: "essencial" | "desejavel";
  observable_criterion: string;
}

interface GeneratedProfile {
  title_interpreted: string;
  objective: string;
  responsibilities: string[];
  hard_skills: SkillRow[];
  soft_skills: SkillRow[];
  tools_knowledge: string[];
  expected_experience: string;
  clarifying_questions: string[];
  assumptions: string[];
  fallback?: boolean;
}

interface AddTeamMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

type Phase = "form" | "generating" | "review" | "creating" | "invite";

const emptySkill: SkillRow = { name: "", importance: "essencial", observable_criterion: "" };

const AddTeamMemberDialog = ({ open, onOpenChange, onCreated }: AddTeamMemberDialogProps) => {
  const { user } = useAuth();
  const [phase, setPhase] = useState<Phase>("form");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [sector, setSector] = useState("");
  const [timeInRole, setTimeInRole] = useState("");
  const [activitiesDescription, setActivitiesDescription] = useState("");
  const [contextNotes, setContextNotes] = useState("");

  const [profile, setProfile] = useState<GeneratedProfile | null>(null);
  const [responsibilitiesText, setResponsibilitiesText] = useState("");
  const [toolsText, setToolsText] = useState("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const reset = () => {
    setPhase("form");
    setFullName(""); setEmail(""); setPhone(""); setRoleTitle(""); setSector("");
    setTimeInRole(""); setActivitiesDescription(""); setContextNotes("");
    setProfile(null); setResponsibilitiesText(""); setToolsText(""); setInviteLink(null);
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleGenerate = async () => {
    if (!fullName.trim() || !roleTitle.trim()) {
      toast.error("Nome e cargo atual são obrigatórios.");
      return;
    }
    setPhase("generating");
    try {
      const { data, error } = await supabase.functions.invoke("generate-team-job-profile", {
        body: { role_title: roleTitle, sector, time_in_role: timeInRole, activities_description: activitiesDescription, context_notes: contextNotes },
      });
      if (error) throw error;
      const p = data.profile as GeneratedProfile;
      setProfile(p);
      setResponsibilitiesText((p.responsibilities || []).join("\n"));
      setToolsText((p.tools_knowledge || []).join("\n"));
      setPhase("review");
      if (p.fallback) toast.warning("IA indisponível — gere um perfil manualmente revisando os campos abaixo.");
    } catch (err) {
      console.error("generate-team-job-profile failed:", err);
      toast.error("Não foi possível gerar o perfil agora. Tente novamente.");
      setPhase("form");
    }
  };

  const updateSkill = (kind: "hard_skills" | "soft_skills", index: number, patch: Partial<SkillRow>) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const list = [...prev[kind]];
      list[index] = { ...list[index], ...patch };
      return { ...prev, [kind]: list };
    });
  };
  const addSkill = (kind: "hard_skills" | "soft_skills") => {
    setProfile((prev) => prev ? { ...prev, [kind]: [...prev[kind], { ...emptySkill }] } : prev);
  };
  const removeSkill = (kind: "hard_skills" | "soft_skills", index: number) => {
    setProfile((prev) => prev ? { ...prev, [kind]: prev[kind].filter((_, i) => i !== index) } : prev);
  };

  const handleApprove = async () => {
    if (!profile || !user) return;
    setPhase("creating");
    try {
      const reviewedProfile = {
        ...profile,
        responsibilities: responsibilitiesText.split("\n").map((s) => s.trim()).filter(Boolean),
        tools_knowledge: toolsText.split("\n").map((s) => s.trim()).filter(Boolean),
        hard_skills: profile.hard_skills.filter((s) => s.name.trim()),
        soft_skills: profile.soft_skills.filter((s) => s.name.trim()),
      };

      const { data: member, error: memberError } = await supabase
        .from("team_members" as any)
        .insert({ full_name: fullName.trim(), email: email.trim() || null, phone: phone.trim() || null, sector: sector.trim() || null, created_by: user.id })
        .select()
        .single() as any;
      if (memberError) throw memberError;

      const { data: version, error: versionError } = await supabase
        .from("team_job_profile_versions" as any)
        .insert({
          team_member_id: member.id,
          role_title_input: roleTitle.trim(),
          sector: sector.trim() || null,
          time_in_role: timeInRole.trim() || null,
          activities_description: activitiesDescription.trim() || null,
          context_notes: contextNotes.trim() || null,
          ai_profile: profile,
          reviewed_profile: reviewedProfile,
          assumptions: profile.assumptions || [],
          status: "approved",
          created_by: user.id,
          approved_at: new Date().toISOString(),
          approved_by: user.id,
        })
        .select()
        .single() as any;
      if (versionError) throw versionError;

      const { data: evaluation, error: evalError } = await supabase
        .from("team_evaluations" as any)
        .insert({ team_member_id: member.id, job_profile_version_id: version.id, status: "draft", created_by: user.id })
        .select()
        .single() as any;
      if (evalError) throw evalError;

      if (!email.trim()) {
        toast.success("Colaborador e perfil criados. Informe um e-mail depois para gerar o convite.");
        onCreated();
        handleClose(false);
        return;
      }

      const { data: invite, error: inviteError } = await supabase
        .from("team_evaluation_invites" as any)
        .insert({ evaluation_id: evaluation.id, email: email.trim(), created_by: user.id })
        .select()
        .single() as any;
      if (inviteError) throw inviteError;

      await supabase.from("team_evaluations" as any).update({ status: "invite_sent" }).eq("id", evaluation.id);

      const link = `${window.location.origin}/avaliacao-equipe?token=${invite.token}`;
      setInviteLink(link);
      setPhase("invite");
      onCreated();
    } catch (err) {
      console.error("approve profile failed:", err);
      toast.error("Não foi possível criar a avaliação agora.");
      setPhase("review");
    }
  };

  const inviteMessage = inviteLink
    ? `Olá, ${fullName}! Preparamos uma avaliação de perfil para o seu cargo atual (${roleTitle}). Acesse o link para responder: ${inviteLink}`
    : "";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adicionar colaborador</DialogTitle>
          <DialogDescription>Cadastre os dados do colaborador e gere um perfil de referência do cargo com IA.</DialogDescription>
        </DialogHeader>

        {phase === "form" && (
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>E-mail</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div><Label>Telefone/contato</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            </div>
            <div><Label>Cargo atual *</Label><Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="Ex: Analista de operações" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Setor (opcional)</Label><Input value={sector} onChange={(e) => setSector(e.target.value)} /></div>
              <div><Label>Tempo no cargo (opcional)</Label><Input value={timeInRole} onChange={(e) => setTimeInRole(e.target.value)} placeholder="Ex: 1 ano e meio" /></div>
            </div>
            <div><Label>Atividades reais (opcional)</Label><Textarea value={activitiesDescription} onChange={(e) => setActivitiesDescription(e.target.value)} /></div>
            <div><Label>Contexto adicional (opcional)</Label><Textarea value={contextNotes} onChange={(e) => setContextNotes(e.target.value)} placeholder="Porte da operação, equipe, responsabilidades..." /></div>
            <div className="flex justify-end pt-2">
              <Button onClick={handleGenerate}><Sparkles className="mr-2 h-4 w-4" />Gerar perfil com IA</Button>
            </div>
          </div>
        )}

        {phase === "generating" && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Gerando proposta de perfil para "{roleTitle}"...</p>
          </div>
        )}

        {phase === "review" && profile && (
          <div className="space-y-4">
            <div>
              <Label>Título interpretado</Label>
              <Input value={profile.title_interpreted} onChange={(e) => setProfile({ ...profile, title_interpreted: e.target.value })} />
            </div>
            <div>
              <Label>Objetivo do cargo</Label>
              <Textarea value={profile.objective} onChange={(e) => setProfile({ ...profile, objective: e.target.value })} />
            </div>
            <div>
              <Label>Responsabilidades (uma por linha)</Label>
              <Textarea rows={4} value={responsibilitiesText} onChange={(e) => setResponsibilitiesText(e.target.value)} />
            </div>

            {(["hard_skills", "soft_skills"] as const).map((kind) => (
              <div key={kind}>
                <Label>{kind === "hard_skills" ? "Hard skills" : "Soft skills"}</Label>
                <div className="mt-1 space-y-2">
                  {profile[kind].map((s, i) => (
                    <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-start gap-2 rounded-lg border border-border p-2">
                      <Input placeholder="Nome da competência" value={s.name} onChange={(e) => updateSkill(kind, i, { name: e.target.value })} />
                      <Select value={s.importance} onValueChange={(v) => updateSkill(kind, i, { importance: v as any })}>
                        <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="essencial">Essencial</SelectItem>
                          <SelectItem value="desejavel">Desejável</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input placeholder="Critério observável" value={s.observable_criterion} onChange={(e) => updateSkill(kind, i, { observable_criterion: e.target.value })} />
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeSkill(kind, i)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={() => addSkill(kind)}><Plus className="mr-1 h-3.5 w-3.5" />Adicionar competência</Button>
                </div>
              </div>
            ))}

            <div>
              <Label>Ferramentas e conhecimentos (um por linha)</Label>
              <Textarea rows={3} value={toolsText} onChange={(e) => setToolsText(e.target.value)} />
            </div>
            <div>
              <Label>Experiência esperada</Label>
              <Textarea value={profile.expected_experience} onChange={(e) => setProfile({ ...profile, expected_experience: e.target.value })} />
            </div>

            {profile.assumptions?.length > 0 && (
              <div className="rounded-lg bg-amber-400/10 p-3 text-xs text-amber-700">
                <p className="font-semibold">Premissas assumidas pela IA:</p>
                <ul className="mt-1 list-disc pl-4">{profile.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </div>
            )}
            {profile.clarifying_questions?.length > 0 && (
              <div className="rounded-lg bg-secondary/40 p-3 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">Perguntas para esclarecer pontos ambíguos:</p>
                <ul className="mt-1 list-disc pl-4">{profile.clarifying_questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setPhase("form")}>Voltar</Button>
              <Button onClick={handleApprove}>Aprovar perfil e criar avaliação</Button>
            </div>
          </div>
        )}

        {phase === "creating" && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Criando avaliação e convite...</p>
          </div>
        )}

        {phase === "invite" && inviteLink && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
            <p className="text-sm font-semibold text-foreground">Convite criado para {fullName}</p>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/30 p-2">
              <Input readOnly value={inviteLink} className="text-xs" />
              <Button type="button" size="icon" variant="outline" onClick={() => { navigator.clipboard.writeText(inviteLink); toast.success("Link copiado!"); }}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <Textarea readOnly rows={3} value={inviteMessage} className="text-left text-xs" />
            <Button type="button" variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(inviteMessage); toast.success("Mensagem copiada!"); }}>
              <Copy className="mr-2 h-3.5 w-3.5" />Copiar mensagem para encaminhar
            </Button>
            <div className="flex justify-end pt-2">
              <Button onClick={() => handleClose(false)}>Concluir</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AddTeamMemberDialog;
