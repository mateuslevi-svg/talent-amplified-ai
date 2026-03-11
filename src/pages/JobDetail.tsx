import { useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, MapPin, Clock, Briefcase, GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useJobById } from "@/hooks/useJobs";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useState } from "react";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";

const JobDetail = () => {
  const { id } = useParams();
  const { data: job, isLoading } = useJobById(id);
  const { user, roles } = useAuth();
  const [applyOpen, setApplyOpen] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isCandidato = roles.includes("candidato");

  const handleApply = async () => {
    if (!user || !job) return;
    setSubmitting(true);
    try {
      // Check if already applied
      const { data: existing } = await supabase
        .from("applications")
        .select("id")
        .eq("job_id", job.id)
        .eq("candidate_id", user.id)
        .maybeSingle();

      if (existing) {
        toast.error("Você já se candidatou a esta vaga.");
        setApplyOpen(false);
        setSubmitting(false);
        return;
      }

      const { error } = await supabase
        .from("applications")
        .insert({
          job_id: job.id,
          candidate_id: user.id,
          cover_letter: coverLetter.trim() || null,
          stage: "candidatura_recebida",
        });

      if (error) throw error;
      toast.success("Candidatura enviada com sucesso!");
      setApplyOpen(false);
      setCoverLetter("");
    } catch (err: any) {
      toast.error(err.message || "Erro ao se candidatar");
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container py-16 text-center text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container flex flex-col items-center justify-center py-32 text-center">
          <h1 className="font-heading text-2xl font-bold text-foreground">Vaga não encontrada</h1>
          <Link to="/" className="mt-4 text-sm font-medium text-primary hover:underline">
            ← Voltar às vagas
          </Link>
        </div>
      </div>
    );
  }

  const daysAgo = job.published_at
    ? Math.floor((Date.now() - new Date(job.published_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  const formatSalary = (min: number | null, max: number | null) => {
    if (!min && !max) return null;
    const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR")}`;
    if (min && max) return `${fmt(min)} — ${fmt(max)}`;
    if (min) return `A partir de ${fmt(min)}`;
    return `Até ${fmt(max!)}`;
  };

  const salary = formatSalary(job.salary_min, job.salary_max);

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />

      <main className="container max-w-3xl py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <Link
            to="/"
            className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar às vagas
          </Link>

          {/* Header */}
          <div className="mb-8">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {job.area && <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{job.area}</span>}
              {job.contract_type && <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{job.contract_type}</span>}
              {job.experience_level && <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{job.experience_level}</span>}
            </div>
            <h1 className="font-heading text-2xl font-bold text-foreground md:text-3xl">{job.title}</h1>
            <p className="mt-1 text-base text-muted-foreground">{job.companies?.name}</p>

            <div className="mt-4 flex flex-wrap items-center gap-5 text-sm text-muted-foreground">
              {job.location && (
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{job.location}</span>
              )}
              {salary && (
                <span className="inline-flex items-center gap-1.5"><Briefcase className="h-4 w-4" />{salary}</span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4" />
                {daysAgo === 0 ? "Publicada hoje" : `Publicada há ${daysAgo} dias`}
              </span>
            </div>
          </div>

          {/* CTA */}
          <div className="mb-8 rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="font-heading text-sm font-semibold text-foreground">Interessado(a) nesta vaga?</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {user ? "Envie sua candidatura agora." : "Faça login para se candidatar."}
                </p>
              </div>
              {user && isCandidato ? (
                <Button onClick={() => setApplyOpen(true)}>Candidatar-se</Button>
              ) : !user ? (
                <Link to="/login" className="inline-flex h-10 shrink-0 items-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground">
                  Entrar para candidatar-se
                </Link>
              ) : null}
            </div>
          </div>

          {/* Description */}
          {job.description && (
            <section className="mb-8">
              <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Sobre a vaga</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{job.description}</p>
            </section>
          )}

          {/* Responsibilities */}
          {job.responsibilities && job.responsibilities.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Responsabilidades</h2>
              <ul className="space-y-2">
                {job.responsibilities.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{r}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Requirements */}
          {job.requirements && job.requirements.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Requisitos</h2>
              <ul className="space-y-2">
                {job.requirements.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50" />{r}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Skills */}
          {job.skills && job.skills.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Habilidades</h2>
              <div className="flex flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <span key={skill} className="rounded-lg border border-border bg-secondary px-3 py-1 text-sm font-medium text-foreground">{skill}</span>
                ))}
              </div>
            </section>
          )}
        </motion.div>
      </main>

      {/* Apply Dialog */}
      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Candidatar-se: {job.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Empresa: {job.companies?.name}
            </p>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Carta de apresentação (opcional)</label>
              <Textarea
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                rows={5}
                placeholder="Conte por que você é a pessoa certa para esta vaga..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setApplyOpen(false)}>Cancelar</Button>
              <Button onClick={handleApply} disabled={submitting}>
                {submitting ? "Enviando..." : "Enviar Candidatura"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PortalFooter />
    </div>
  );
};

export default JobDetail;
