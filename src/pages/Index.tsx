import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import PortalHeader from "@/components/portal/PortalHeader";
import HeroSection from "@/components/portal/HeroSection";
import JobFilters from "@/components/portal/JobFilters";
import PortalFooter from "@/components/portal/PortalFooter";
import { usePublishedJobs } from "@/hooks/useJobs";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "react-router-dom";
import { MapPin, Clock, ArrowRight, Building2, Briefcase, Sparkles, ChevronLeft, ChevronRight, X, AlertTriangle, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import SEO from "@/components/SEO";


import areaOperacoes from "@/assets/area-operacoes.jpg";
import areaLogistica from "@/assets/area-logistica.jpg";
import areaComercial from "@/assets/area-comercial.jpg";
import areaFrenteLoja from "@/assets/area-frente-loja.jpg";
import areaMarketing from "@/assets/area-marketing.jpg";
import areaCompras from "@/assets/area-compras.jpg";
import areaTecnologia from "@/assets/area-tecnologia.jpg";
import jobRepositor from "@/assets/job-repositor.jpg";
import jobCaixa from "@/assets/job-caixa.jpg";
import jobAtendente from "@/assets/job-atendente.jpg";
import jobDesigner from "@/assets/job-designer.jpg";
import jobVideomaker from "@/assets/job-videomaker.jpg";
import jobDados from "@/assets/job-dados.jpg";
import jobRh from "@/assets/job-rh.jpg";
import jobPromotor from "@/assets/job-promotor.jpg";
import jobConferente from "@/assets/job-conferente.jpg";
import jobSeparador from "@/assets/job-separador.jpg";
import jobTecnico from "@/assets/job-tecnico.jpg";
import jobEstrategista from "@/assets/job-estrategista.jpg";
import jobInteligencia from "@/assets/job-inteligencia.jpg";
import jobConsultorVarejo from "@/assets/job-consultor-varejo.jpg";
import jobAdministrativo from "@/assets/job-administrativo.jpg";
import jobConsultorVendas from "@/assets/job-consultor-vendas.jpg";
import jobRecrutamento from "@/assets/job-recrutamento.jpg";

const titleImageMap: Record<string, string> = {
  "Repositor de Mercadorias": jobRepositor,
  "Supervisor de Logística": areaLogistica,
  "Promotor de Vendas": jobPromotor,
  "Operador de Caixa": jobCaixa,
  "Conferente de Mercadorias": jobConferente,
  "Auxiliar de Logística": jobSeparador,
  "Separador de Pedidos": areaLogistica,
  "Atendente de Loja": jobAtendente,
  "Analista de Marketing": areaMarketing,
  "Supervisor Operacional": areaOperacoes,
  "Comprador": areaCompras,
  "Coordenador Comercial": areaComercial,
  "Gestor Comercial": jobConsultorVendas,
  "Coordenador de Marketing": jobEstrategista,
  "Designer Gráfico": jobDesigner,
  "Analista de Dados": jobDados,
  "Gerente Operacional": areaOperacoes,
  "Consultor de Vendedor": jobConsultorVendas,
  "Especialista em Inteligência de Mercado": jobInteligencia,
  "Consultor de Varejo": jobConsultorVarejo,
  "Analista Administrativo": jobAdministrativo,
  "Analista de RH": jobRh,
  "Videomaker": jobVideomaker,
  "Técnico em Informática": jobTecnico,
  "Estrategista de Marketing": jobEstrategista,
  "Analista de Recrutamento e Seleção": jobRecrutamento,
};

const areaImageMap: Record<string, string> = {
  Operações: areaOperacoes,
  Logística: areaLogistica,
  Comercial: areaComercial,
  "Frente de Loja": areaFrenteLoja,
  Marketing: areaMarketing,
  Compras: areaCompras,
  Tecnologia: areaTecnologia,
};

const JOBS_PER_PAGE = 12;

const Index = () => {
  const { user, isCandidato, isEmpresa, initialized } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const companyFilter = searchParams.get("empresa");
  const tokenFilter = searchParams.get("token");

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState("");
  const [selectedJobType, setSelectedJobType] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [isTokenValid, setIsTokenValid] = useState<boolean | null>(null);
  const [companyByToken, setCompanyByToken] = useState<{ name: string; id: string } | null>(null);

  // Validate token and fetch company if present
  useEffect(() => {
    if (tokenFilter) {
      const validateToken = async () => {
        const { data, error } = await supabase
          .from("public_job_links")
          .select("is_active, expires_at, company_id, companies(name)")
          .eq("token", tokenFilter)
          .single();
        
        if (error || !data || !data.is_active || (data.expires_at && new Date(data.expires_at) < new Date())) {
          setIsTokenValid(false);
          return;
        }

        setIsTokenValid(true);
        setCompanyByToken({ 
          id: data.company_id, 
          name: (data.companies as any).name 
        });
      };
      validateToken();
    }
  }, [tokenFilter]);

  // Sync searchQuery with company filter or token filter
  useEffect(() => {
    if (companyFilter) {
      setSearchQuery(companyFilter);
    } else if (companyByToken) {
      // For token, we'll use it to filter by company_id in useMemo
    }
  }, [companyFilter, companyByToken]);
  
  const { data: jobs = [], isLoading } = usePublishedJobs();

  // Show company-focused landing if not logged in or if user is empresa
  const showCompanyLanding = initialized && (!user || isEmpresa);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      // If filtering by token, only show jobs from that company
      if (tokenFilter && companyByToken) {
        if (job.company_id !== companyByToken.id) return false;
      }

      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !searchQuery ||
        job.title.toLowerCase().includes(q) ||
        (job.companies?.name || "").toLowerCase().includes(q) ||
        (job.skills || []).some((s) => s.toLowerCase().includes(q));

      const matchesArea = !selectedArea || job.area === selectedArea;
      const matchesJobType = !selectedJobType || (job as any).job_type === selectedJobType;

      return matchesSearch && matchesArea && matchesJobType;
    });
  }, [searchQuery, selectedArea, selectedJobType, jobs, companyByToken, tokenFilter]);

  const totalPages = Math.ceil(filteredJobs.length / JOBS_PER_PAGE);
  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * JOBS_PER_PAGE;
    return filteredJobs.slice(start, start + JOBS_PER_PAGE);
  }, [filteredJobs, currentPage]);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    setCurrentPage(1);
  };

  const handleAreaChange = (area: string) => {
    setSelectedArea(area);
    setCurrentPage(1);
  };

  const handleJobTypeChange = (type: string) => {
    setSelectedJobType(type);
    setCurrentPage(1);
  };

  const areas = useMemo(() => [...new Set(jobs.map(j => j.area).filter(Boolean))], [jobs]);

  const formatSalary = (min: number | null, max: number | null) => {
    if (!min && !max) return null;
    const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR")}`;
    if (min && max) return `${fmt(min)} — ${fmt(max)}`;
    if (min) return `A partir de ${fmt(min)}`;
    return `Até ${fmt(max!)}`;
  };

  const getAreaColor = (area: string | null) => {
    const colors: Record<string, string> = {
      Tecnologia: "bg-blue-50 text-blue-700 border-blue-200",
      Comercial: "bg-amber-50 text-amber-700 border-amber-200",
      Marketing: "bg-purple-50 text-purple-700 border-purple-200",
      Operações: "bg-emerald-50 text-emerald-700 border-emerald-200",
      "Recursos Humanos": "bg-pink-50 text-pink-700 border-pink-200",
      Administrativo: "bg-slate-50 text-slate-700 border-slate-200",
      Logística: "bg-teal-50 text-teal-700 border-teal-200",
      Compras: "bg-orange-50 text-orange-700 border-orange-200",
      "Frente de Loja": "bg-indigo-50 text-indigo-700 border-indigo-200",
    };
    return colors[area || ""] || "bg-secondary text-muted-foreground border-border";
  };

  const getJobImage = (title: string, area: string | null) => {
    return titleImageMap[title] || areaImageMap[area || ""] || areaComercial;
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO 
        title="Portal de Vagas e Recrutamento com IA"
        description="Automatize recrutamento e selecao com IA. Encontre vagas, gerencie candidatos, pipeline ATS, avaliacoes inteligentes e processos seletivos na Amplify Talentos."
        canonical="https://amplifytalentos.com.br"
        schema={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Amplify Talentos",
          "operatingSystem": "Web",
          "applicationCategory": "BusinessApplication",
          "description": "Plataforma inteligente de recrutamento e selecao com IA. Pipeline ATS, avaliacoes automatizadas e gestao de candidatos.",
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "BRL"
          },
          "brand": {
            "@type": "Brand",
            "name": "Amplify Talentos"
          },
          "aggregateRating": {
            "@type": "AggregateRating",
            "ratingValue": "4.8",
            "ratingCount": "120",
            "bestRating": "5",
            "worstRating": "1"
          },
          "featureList": [
            "Pipeline ATS visual",
            "Analise de candidatos por IA",
            "Avaliacoes inteligentes",
            "Banco de talentos",
            "Gestao de vagas"
          ],
          "url": "https://amplifytalentos.com.br"
        }}
      />
      <PortalHeader />

      
      {!companyByToken && !companyFilter && (
        <HeroSection
          onSearch={handleSearchChange}
          totalJobs={jobs.length}
          variant={showCompanyLanding ? "company" : "candidate"}
        />
      )}

      {/* Hero for Dedicated Company Page */}
      {(companyByToken || companyFilter) && (
        <section className="relative overflow-hidden bg-slate-900 py-16 text-white">
          <div className="absolute inset-0 z-0 opacity-20">
            <div className="absolute inset-0 bg-gradient-to-br from-primary to-slate-900" />
            <img 
              src={areaComercial} 
              alt="Company header" 
              className="h-full w-full object-cover"
            />
          </div>
          <div className="container relative z-10">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center text-center sm:items-start sm:text-left"
            >
              <Badge variant="outline" className="mb-4 border-primary/50 bg-primary/10 text-primary-foreground">
                Portal de Vagas
              </Badge>
              <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl">
                {companyByToken ? companyByToken.name : companyFilter}
              </h1>
              <p className="mt-4 max-w-2xl text-lg text-slate-300">
                Explore as oportunidades abertas e venha fazer parte do nosso time.
              </p>
              
              <div className="mt-8 flex w-full max-w-md items-center gap-2 rounded-xl bg-white/10 p-2 backdrop-blur-md">
                <Search className="ml-2 h-5 w-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Qual vaga você procura?"
                  className="w-full bg-transparent px-2 py-1 text-sm outline-none placeholder:text-slate-500"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                />
              </div>
            </motion.div>
          </div>
        </section>
      )}

      {/* Job Listings - always visible */}
      <main className="container py-10" id="vagas">
        {tokenFilter && isTokenValid === false && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center"
          >
            <AlertTriangle className="mx-auto h-8 w-8 text-destructive" />
            <h3 className="mt-2 font-heading text-lg font-bold text-destructive">Link Inválido ou Expirado</h3>
            <p className="mt-1 text-muted-foreground">O link que você acessou não está mais ativo ou expirou.</p>
            <Button 
              variant="outline" 
              className="mt-4"
              onClick={() => {
                setSearchParams({});
                setIsTokenValid(null);
              }}
            >
              Ver todas as vagas disponíveis
            </Button>
          </motion.div>
        )}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-heading text-xl font-bold text-foreground">
              Resultados
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {filteredJobs.length} {filteredJobs.length === 1 ? "oportunidade disponível" : "oportunidades disponíveis"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {(companyFilter || tokenFilter) && (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => {
                  setSearchParams({});
                  setSearchQuery("");
                  setCompanyByToken(null);
                }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Ver todas as empresas
              </Button>
            )}
            <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Atualizado em tempo real
            </div>
          </div>
        </div>

        <JobFilters
          selectedArea={selectedArea}
          onAreaChange={handleAreaChange}
          areas={areas as string[]}
          selectedJobType={selectedJobType}
          onJobTypeChange={handleJobTypeChange}
        />

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-5">
                <Skeleton className="mb-3 h-5 w-24" />
                <Skeleton className="mb-2 h-6 w-3/4" />
                <Skeleton className="mb-4 h-4 w-1/2" />
                <Skeleton className="mb-3 h-4 w-full" />
                <div className="flex gap-2">
                  <Skeleton className="h-6 w-16 rounded-md" />
                  <Skeleton className="h-6 w-16 rounded-md" />
                </div>
              </div>
            ))
          ) : filteredJobs.length > 0 ? (
            paginatedJobs.map((job, i) => {
              const daysAgo = job.published_at
                ? Math.floor((Date.now() - new Date(job.published_at).getTime()) / (1000 * 60 * 60 * 24))
                : 0;
              const salary = formatSalary(job.salary_min, job.salary_max);

              return (
                <motion.div
                  key={job.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: i * 0.04 }}
                >
                  <Link
                    to={`/vaga/${job.slug || job.id}`}
                    className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)] transition-all duration-300 hover:border-primary/30 hover:shadow-[var(--shadow-elevated)] hover:-translate-y-0.5"
                  >
                    <div className="relative h-36 w-full overflow-hidden">
                      <img
                        src={getJobImage(job.title, job.area)}
                        alt={job.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                        {job.area && (
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm ${getAreaColor(job.area)}`}>
                            {job.area}
                          </span>
                        )}
                        <div className="flex items-center gap-1.5">
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm ${(job as any).job_type === "banco_talentos" ? "bg-amber-100 text-amber-800 border-amber-300" : "bg-emerald-100 text-emerald-800 border-emerald-300"}`}>
                            {(job as any).job_type === "banco_talentos" ? "Banco de Talentos" : "Em Aberto"}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-black/40 px-2 py-0.5 text-[11px] text-white backdrop-blur-sm">
                            <Clock className="h-3 w-3" />
                            {daysAgo === 0 ? "Hoje" : `${daysAgo}d`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="font-heading text-[15px] font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
                        {job.title}
                      </h3>
                      <div className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{job.companies?.name}</span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {job.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {job.location}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          <Briefcase className="h-3 w-3" />
                          CLT / PJ
                        </span>
                        {job.experience_level && (
                          <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium">
                            {job.experience_level}
                          </span>
                        )}
                      </div>

                      {salary && (
                        <p className="mt-3 text-sm font-bold text-primary">{salary}</p>
                      )}

                      {job.skills && job.skills.length > 0 && (
                        <div className="mt-auto pt-4 flex flex-wrap gap-1.5">
                          {job.skills.slice(0, 3).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-foreground"
                            >
                              {skill}
                            </span>
                          ))}
                          {job.skills.length > 3 && (
                            <span className="rounded-md bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                              +{job.skills.length - 3}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100">
                        Ver detalhes
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  </Link>
                </motion.div>
              );
            })
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="col-span-full rounded-xl border border-dashed border-border py-20 text-center"
            >
              <Briefcase className="mx-auto h-10 w-10 text-muted-foreground/40" />
              <p className="mt-4 font-heading text-base font-semibold text-muted-foreground">Nenhuma vaga encontrada</p>
              <p className="mt-1 text-sm text-muted-foreground">Tente ajustar seus filtros ou termos de busca.</p>
            </motion.div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-4">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>
            <span className="text-sm text-muted-foreground">
              Página {currentPage} de {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Próxima
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </main>

      <PortalFooter />
    </div>
  );
};

export default Index;
