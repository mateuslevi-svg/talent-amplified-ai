import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Upload, X, FileText, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { calculateSkillScore } from "@/lib/skillScore";

const TECHNICAL_LEVELS = [
  { value: "nenhum", label: "Não possuo conhecimento" },
  { value: "iniciante", label: "Iniciante" },
  { value: "intermediario", label: "Intermediário" },
  { value: "avancado", label: "Avançado" },
] as const;

const BEHAVIORAL_LEVELS = [
  { value: "baixo", label: "Baixo" },
  { value: "medio", label: "Médio" },
  { value: "alto", label: "Alto" },
  { value: "muito_alto", label: "Muito alto" },
] as const;

const SOFT_SKILLS = new Set([
  "comunicação", "liderança", "proatividade", "organização",
  "trabalho em equipe", "criatividade", "pensamento estratégico",
  "perfil analítico", "adaptabilidade", "gestão de tempo",
  "relacionamento interpessoal", "empatia", "resiliência",
  "colaboração", "flexibilidade", "iniciativa", "ética",
  "responsabilidade", "comprometimento", "negociação",
]);

const isBehavioral = (skill: string) =>
  SOFT_SKILLS.has(skill.toLowerCase().trim());

const getSkillQuestion = (skill: string) =>
  isBehavioral(skill)
    ? `Como você avalia sua habilidade em ${skill}?`
    : `Qual seu nível de conhecimento em ${skill}?`;

const getSkillLevels = (skill: string) =>
  isBehavioral(skill) ? BEHAVIORAL_LEVELS : TECHNICAL_LEVELS;

const ACCEPTED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const ACCEPTED_EXTENSIONS = ".pdf,.doc,.docx";
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

interface SkillResponse {
  skill_name: string;
  skill_level: string;
  skill_type: "technical" | "behavioral";
}

interface ApplicationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  jobTitle: string;
  companyName: string;
  skills: string[];
  userId: string;
}

