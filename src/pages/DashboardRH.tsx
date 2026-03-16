import { Briefcase, Users, Clock, TrendingUp } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PortalHeader from "@/components/portal/PortalHeader";
import KpiCard from "@/components/dashboard/KpiCard";
import CandidatosPorVagaChart from "@/components/dashboard/CandidatosPorVagaChart";
import PipelineFunnel from "@/components/dashboard/PipelineFunnel";
import RankingTalentos from "@/components/dashboard/RankingTalentos";

const DashboardRH = () => {
  const { user, roles, loading } = useAuth();
  const isEmpresa = roles.includes("empresa") || roles.includes("admin");

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    enabled: isEmpresa,
    queryFn: async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user!.id)
        .single();

      const companyId = profile?.company_id;
      if (!companyId) return { vagasAbertas: 0, totalCandidatos: 0, totalJobs: [] };

      const { data: jobs } = await supabase
        .from("jobs")
        .select("id, title, status")
        .eq("company_id", companyId);

      const openJobs = jobs?.filter(j => j.status === "publicada") || [];
      const jobIds = jobs?.map(j => j.id) || [];

      let totalApps = 0;
      if (jobIds.length > 0) {
        const { count } = await supabase
          .from("applications")
          .select("id", { count: "exact", head: true })
          .in("job_id", jobIds);
        totalApps = count || 0;
      }

      return {
        vagasAbertas: openJobs.length,
        totalCandidatos: totalApps,
        totalJobs: jobs || [],
      };
    },
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container py-16 text-center">
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isEmpresa) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container py-16 text-center">
          <h1 className="font-heading text-2xl font-bold text-foreground">Acesso Restrito</h1>
          <p className="mt-2 text-muted-foreground">Dashboard exclusivo para empresas.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <main className="container py-8">
        <div className="mb-8">
          <h1 className="font-heading text-2xl font-bold text-foreground">Dashboard RH</h1>
          <p className="text-sm text-muted-foreground">Visão geral do recrutamento e seleção</p>
        </div>

        {/* KPI Cards */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Vagas Abertas"
            value={stats?.vagasAbertas ?? 0}
            trend=""
            trendUp
            sparkData={[{ value: stats?.vagasAbertas ?? 0 }]}
            sparkColor="hsl(222 73% 33%)"
            icon={<Briefcase className="h-5 w-5" />}
            delay={0}
          />
          <KpiCard
            title="Total Candidatos"
            value={stats?.totalCandidatos ?? 0}
            trend=""
            trendUp
            sparkData={[{ value: stats?.totalCandidatos ?? 0 }]}
            sparkColor="hsl(160 84% 39%)"
            icon={<Users className="h-5 w-5" />}
            delay={0.1}
          />
          <KpiCard
            title="Total de Vagas"
            value={stats?.totalJobs?.length ?? 0}
            trend=""
            trendUp
            sparkData={[{ value: stats?.totalJobs?.length ?? 0 }]}
            sparkColor="hsl(38 92% 50%)"
            icon={<Clock className="h-5 w-5" />}
            delay={0.2}
          />
          <KpiCard
            title="Taxa de Conversão"
            value={stats?.totalCandidatos && stats.vagasAbertas
              ? `${((stats.totalCandidatos / Math.max(stats.vagasAbertas, 1)) * 10).toFixed(0)}%`
              : "0%"}
            trend=""
            trendUp
            sparkData={[{ value: 0 }]}
            sparkColor="hsl(142 71% 45%)"
            icon={<TrendingUp className="h-5 w-5" />}
            delay={0.3}
          />
        </div>

        {/* Charts Row */}
        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <CandidatosPorVagaChart />
          <PipelineFunnel />
        </div>

        {/* Ranking */}
        <RankingTalentos />
      </main>
    </div>
  );
};

export default DashboardRH;
