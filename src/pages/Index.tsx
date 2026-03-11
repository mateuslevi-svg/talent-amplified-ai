import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import PortalHeader from "@/components/portal/PortalHeader";
import HeroSection from "@/components/portal/HeroSection";
import JobFilters from "@/components/portal/JobFilters";
import PortalFooter from "@/components/portal/PortalFooter";
import { usePublishedJobs } from "@/hooks/useJobs";
import { Link } from "react-router-dom";
import { MapPin, Clock, ArrowRight } from "lucide-react";

const Index = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const { data: jobs = [], isLoading } = usePublishedJobs();

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !searchQuery ||
        job.title.toLowerCase().includes(q) ||
        (job.companies?.name || "").toLowerCase().includes(q) ||
        (job.skills || []).some((s) => s.toLowerCase().includes(q));

      const matchesArea = !selectedArea || job.area === selectedArea;
      const matchesCity = !selectedCity || job.location === selectedCity;

      return matchesSearch && matchesArea && matchesCity;
    });
  }, [searchQuery, selectedArea, selectedCity, jobs]);

  // Extract unique areas and cities from real data
  const areas = useMemo(() => [...new Set(jobs.map(j => j.area).filter(Boolean))], [jobs]);
  const cities = useMemo(() => [...new Set(jobs.map(j => j.location).filter(Boolean))], [jobs]);

  const formatSalary = (min: number | null, max: number | null) => {
    if (!min && !max) return null;
    const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR")}`;
    if (min && max) return `${fmt(min)} — ${fmt(max)}`;
    if (min) return `A partir de ${fmt(min)}`;
    return `Até ${fmt(max!)}`;
  };

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <HeroSection onSearch={setSearchQuery} totalJobs={jobs.length} />

      <main className="container py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-lg font-semibold text-foreground">Vagas Abertas</h2>
            <p className="text-sm text-muted-foreground">
              {filteredJobs.length} {filteredJobs.length === 1 ? "vaga encontrada" : "vagas encontradas"}
            </p>
          </div>
        </div>

        <JobFilters
          selectedArea={selectedArea}
          selectedCity={selectedCity}
          onAreaChange={setSelectedArea}
          onCityChange={setSelectedCity}
          areas={areas as string[]}
          cities={cities as string[]}
        />

        <div className="mt-6 space-y-3">
          {isLoading ? (
            <p className="py-16 text-center text-muted-foreground">Carregando vagas...</p>
          ) : filteredJobs.length > 0 ? (
            filteredJobs.map((job, i) => {
              const daysAgo = job.published_at
                ? Math.floor((Date.now() - new Date(job.published_at).getTime()) / (1000 * 60 * 60 * 24))
                : 0;
              const salary = formatSalary(job.salary_min, job.salary_max);

              return (
                <motion.div
                  key={job.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.05 }}
                >
                  <Link
                    to={`/vaga/${job.id}`}
                    className="group block rounded-xl border border-border bg-card p-5 shadow-card transition-all hover:border-primary/20 hover:shadow-elevated"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex items-center gap-2">
                          {job.area && <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{job.area}</span>}
                          {job.contract_type && <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{job.contract_type}</span>}
                          {job.experience_level && <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{job.experience_level}</span>}
                        </div>
                        <h3 className="font-heading text-base font-semibold text-foreground group-hover:text-primary transition-colors">{job.title}</h3>
                        <p className="mt-0.5 text-sm text-muted-foreground">{job.companies?.name}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                          {job.location && (
                            <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{job.location}</span>
                          )}
                          <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{daysAgo === 0 ? "Hoje" : `${daysAgo}d atrás`}</span>
                        </div>
                        {job.skills && job.skills.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {job.skills.slice(0, 4).map((skill) => (
                              <span key={skill} className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">{skill}</span>
                            ))}
                            {job.skills.length > 4 && <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">+{job.skills.length - 4}</span>}
                          </div>
                        )}
                      </div>
                      <div className="hidden flex-col items-end justify-between self-stretch sm:flex">
                        {salary && <p className="text-sm font-semibold text-foreground">{salary}</p>}
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <ArrowRight className="h-4 w-4" />
                        </div>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              );
            })
          ) : (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl border border-dashed border-border py-16 text-center">
              <p className="font-heading text-base font-medium text-muted-foreground">Nenhuma vaga encontrada</p>
              <p className="mt-1 text-sm text-muted-foreground">Tente ajustar seus filtros ou termos de busca.</p>
            </motion.div>
          )}
        </div>
      </main>

      <PortalFooter />
    </div>
  );
};

export default Index;
