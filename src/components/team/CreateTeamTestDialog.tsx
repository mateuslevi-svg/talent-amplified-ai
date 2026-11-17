import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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

interface CreateTeamTestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  companyId: string | null;
}

type Phase = "form" | "generating" | "review" | "creating" | "done";
type RoleMode = "fixed" | "self_reported";

function describeError(err: any): string {
  // Postgrest/Supabase errors carry message/code/details/hint — log everything
  // for diagnosis, never credentials (the anon client never has any to leak).
  console.error("[CreateTeamTestDialog] operation failed:", {
    message: err?.message, code: err?.code, details: err?.details, hint: err?.hint,
  });
  if (err?.code === "23502") return "Faltou um dado obrigatório ao salvar (coluna não pode ser vazia). Veja o console para detalhes.";
  if (err?.code === "42501" || err?.code === "PGRST301") return "Sem permissão para criar este teste nesta empresa.";
  return err?.message || "Erro inesperado. Tente novamente.";
}

const CreateTeamTestDialog = ({ open, onOpenChange, onCreated, companyId }: CreateTeamTestDialogProps) => {
  const { user } = useAuth();
  const [phase, setPhase] = useState<Phase>("form");
  const testIdRef = useRef<string>(crypto.randomUUID());

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [sector, setSector] = useState("");
  const [deadline, setDeadline] = useState("");
  const [roleMode, setRoleMode] = useState<RoleMode>("self_reported");
  const [roleTitle, setRoleTitle] = useState("");

  const [profile, setProfile] = useState<GeneratedProfile | null>(null);
  const [responsibilitiesText, setResponsibilitiesText] = useState("");
  const [toolsText, setToolsText] = useState("");
  const [shareLink, setShareLink] = useState<string | null>(null);

  const reset = () => {
    setPhase("form");
    setTitle(""); setDescription(""); setSector(""); setDeadline("");
    setRoleMode("self_reported"); setRoleTitle("");
    setProfile(null); setResponsibilitiesText(""); setToolsText(""); setShareLink(null);
    testIdRef.current = crypto.randomUUID();
  };

  const handleClose = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const createTestRow = async (jobProfileVersionId: string | null) => {
    if (!user) return;
    if (!companyId) {
      toast.error("Nenhuma empresa selecionada. Não é possível criar o teste.");
      setPhase(roleMode === "fixed" ? "review" : "form");
      return;
    }
    setPhase("creating");
    try {
      // Upsert on the client-generated id: if a first attempt actually saved
      // but the response was lost (timeout/connection drop), retrying with
      // the SAME id updates that same row instead of creating a duplicate.
      const { data: test, error } = await supabase
        .from("team_tests" as any)
        .upsert({
          id: testIdRef.current,
          company_id: companyId,
          title: title.trim(),
          description: description.trim() || null,
          sector: sector.trim() || null,
          deadline: deadline ? new Date(deadline).toISOString() : null,
          role_mode: roleMode,
          fixed_role_title: roleMode === "fixed" ? roleTitle.trim() : null,
          job_profile_version_id: jobProfileVersionId,
          created_by: user.id,
        }, { onConflict: "id" })
        .select()
        .single() as any;
      if (error) throw error;

      const link = `${window.location.origin}/teste-equipe?token=${test.share_token}`;
      setShareLink(link);
      setPhase("done");
      onCreated();
    } catch (err) {
      toast.error(describeError(err));
      setPhase(roleMode === "fixed" ? "review" : "form");
    }
  };

  const handleGenerateProfile = async () => {
    if (!roleTitle.trim()) {
      toast.error("Informe o cargo para gerar o perfil.");
      return;
    }
    setPhase("generating");
    try {
      const { data, error } = await supabase.functions.invoke("generate-team-job-profile", {
        body: { role_title: roleTitle },
      });
      if (error) throw error;
      const p = data.profile as GeneratedProfile;
      setProfile(p);
      setResponsibilitiesText((p.responsibilities || []).join("\n"));
      setToolsText((p.tools_knowledge || []).join("\n"));
      setPhase("review");
      if (p.fallback) toast.warning("IA indisponível — revise manualmente os campos abaixo.");
    } catch (err) {
      toast.error(describeError(err) || "Não foi possível gerar o perfil agora. Tente novamente.");
      setPhase("form");
    }
  };

  const handleSubmitForm = () => {
    if (!title.trim()) {
      toast.error("Informe um título para o teste.");
      return;
    }
    if (roleMode === "self_reported") {
      createTestRow(null);
    } else {
      handleGenerateProfile();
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
    setProfile((prev) => prev ? { ...prev, [kind]: [...prev[kind], { name: "", importance: "essencial", observable_criterion: "" }] } : prev);
  };
  const removeSkill = (kind: "hard_skills" | "soft_skills", index: number) => {
    setProfile((prev) => prev ? { ...prev, [kind]: prev[kind].filter((_, i) => i !== index) } : prev);
  };

  const handleApproveProfile = async () => {
    if (!profile || !user) return;
    if (!companyId) {
      toast.error("Nenhuma empresa selecionada. Não é possível criar o teste.");
      setPhase("review");
      return;
    }
    setPhase("creating");
    try {
      const reviewedProfile = {
        ...profile,
        responsibilities: responsibilitiesText.split("\n").map((s) => s.trim()).filter(Boolean),
        tools_knowledge: toolsText.split("\n").map((s) => s.trim()).filter(Boolean),
        hard_skills: profile.hard_skills.filter((s) => s.name.trim()),
        soft_skills: profile.soft_skills.filter((s) => s.name.trim()),
      };
      const { data: version, error: versionError } = await supabase
        .from("team_job_profile_versions" as any)
        .insert({
          company_id: companyId,
          role_title_input: roleTitle.trim(),
          sector: sector.trim() || null,
          generated_by: "gestor",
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
      await createTestRow(version.id);
    } catch (err) {
      toast.error(describeError(err));
      setPhase("review");
    }
  };

  const inviteMessage = shareLink
    ? `Olá! Preparamos uma avaliação de equipe: "${title}". Acesse o link para participar: ${shareLink}`
    : "";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Gerar teste</DialogTitle>
          <DialogDescription>Crie uma rodada de avaliação e compartilhe um único link com os colaboradores.</DialogDescription>
        </DialogHeader>

        {phase === "form" && (
          <div className="space-y-4">
            {!companyId && (
              <div className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
                Nenhuma empresa selecionada para esta conta — não é possível criar um teste agora. Se você é superadmin, acesse esta página a partir do contexto de uma empresa específica.
              </div>
            )}
            <div><Label>Título *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Avaliação da equipe — Novembro/2026" /></div>
            <div><Label>Descrição / orientação para os participantes</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Setor (opcional)</Label><Input value={sector} onChange={(e) => setSector(e.target.value)} /></div>
              <div><Label>Prazo (opcional)</Label><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></div>
            </div>
            <div>
              <Label>Configuração do cargo</Label>
              <RadioGroup value={roleMode} onValueChange={(v) => setRoleMode(v as RoleMode)} className="mt-2 space-y-2">
                <label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm">
                  <RadioGroupItem value="fixed" className="mt-0.5" />
                  <span><strong className="text-foreground">Cargo definido por você</strong> — todos os participantes serão avaliados para o mesmo cargo.</span>
                </label>
                <label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm">
                  <RadioGroupItem value="self_reported" className="mt-0.5" />
                  <span><strong className="text-foreground">Cada colaborador informa seu cargo atual</strong> — um único link pode ser usado por pessoas de diferentes funções.</span>
                </label>
              </RadioGroup>
            </div>
            {roleMode === "fixed" && (
              <div><Label>Cargo *</Label><Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="Ex: Analista de operações" /></div>
            )}
            <div className="flex justify-end pt-2">
              <Button onClick={handleSubmitForm} disabled={!companyId}>
                {roleMode === "fixed" ? <><Sparkles className="mr-2 h-4 w-4" />Gerar perfil com IA</> : "Criar teste"}
              </Button>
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
            <div><Label>Título interpretado</Label><Input value={profile.title_interpreted} onChange={(e) => setProfile({ ...profile, title_interpreted: e.target.value })} /></div>
            <div><Label>Objetivo do cargo</Label><Textarea value={profile.objective} onChange={(e) => setProfile({ ...profile, objective: e.target.value })} /></div>
            <div><Label>Responsabilidades (uma por linha)</Label><Textarea rows={4} value={responsibilitiesText} onChange={(e) => setResponsibilitiesText(e.target.value)} /></div>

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

            <div><Label>Ferramentas e conhecimentos (um por linha)</Label><Textarea rows={3} value={toolsText} onChange={(e) => setToolsText(e.target.value)} /></div>
            <div><Label>Experiência esperada</Label><Textarea value={profile.expected_experience} onChange={(e) => setProfile({ ...profile, expected_experience: e.target.value })} /></div>

            {profile.assumptions?.length > 0 && (
              <div className="rounded-lg bg-amber-400/10 p-3 text-xs text-amber-700">
                <p className="font-semibold">Premissas assumidas pela IA:</p>
                <ul className="mt-1 list-disc pl-4">{profile.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setPhase("form")}>Voltar</Button>
              <Button onClick={handleApproveProfile} disabled={!companyId}>Aprovar perfil e criar teste</Button>
            </div>
          </div>
        )}

        {phase === "creating" && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Criando teste...</p>
          </div>
        )}

        {phase === "done" && shareLink && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
            <p className="text-sm font-semibold text-foreground">Teste "{title}" criado</p>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/30 p-2">
              <Input readOnly value={shareLink} className="text-xs" />
              <Button type="button" size="icon" variant="outline" onClick={() => { navigator.clipboard.writeText(shareLink); toast.success("Link copiado!"); }}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex justify-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => window.open(shareLink, "_blank")}>Abrir página do teste</Button>
              <Button type="button" variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(inviteMessage); toast.success("Mensagem copiada!"); }}>
                <Copy className="mr-2 h-3.5 w-3.5" />Copiar mensagem de convite
              </Button>
            </div>
            <div className="flex justify-end pt-2">
              <Button onClick={() => handleClose(false)}>Concluir</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CreateTeamTestDialog;
