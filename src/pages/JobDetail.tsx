import { useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, MapPin, Clock, Users, Briefcase, GraduationCap } from "lucide-react";
import PortalHeader from "@/components/portal/PortalHeader";
import PortalFooter from "@/components/portal/PortalFooter";
import { MOCK_JOBS } from "@/lib/mock-data";

const JobDetail = () => {
  const { id } = useParams();
  const job = MOCK_JOBS.find((j) => j.id === id);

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

  const daysAgo = Math.floor(
    (Date.now() - new Date(job.publishedAt).getTime()) / (1000 * 60 * 60 * 24)
  );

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
              <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {job.area}
              </span>
              <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {job.type}
              </span>
              <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {job.level}
              </span>
            </div>

            <h1 className="font-heading text-2xl font-bold text-foreground md:text-3xl">{job.title}</h1>
            <p className="mt-1 text-base text-muted-foreground">{job.company}</p>

            <div className="mt-4 flex flex-wrap items-center gap-5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="h-4 w-4" />
                {job.salaryRange}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4" />
                {daysAgo === 0 ? "Publicada hoje" : `Publicada há ${daysAgo} dias`}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4" />
                {job.applicants} candidatos
              </span>
            </div>
          </div>

          {/* CTA */}
          <div className="mb-8 rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="font-heading text-sm font-semibold text-foreground">Interessado(a) nesta vaga?</p>
                <p className="mt-0.5 text-sm text-muted-foreground">Candidate-se e deixe nossa IA avaliar seu perfil.</p>
              </div>
              <button className="inline-flex h-10 shrink-0 items-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
                Candidatar-se
              </button>
            </div>
          </div>

          {/* Description */}
          <section className="mb-8">
            <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Sobre a vaga</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{job.description}</p>
          </section>

          {/* Responsibilities */}
          <section className="mb-8">
            <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Responsabilidades</h2>
            <ul className="space-y-2">
              {job.responsibilities.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  {r}
                </li>
              ))}
            </ul>
          </section>

          {/* Requirements */}
          <section className="mb-8">
            <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Requisitos</h2>
            <ul className="space-y-2">
              {job.requirements.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50" />
                  {r}
                </li>
              ))}
            </ul>
          </section>

          {/* Skills */}
          <section className="mb-8">
            <h2 className="mb-3 font-heading text-base font-semibold text-foreground">Habilidades</h2>
            <div className="flex flex-wrap gap-2">
              {job.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-lg border border-border bg-secondary px-3 py-1 text-sm font-medium text-foreground"
                >
                  {skill}
                </span>
              ))}
            </div>
          </section>
        </motion.div>
      </main>

      <PortalFooter />
    </div>
  );
};

export default JobDetail;
