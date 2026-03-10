import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import PortalHeader from "@/components/portal/PortalHeader";
import HeroSection from "@/components/portal/HeroSection";
import JobFilters from "@/components/portal/JobFilters";
import JobCard from "@/components/portal/JobCard";
import PortalFooter from "@/components/portal/PortalFooter";
import { MOCK_JOBS } from "@/lib/mock-data";

const Index = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState("");
  const [selectedCity, setSelectedCity] = useState("");

  const filteredJobs = useMemo(() => {
    return MOCK_JOBS.filter((job) => {
      const matchesSearch =
        !searchQuery ||
        job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.skills.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesArea = !selectedArea || job.area === selectedArea;
      const matchesCity = !selectedCity || job.location === selectedCity;

      return matchesSearch && matchesArea && matchesCity;
    });
  }, [searchQuery, selectedArea, selectedCity]);

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <HeroSection onSearch={setSearchQuery} totalJobs={MOCK_JOBS.length} />

      <main className="container py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-lg font-semibold text-foreground">
              Vagas Abertas
            </h2>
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
        />

        <div className="mt-6 space-y-3">
          {filteredJobs.length > 0 ? (
            filteredJobs.map((job, i) => <JobCard key={job.id} job={job} index={i} />)
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-xl border border-dashed border-border py-16 text-center"
            >
              <p className="font-heading text-base font-medium text-muted-foreground">
                Nenhuma vaga encontrada
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tente ajustar seus filtros ou termos de busca.
              </p>
            </motion.div>
          )}
        </div>
      </main>

      <PortalFooter />
    </div>
  );
};

export default Index;
