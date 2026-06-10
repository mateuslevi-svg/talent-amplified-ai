import { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { User, GraduationCap, Briefcase, Wrench, Upload, ClipboardList, ChevronRight, ChevronLeft, Check, CheckCircle2, AlertCircle } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import PortalHeader from "@/components/portal/PortalHeader";
import AssessmentForm, { calculateScores } from "@/components/profile/AssessmentForm";
import { validateProfile, type ProfileFormErrors } from "@/lib/profileValidation";

const STEPS = [
  { id: "pessoal", label: "Dados Pessoais", icon: User },
  { id: "formacao", label: "Formação", icon: GraduationCap },
  { id: "experiencia", label: "Experiência", icon: Briefcase },
  { id: "habilidades", label: "Habilidades", icon: Wrench },
  { id: "curriculo", label: "Currículo", icon: Upload },
  { id: "avaliacao", label: "Avaliação", icon: ClipboardList },
];

interface Education {
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string;
}

interface Experience {
  company_name: string;
  title: string;
  location: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  description: string;
}

const MeuPerfil = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [validationErrors, setValidationErrors] = useState<ProfileFormErrors>({});

  // Personal
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [bio, setBio] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");

  // Education
  const [educations, setEducations] = useState<Education[]>([]);

  // Experience
  const [experiences, setExperiences] = useState<Experience[]>([]);

  // Skills
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");

  // Languages
  const [languages, setLanguages] = useState<{ language: string; proficiency: string }[]>([]);

  // Resume
  const [resumeUrl, setResumeUrl] = useState<string | null>(null);
  const [resumeFileName, setResumeFileName] = useState("");

  // Assessment
  const [assessmentResponses, setAssessmentResponses] = useState<Record<string, string>>({});
  const [assessmentCompleted, setAssessmentCompleted] = useState(false);
  const [assessmentScores, setAssessmentScores] = useState<ReturnType<typeof calculateScores> | null>(null);

  const redirectAfterComplete = searchParams.get("redirect");
  const cameFromProfileBlock = searchParams.get("fromProfileBlock") === "true";

  // Auth redirect handled by ProtectedRoute in App.tsx

  useEffect(() => {
    if (user) loadProfile();
  }, [user]);

  const loadProfile = async () => {
    if (!user) return;
    try {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        throw profileError;
      }

      if (!profile) {
        const { error: createProfileError } = await supabase.from("profiles").upsert({
          id: user.id,
          email: user.email || null,
          updated_at: new Date().toISOString(),
        });

        if (createProfileError) {
          throw createProfileError;
        }
      } else {
        setFullName(profile.full_name || "");
        setPhone(profile.phone || "");
        setCity(profile.city || "");
        setLinkedinUrl(profile.linkedin_url || "");
        setPortfolioUrl(profile.portfolio_url || "");
        setBio(profile.bio || "");
        setResumeUrl(profile.resume_url || null);
        setWhatsapp(profile.whatsapp || "");
        setInstagram(profile.instagram || "");
      }

      const { data: eduData } = await supabase.from("candidate_education").select("*").eq("user_id", user.id);
      if (eduData?.length) setEducations(eduData.map(e => ({
        institution: e.institution || "",
        degree: e.degree || "",
        field_of_study: e.field_of_study || "",
        start_date: e.start_date || "",
        end_date: e.end_date || "",
      })));

      const { data: expData } = await supabase.from("candidate_experience").select("*").eq("user_id", user.id);
      if (expData?.length) setExperiences(expData.map(e => ({
        company_name: e.company_name || "",
        title: e.title || "",
        location: e.location || "",
        start_date: e.start_date || "",
        end_date: e.end_date || "",
        is_current: e.is_current || false,
        description: e.description || "",
      })));

      const { data: skillData } = await supabase.from("candidate_skills").select("skill_name").eq("user_id", user.id);
      if (skillData?.length) setSkills(skillData.map((s) => s.skill_name));

      const { data: langData } = await supabase.from("candidate_languages").select("*").eq("user_id", user.id);
      if (langData?.length) setLanguages(langData.map(l => ({
        language: l.language || "",
        proficiency: l.proficiency || "",
      })));

      // Load assessment
      const { data: assessData } = await supabase.from("candidate_assessments" as any).select("*").eq("user_id", user.id).maybeSingle();
      if (assessData) {
        const ad = assessData as any;
        setAssessmentResponses((ad.responses as Record<string, string>) || {});
        if (ad.score_total && ad.score_total > 0) {
          setAssessmentCompleted(true);
          setAssessmentScores({
            score_profissional: Number(ad.score_profissional) || 0,
            score_habilidades: Number(ad.score_habilidades) || 0,
            score_comportamento: Number(ad.score_comportamento) || 0,
            score_total: Number(ad.score_total) || 0,
            recommendation: ad.recommendation || "",
            profile_summary: ad.profile_summary || "",
          });
        }
      }
    } catch (err) {
      console.error("Error loading profile:", err);
    }
  };

  const saveProfile = useCallback(async (silent = false) => {
    if (!user) return false;
    if (!silent) {
      setSaving(true);
      const { success, errors: valErrors } = validateProfile({
        fullName, phone, city, linkedinUrl, portfolioUrl, whatsapp, instagram, bio,
      });
      setValidationErrors(valErrors);
      if (!success) {
        toast.error("Corrija os campos destacados antes de salvar.");
        setSaving(false);
        // Navigate to personal data step if errors are there
        if (valErrors.fullName || valErrors.city || valErrors.whatsapp || valErrors.instagram || valErrors.bio || valErrors.phone || valErrors.linkedinUrl || valErrors.portfolioUrl) {
          setStep(0);
        }
        return false;
      }
    }

    try {
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: user.id,
        email: user.email || null,
        full_name: fullName || null,
        phone: phone || null,
        city: city || null,
        linkedin_url: linkedinUrl || null,
        portfolio_url: portfolioUrl || null,
        bio: bio || null,
        resume_url: resumeUrl || null,
        whatsapp: whatsapp || null,
        instagram: instagram || null,
        updated_at: new Date().toISOString(),
      });

      if (profileError) {
        console.error("Profile update error:", profileError);
        throw new Error("Erro ao salvar dados pessoais: " + profileError.message);
      }

      const { error: delEduError } = await supabase.from("candidate_education").delete().eq("user_id", user.id);
      if (delEduError) {
        console.error("Delete education error:", delEduError);
        throw new Error("Erro ao atualizar formação: " + delEduError.message);
      }

      if (educations.length > 0) {
        const validEducations = educations.filter(e => e.institution.trim() && e.degree.trim());
        if (validEducations.length > 0) {
          const { error: eduError } = await supabase.from("candidate_education").insert(
            validEducations.map((e) => ({ institution: e.institution, degree: e.degree, field_of_study: e.field_of_study || null, start_date: e.start_date || null, end_date: e.end_date || null, user_id: user.id }))
          );
          if (eduError) {
            console.error("Education insert error:", eduError);
            throw new Error("Erro ao salvar formação: " + eduError.message);
          }
        }
      }

      const { error: delExpError } = await supabase.from("candidate_experience").delete().eq("user_id", user.id);
      if (delExpError) {
        console.error("Delete experience error:", delExpError);
        throw new Error("Erro ao atualizar experiência: " + delExpError.message);
      }

      if (experiences.length > 0) {
        const validExperiences = experiences.filter(e => e.company_name.trim() && e.title.trim());
        if (validExperiences.length > 0) {
          const { error: expError } = await supabase.from("candidate_experience").insert(
            validExperiences.map((e) => ({ company_name: e.company_name, title: e.title, location: e.location || null, start_date: e.start_date || null, end_date: e.end_date || null, is_current: e.is_current, description: e.description || null, user_id: user.id }))
          );
          if (expError) {
            console.error("Experience insert error:", expError);
            throw new Error("Erro ao salvar experiência: " + expError.message);
          }
        }
      }

      const { error: delSkillError } = await supabase.from("candidate_skills").delete().eq("user_id", user.id);
      if (delSkillError) {
        console.error("Delete skills error:", delSkillError);
        throw new Error("Erro ao atualizar habilidades: " + delSkillError.message);
      }

      if (skills.length > 0) {
        const { error: skillError } = await supabase.from("candidate_skills").insert(
          skills.map((s) => ({ user_id: user.id, skill_name: s }))
        );
        if (skillError) {
          console.error("Skills insert error:", skillError);
          throw new Error("Erro ao salvar habilidades: " + skillError.message);
        }
      }

      const { error: delLangError } = await supabase.from("candidate_languages").delete().eq("user_id", user.id);
      if (delLangError) {
        console.error("Delete languages error:", delLangError);
        throw new Error("Erro ao atualizar idiomas: " + delLangError.message);
      }

      if (languages.length > 0) {
        const { error: langError } = await supabase.from("candidate_languages").insert(
          languages.map((l) => ({ language: l.language, proficiency: l.proficiency || null, user_id: user.id }))
        );
        if (langError) {
          console.error("Languages insert error:", langError);
          throw new Error("Erro ao salvar idiomas: " + langError.message);
        }
      }

      await loadProfile();
      if (!silent) toast.success("Perfil salvo com sucesso!");
      return true;
    } catch (err: any) {
      console.error("Error saving profile:", err);
      if (!silent) toast.error(err.message || "Erro ao salvar perfil");
      return false;
    } finally {
      if (!silent) setSaving(false);
    }
  }, [user, fullName, phone, city, linkedinUrl, portfolioUrl, bio, resumeUrl, whatsapp, instagram, educations, experiences, skills, languages]);

  // Auto-save when navigating away from the page
  useEffect(() => {
    const handleBeforeUnload = () => {
      saveProfile(true);
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [saveProfile]);

  // Auto-save when changing steps
  const changeStep = (newStep: number) => {
    saveProfile(true).catch(() => {});
    setStep(newStep);
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Arquivo deve ter no máximo 10MB");
      return;
    }
    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Formato não permitido. Envie PDF, DOC ou DOCX.");
      return;
    }

    setUploading(true);
    try {
      const filePath = `${user.id}/${Date.now()}_${file.name}`;
      const { error } = await supabase.storage.from("resumes").upload(filePath, file);
      if (error) throw error;

      // Store the relative path (not public URL) since bucket is private
      // This ensures consistency with ApplicationModal and signed URL generation in ATS
      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          resume_url: filePath,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      if (profileError) {
        throw profileError;
      }

      setResumeUrl(filePath);
      setResumeFileName(file.name);
      await loadProfile();
      toast.success("Currículo enviado!");
    } catch (err) {
      console.error("Resume upload error:", err);
      toast.error("Erro ao enviar currículo: " + (err.message || "Tente novamente"));
    } finally {
      setUploading(false);
    }
  };

  const handleFinalizeCadastro = async () => {
    const saved = await saveProfile(false);
    if (!saved) return;

    if (cameFromProfileBlock && redirectAfterComplete) {
      toast.success("Cadastro concluído! Você foi redirecionado para as vagas.");
      navigate(redirectAfterComplete, { replace: true });
      return;
    }

    navigate("/", { replace: true });
  };

  const addEducation = () => {
    setEducations([...educations, { institution: "", degree: "", field_of_study: "", start_date: "", end_date: "" }]);
  };

  const updateEducation = (i: number, field: keyof Education, value: string) => {
    const updated = [...educations];
    updated[i] = { ...updated[i], [field]: value };
    setEducations(updated);
  };

  const removeEducation = (i: number) => setEducations(educations.filter((_, idx) => idx !== i));

  const addExperience = () => {
    setExperiences([...experiences, { company_name: "", title: "", location: "", start_date: "", end_date: "", is_current: false, description: "" }]);
  };

  const updateExperience = (i: number, field: keyof Experience, value: any) => {
    const updated = [...experiences];
    updated[i] = { ...updated[i], [field]: value };
    setExperiences(updated);
  };

  const removeExperience = (i: number) => setExperiences(experiences.filter((_, idx) => idx !== i));

  const addSkill = () => {
    if (newSkill.trim() && !skills.includes(newSkill.trim())) {
      setSkills([...skills, newSkill.trim()]);
      setNewSkill("");
    }
  };

  const removeSkill = (s: string) => setSkills(skills.filter((sk) => sk !== s));

  const addLanguage = () => setLanguages([...languages, { language: "", proficiency: "" }]);
  const updateLanguage = (i: number, field: string, value: string) => {
    const updated = [...languages];
    updated[i] = { ...updated[i], [field]: value };
    setLanguages(updated);
  };
  const removeLanguage = (i: number) => setLanguages(languages.filter((_, idx) => idx !== i));

  // Real-time completeness calculation from local state
  const profileCompleteness = useMemo(() => {
    const checks: { label: string; done: boolean }[] = [
      { label: "Nome completo", done: !!fullName.trim() },
      { label: "E-mail", done: !!(user?.email) },
      { label: "WhatsApp", done: !!whatsapp.trim() },
      { label: "Instagram", done: !!instagram.trim() },
      { label: "Cidade / Localização", done: !!city.trim() },
      { label: "Resumo profissional", done: !!bio.trim() },
      { label: "Formação acadêmica", done: educations.some(e => e.institution.trim() && e.degree.trim()) },
      { label: "Experiência profissional", done: experiences.some(e => e.company_name.trim() && e.title.trim()) },
    ];
    const filled = checks.filter(c => c.done).length;
    const percentage = Math.round((filled / checks.length) * 100);
    const missing = checks.filter(c => !c.done).map(c => c.label);
    return { percentage, missing, isComplete: missing.length === 0 };
  }, [fullName, whatsapp, instagram, city, bio, educations, experiences, user?.email]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <main className="container flex items-center justify-center py-20">
          <p className="text-muted-foreground">Carregando...</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <main className="container py-8">
        <div className="mb-4">
          <h1 className="font-heading text-2xl font-bold text-foreground">Meu Perfil</h1>
          <p className="text-sm text-muted-foreground">Complete seu cadastro para se candidatar às vagas</p>
        </div>

        {/* Real-time completeness bar */}
        <div className="mb-8 rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-3">
            {profileCompleteness.isComplete ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-accent" />
            ) : (
              <AlertCircle className="h-5 w-5 shrink-0 text-primary" />
            )}
            <div className="flex-1">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-semibold text-foreground">
                  {profileCompleteness.isComplete
                    ? "Perfil completo — você pode se candidatar!"
                    : "Complete seu perfil para liberar candidaturas"}
                </span>
                <span className="text-sm font-bold text-foreground">{profileCompleteness.percentage}%</span>
              </div>
              <Progress value={profileCompleteness.percentage} className="h-2" />
              {profileCompleteness.missing.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {profileCompleteness.missing.map((field) => (
                    <span
                      key={field}
                      className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive"
                    >
                      <span className="h-1 w-1 rounded-full bg-destructive" />
                      {field}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Steps indicator */}
        <div className="mb-8 flex items-center gap-2 overflow-x-auto pb-2">
          {STEPS.map((s, i) => (
            <button
              key={s.id}
              onClick={() => changeStep(i)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                i === step
                  ? "bg-primary text-primary-foreground"
                  : i < step
                  ? "bg-accent/10 text-accent"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              <s.icon className="h-4 w-4" />
              <span className="hidden sm:inline">{s.label}</span>
              {i < step && <Check className="h-3.5 w-3.5" />}
            </button>
          ))}
        </div>

        <motion.div
          key={step}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
          className="rounded-xl border border-border bg-card p-6 shadow-card"
        >
          {/* Step 0: Personal Data */}
          {step === 0 && (
            <div className="space-y-5">
              <h2 className="font-heading text-lg font-semibold text-foreground">Dados Pessoais</h2>
              <p className="text-xs text-muted-foreground">Campos com <span className="text-destructive">*</span> são obrigatórios para se candidatar.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Nome completo <span className="text-destructive">*</span></Label>
                  <Input value={fullName} onChange={(e) => { setFullName(e.target.value); setValidationErrors(prev => ({ ...prev, fullName: undefined })); }} placeholder="Seu nome" className={validationErrors.fullName ? "border-destructive" : ""} />
                  {validationErrors.fullName && <p className="text-xs text-destructive">{validationErrors.fullName}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Telefone</Label>
                  <Input value={phone} onChange={(e) => { setPhone(e.target.value); setValidationErrors(prev => ({ ...prev, phone: undefined })); }} placeholder="(11) 99999-9999" className={validationErrors.phone ? "border-destructive" : ""} />
                  {validationErrors.phone && <p className="text-xs text-destructive">{validationErrors.phone}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Cidade <span className="text-destructive">*</span></Label>
                  <Input value={city} onChange={(e) => { setCity(e.target.value); setValidationErrors(prev => ({ ...prev, city: undefined })); }} placeholder="São Paulo, SP" className={validationErrors.city ? "border-destructive" : ""} />
                  {validationErrors.city && <p className="text-xs text-destructive">{validationErrors.city}</p>}
                </div>
                <div className="space-y-2">
                  <Label>LinkedIn</Label>
                  <Input value={linkedinUrl} onChange={(e) => { setLinkedinUrl(e.target.value); setValidationErrors(prev => ({ ...prev, linkedinUrl: undefined })); }} placeholder="https://linkedin.com/in/..." className={validationErrors.linkedinUrl ? "border-destructive" : ""} />
                  {validationErrors.linkedinUrl && <p className="text-xs text-destructive">{validationErrors.linkedinUrl}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Portfólio</Label>
                  <Input value={portfolioUrl} onChange={(e) => { setPortfolioUrl(e.target.value); setValidationErrors(prev => ({ ...prev, portfolioUrl: undefined })); }} placeholder="https://..." className={validationErrors.portfolioUrl ? "border-destructive" : ""} />
                  {validationErrors.portfolioUrl && <p className="text-xs text-destructive">{validationErrors.portfolioUrl}</p>}
                </div>
                <div className="space-y-2">
                  <Label>WhatsApp <span className="text-destructive">*</span></Label>
                  <Input value={whatsapp} onChange={(e) => { setWhatsapp(e.target.value); setValidationErrors(prev => ({ ...prev, whatsapp: undefined })); }} placeholder="(88) 99999-9999" className={validationErrors.whatsapp ? "border-destructive" : ""} />
                  {validationErrors.whatsapp && <p className="text-xs text-destructive">{validationErrors.whatsapp}</p>}
                </div>
                <div className="space-y-2">
                  <Label>Instagram <span className="text-destructive">*</span></Label>
                  <Input value={instagram} onChange={(e) => { setInstagram(e.target.value); setValidationErrors(prev => ({ ...prev, instagram: undefined })); }} placeholder="@seuinstagram" className={validationErrors.instagram ? "border-destructive" : ""} />
                  {validationErrors.instagram && <p className="text-xs text-destructive">{validationErrors.instagram}</p>}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Sobre você <span className="text-destructive">*</span></Label>
                <Textarea value={bio} onChange={(e) => { setBio(e.target.value); setValidationErrors(prev => ({ ...prev, bio: undefined })); }} placeholder="Conte um pouco sobre sua trajetória profissional..." rows={4} className={validationErrors.bio ? "border-destructive" : ""} />
                {validationErrors.bio && <p className="text-xs text-destructive">{validationErrors.bio}</p>}
              </div>
            </div>
          )}

          {/* Step 1: Education */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-semibold text-foreground">Formação Acadêmica</h2>
                <Button variant="outline" size="sm" onClick={addEducation}>+ Adicionar</Button>
              </div>
              {educations.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma formação adicionada. Clique em "+ Adicionar" para começar.</p>
              )}
              {educations.map((edu, i) => (
                <div key={i} className="space-y-3 rounded-lg border border-border/50 bg-background p-4">
                  <div className="flex justify-between">
                    <span className="text-sm font-medium text-muted-foreground">Formação {i + 1}</span>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => removeEducation(i)}>Remover</Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Instituição</Label>
                      <Input value={edu.institution} onChange={(e) => updateEducation(i, "institution", e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Grau</Label>
                      <Input value={edu.degree} onChange={(e) => updateEducation(i, "degree", e.target.value)} placeholder="Bacharelado, Mestrado..." />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Área de estudo</Label>
                      <Input value={edu.field_of_study} onChange={(e) => updateEducation(i, "field_of_study", e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Início</Label>
                        <Input type="date" value={edu.start_date} onChange={(e) => updateEducation(i, "start_date", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Término</Label>
                        <Input type="date" value={edu.end_date} onChange={(e) => updateEducation(i, "end_date", e.target.value)} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 2: Experience */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-semibold text-foreground">Experiência Profissional</h2>
                <Button variant="outline" size="sm" onClick={addExperience}>+ Adicionar</Button>
              </div>
              {experiences.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma experiência adicionada.</p>
              )}
              {experiences.map((exp, i) => (
                <div key={i} className="space-y-3 rounded-lg border border-border/50 bg-background p-4">
                  <div className="flex justify-between">
                    <span className="text-sm font-medium text-muted-foreground">Experiência {i + 1}</span>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => removeExperience(i)}>Remover</Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Empresa</Label>
                      <Input value={exp.company_name} onChange={(e) => updateExperience(i, "company_name", e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Cargo</Label>
                      <Input value={exp.title} onChange={(e) => updateExperience(i, "title", e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Localização</Label>
                      <Input value={exp.location} onChange={(e) => updateExperience(i, "location", e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Início</Label>
                        <Input type="date" value={exp.start_date} onChange={(e) => updateExperience(i, "start_date", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Término</Label>
                        <Input type="date" value={exp.end_date} onChange={(e) => updateExperience(i, "end_date", e.target.value)} disabled={exp.is_current} />
                      </div>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={exp.is_current} onChange={(e) => updateExperience(i, "is_current", e.target.checked)} className="rounded" />
                    Trabalho atual
                  </label>
                  <div className="space-y-1">
                    <Label className="text-xs">Descrição</Label>
                    <Textarea value={exp.description} onChange={(e) => updateExperience(i, "description", e.target.value)} rows={3} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 3: Skills & Languages */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-heading text-lg font-semibold text-foreground">Habilidades</h2>
                <div className="mt-3 flex gap-2">
                  <Input
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    placeholder="Ex: React, Excel, Gestão de Projetos"
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSkill())}
                  />
                  <Button variant="outline" onClick={addSkill}>Adicionar</Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {skills.map((s) => (
                    <Badge key={s} variant="secondary" className="cursor-pointer gap-1 pr-1" onClick={() => removeSkill(s)}>
                      {s} <span className="text-destructive">×</span>
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-heading text-lg font-semibold text-foreground">Idiomas</h2>
                  <Button variant="outline" size="sm" onClick={addLanguage}>+ Adicionar</Button>
                </div>
                {languages.map((lang, i) => (
                  <div key={i} className="mt-3 flex items-center gap-3">
                    <Input value={lang.language} onChange={(e) => updateLanguage(i, "language", e.target.value)} placeholder="Idioma" className="flex-1" />
                    <Input value={lang.proficiency} onChange={(e) => updateLanguage(i, "proficiency", e.target.value)} placeholder="Nível (Básico, Intermediário, Avançado, Fluente)" className="flex-1" />
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => removeLanguage(i)}>×</Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Resume Upload */}
          {step === 4 && (
            <div className="space-y-5">
              <h2 className="font-heading text-lg font-semibold text-foreground">Currículo</h2>
              <p className="text-sm text-muted-foreground">Envie seu currículo em PDF, DOC ou DOCX (máximo 10MB)</p>

              <div className="flex flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed border-border py-12">
                <Upload className="h-10 w-10 text-muted-foreground" />
                {resumeUrl ? (
                  <div className="text-center">
                    <p className="text-sm font-medium text-accent">Currículo enviado</p>
                    <p className="text-xs text-muted-foreground">{resumeFileName || "curriculo.pdf"}</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Arraste ou clique para enviar</p>
                )}
                <label>
                  <input type="file" accept=".pdf,.doc,.docx" onChange={handleResumeUpload} className="hidden" />
                  <span className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                    {uploading ? "Enviando..." : resumeUrl ? "Trocar arquivo" : "Selecionar PDF"}
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Step 5: Assessment */}
          {step === 5 && (
            <AssessmentForm
              existingResponses={assessmentResponses}
              completed={assessmentCompleted}
              scores={assessmentScores}
              onComplete={async (responses, scores) => {
                if (!user) return;
                try {
                  // Upsert assessment
                  const payload = {
                    user_id: user.id,
                    responses,
                    score_profissional: scores.score_profissional,
                    score_habilidades: scores.score_habilidades,
                    score_comportamento: scores.score_comportamento,
                    score_total: scores.score_total,
                    recommendation: scores.recommendation,
                    profile_summary: scores.profile_summary,
                    updated_at: new Date().toISOString(),
                  };

                  // Try update first, then insert
                  const { data: existing } = await supabase
                    .from("candidate_assessments" as any)
                    .select("id")
                    .eq("user_id", user.id)
                    .maybeSingle();

                  if (existing) {
                    await supabase
                      .from("candidate_assessments" as any)
                      .update(payload as any)
                      .eq("user_id", user.id);
                  } else {
                    await supabase
                      .from("candidate_assessments" as any)
                      .insert(payload as any);
                  }

                  setAssessmentResponses(responses);
                  setAssessmentCompleted(true);
                  setAssessmentScores(scores);
                  toast.success("Avaliação concluída com sucesso!");
                } catch (err) {
                  console.error("Error saving assessment:", err);
                  toast.error("Erro ao salvar avaliação");
                }
              }}
            />
          )}
        </motion.div>

        {/* Navigation */}
        <div className="mt-6 flex items-center justify-between">
          <Button variant="outline" onClick={() => changeStep(Math.max(0, step - 1))} disabled={step === 0}>
            <ChevronLeft className="mr-1 h-4 w-4" /> Anterior
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => saveProfile(false)} disabled={saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={() => changeStep(step + 1)}>
                Próximo <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={handleFinalizeCadastro} disabled={saving} className="bg-accent text-accent-foreground hover:bg-accent/90">
                {saving ? "Salvando..." : "Finalizar Cadastro"}
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default MeuPerfil;
