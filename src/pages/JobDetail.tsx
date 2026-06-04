import { useParams, Link, useSearchParams, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, MapPin, Clock, Briefcase, GraduationCap, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useJobById, useJobBySlug } from "@/hooks/useJobs";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import ApplicationModal from "@/components/portal/ApplicationModal";
import SEO from "@/components/SEO";


const JobDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Helper to check if string is a valid UUID
  const isUUID = (str: string | undefined) => {
    if (!str) return false;
    const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return regex.test(str);
  };

  // Try fetching by ID first if it looks like a UUID
  const { data: jobById, isLoading: isLoadingById } = useJobById(isUUID(id) ? id : undefined);
  
  // Try fetching by slug if not found by ID or if ID doesn't look like a UUID
  const shouldSearchBySlug = !isLoadingById && !jobById && !!id;
  const { data: jobBySlug, isLoading: isLoadingBySlug } = useJobBySlug(shouldSearchBySlug ? id : undefined);

  const job = jobById || jobBySlug;
  const isLoading = isUUID(id) 
    ? (isLoadingById || (shouldSearchBySlug && isLoadingBySlug)) 
    : isLoadingBySlug;

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [applyOpen, setApplyOpen] = useState(false);

  const cleanDescription = (html: string | null) => {
    if (!html) return "";
    return html.replace(/<[^>]*>?/gm, '').substring(0, 160).trim();
  };


  // Check if user already applied
  const { data: hasApplied } = useQuery({
    queryKey: ["has-applied", job?.id, user?.id],
    enabled: !!job?.id && !!user?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("applications")
        .select("id")
        .eq("job_id", job!.id)
        .eq("candidate_id", user!.id)
        .maybeSingle();
      return !!data;
    },
  });

  const handleApplyClose = (open: boolean) => {
    setApplyOpen(open);
    if (!open) {
      queryClient.invalidateQueries({ queryKey: ["has-applied", job?.id, user?.id] });
    }
  };

  // Redirect if found via alternative method (slug instead of ID or wrong slug)
  useEffect(() => {
    if (job && !isLoading && id !== job.id && id !== job.slug) {
      console.log(`Redirecting from ${id} to ${job.slug}`);
      navigate(`/vaga/${job.slug}`, { replace: true });
    }
  }, [job, isLoading, id, navigate]);

  // Auto-open application modal when redirected back after completing profile
  useEffect(() => {
    if (searchParams.get("autoApply") === "true" && user && job && !isLoading) {
      setApplyOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, user, job, isLoading]);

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
      {job && (
        <SEO 
          title={`${job.title} em ${job.companies?.name || "Amplify Talentos"}`}
          description={cleanDescription(job.description) || `Candidate-se para a vaga de ${job.title} no Amplify Talentos. Veja os requisitos e envie seu currículo.`}
          ogType="job_posting"
          schema={{
            "@context": "https://schema.org/",
            "@type": "JobPosting",
            "title": job.title,
            "description": cleanDescription(job.description),
            "datePosted": job.published_at,
            "hiringOrganization": {
              "@type": "Organization",
              "name": job.companies?.name || "Amplify Talentos",
              "logo": job.companies?.logo_url
            },
            "jobLocation": {
              "@type": "Place",
              "address": {
                "@type": "PostalAddress",
                "addressLocality": job.location || "Brasil"
              }
            }
          }}
        />
      )}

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
                <p className="font-heading text-sm font-semibold text-foreground">
                  {hasApplied ? "Você já se candidatou!" : "Interessado(a) nesta vaga?"}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {hasApplied
                    ? "Sua candidatura foi enviada com sucesso."
                    : user
                      ? "Envie sua candidatura agora."
                      : "Faça login para se candidatar."}
                </p>
              </div>
              {user ? (
                hasApplied ? (
                  <Button disabled className="bg-[hsl(142,71%,45%)] text-white hover:bg-[hsl(142,71%,45%)]">
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    Candidatado
                  </Button>
                ) : (
                  <Button onClick={() => setApplyOpen(true)}>Candidatar-se</Button>
                )
              ) : (
                <Link to="/login" state={{ from: location.pathname }} className="inline-flex h-10 shrink-0 items-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground">
                  Entrar para candidatar-se
                </Link>
              )}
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

      {/* Application Modal */}
      {user && job && (
        <ApplicationModal
          open={applyOpen}
          onOpenChange={handleApplyClose}
          jobId={job.id}
          jobTitle={job.title}
          companyName={job.companies?.name || ""}
          skills={job.skills || []}
          userId={user.id}
        />
      )}

      <PortalFooter />
    </div>
  );
};

export default JobDetail;