const ApplicationModal = ({
  open,
  onOpenChange,
  jobId,
  jobTitle,
  companyName,
  skills,
  userId,
}: ApplicationModalProps) => {
  const [coverLetter, setCoverLetter] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [skillResponses, setSkillResponses] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clean/normalize skills
  const validSkills = (skills || [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .filter((s, i, arr) => arr.indexOf(s) === i); // deduplicate

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrors((prev) => ({ ...prev, resume: "Formato não permitido. Envie PDF, DOC ou DOCX." }));
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setErrors((prev) => ({ ...prev, resume: "O arquivo deve ter no máximo 10 MB." }));
      return;
    }

    setResumeFile(file);
    setErrors((prev) => {
      const { resume, ...rest } = prev;
      return rest;
    });
  };

  const removeFile = () => {
    setResumeFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const setSkillLevel = (skill: string, level: string) => {
    setSkillResponses((prev) => ({ ...prev, [skill]: level }));
    setErrors((prev) => {
      const { [`skill_${skill}`]: _, ...rest } = prev;
      return rest;
    });
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!resumeFile) {
      newErrors.resume = "O currículo é obrigatório.";
    }

    validSkills.forEach((skill) => {
      if (!skillResponses[skill]) {
        newErrors[`skill_${skill}`] = "Selecione seu nível.";
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setSubmitting(true);
    try {
      // 1. Check for duplicate application
      const { data: existing } = await supabase
        .from("applications")
        .select("id")
        .eq("job_id", jobId)
        .eq("candidate_id", userId)
        .maybeSingle();

      if (existing) {
        toast.error("Você já se candidatou a esta vaga.");
        onOpenChange(false);
        return;
      }

      // 2. Upload resume
      const fileExt = resumeFile!.name.split(".").pop() || "pdf";
      const filePath = `${userId}/${jobId}_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("resumes")
        .upload(filePath, resumeFile!, { upsert: false });

      if (uploadError) throw new Error("Erro ao enviar currículo: " + uploadError.message);

      // 3. Build skill responses array
      const skillResponsesArray: SkillResponse[] = validSkills.map((skill) => ({
        skill_name: skill,
        skill_level: skillResponses[skill] || (isBehavioral(skill) ? "baixo" : "nenhum"),
        skill_type: isBehavioral(skill) ? "behavioral" : "technical",
      }));

      // 4. Calculate skill score
      const scoreBreakdown = calculateSkillScore(skillResponsesArray);

      // 5. Insert application
      const { error: insertError } = await supabase.from("applications").insert({
        job_id: jobId,
        candidate_id: userId,
        cover_letter: coverLetter.trim() || null,
        resume_snapshot_url: filePath,
        skill_responses: skillResponsesArray,
        ai_score: scoreBreakdown.score_total,
        ai_analysis: {
          score: scoreBreakdown.score_total,
          score_tecnico: scoreBreakdown.score_tecnico,
          score_comportamental: scoreBreakdown.score_comportamental,
          score_base: scoreBreakdown.score_base,
          total_skills_avaliadas: scoreBreakdown.total_skills_avaliadas,
          type: "skill_score",
        },
        stage: "candidatura_recebida",
      } as any);

      if (insertError) throw insertError;

      toast.success("Candidatura enviada com sucesso!");
      resetForm();
      onOpenChange(false);
    } catch (err: any) {
      console.error("[ApplicationModal] Error:", err);
      toast.error(err.message || "Erro ao enviar candidatura.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCoverLetter("");
    setResumeFile(null);
    setSkillResponses({});
    setErrors({});
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = (value: boolean) => {
    if (!value) resetForm();
    onOpenChange(value);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg">
            Candidatar-se: {jobTitle}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">Empresa: {companyName}</p>
        </DialogHeader>

        <div className="space-y-6 pt-2">
          {/* Resume Upload */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <FileText className="h-4 w-4" />
              Anexar currículo <span className="text-destructive">*</span>
            </label>
            <p className="mb-2 text-xs text-muted-foreground">
              Formatos aceitos: PDF, DOC, DOCX · Máximo: 10 MB
            </p>

            {!resumeFile ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border bg-secondary/30 px-4 py-6 transition-colors hover:border-primary/40 hover:bg-secondary/50"
              >
                <Upload className="h-6 w-6 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">
                  Clique para selecionar o arquivo
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                <FileText className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{resumeFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(resumeFile.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={removeFile}
                  className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS}
              onChange={handleFileChange}
              className="hidden"
            />

            {errors.resume && (
              <p className="mt-1.5 flex items-center gap-1 text-xs text-destructive">
                <AlertCircle className="h-3.5 w-3.5" />
                {errors.resume}
              </p>
            )}
          </div>

          {/* Dynamic Skill Questions */}
          {validSkills.length > 0 && (
            <div>
              <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Avaliação rápida de habilidades
              </h3>
              <p className="mb-4 text-xs text-muted-foreground">
                Responda com sinceridade seu nível em cada habilidade.
              </p>

              <div className="space-y-3">
                {validSkills.map((skill) => {
                  const levels = getSkillLevels(skill);
                  return (
                    <div key={skill} className="rounded-lg border border-border bg-card p-3">
                      <label className="mb-1.5 block text-sm font-medium text-foreground">
                        {getSkillQuestion(skill)}
                      </label>
                      <Select
                        value={skillResponses[skill] || ""}
                        onValueChange={(val) => setSkillLevel(skill, val)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecione seu nível" />
                        </SelectTrigger>
                        <SelectContent>
                          {levels.map((level) => (
                            <SelectItem key={level.value} value={level.value}>
                              {level.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {errors[`skill_${skill}`] && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-destructive">
                          <AlertCircle className="h-3 w-3" />
                          {errors[`skill_${skill}`]}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Cover Letter */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Carta de apresentação <span className="text-muted-foreground font-normal">(opcional)</span>
            </label>
            <Textarea
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              rows={4}
              placeholder="Conte resumidamente por que você acredita que combina com esta vaga..."
              maxLength={2000}
            />
            <p className="mt-1 text-right text-xs text-muted-foreground">
              {coverLetter.length}/2000
            </p>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="outline" onClick={() => handleClose(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Enviando...
                </>
              ) : (
                "Enviar candidatura"
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ApplicationModal;
