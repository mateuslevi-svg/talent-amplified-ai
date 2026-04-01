import { Briefcase, Users, Clock, TrendingUp, CreditCard, Loader2, AlertTriangle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyId } from "@/hooks/useCompanyId";
import PortalHeader from "@/components/portal/PortalHeader";
import KpiCard from "@/components/dashboard/KpiCard";
import CandidatosPorVagaChart from "@/components/dashboard/CandidatosPorVagaChart";
import PipelineFunnel from "@/components/dashboard/PipelineFunnel";
import RankingTalentos from "@/components/dashboard/RankingTalentos";
import SubscriptionGuard from "@/components/SubscriptionGuard";
import { toast } from "sonner";
import { useState } from "react";
import { Link } from "react-router-dom";

const DashboardRH = () => {
  const { isEmpresa, subscription } = useAuth();
  const [portalLoading, setPortalLoading] = useState(false);
  const { data: companyId, isLoading: companyLoading, error: companyError } = useCompanyId();

  const { data: stats, isLoading: statsLoading, error: statsError } = useQuery({
    queryKey: ["dashboard-stats", companyId],
    enabled: isEmpresa && !!companyId,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data: jobs, error: jobsError } = await supabase
        .from("jobs")
        .select("id, title, status")
        .eq("company_id", companyId!);

      if (jobsError) {
        console.error("[Dashboard] Jobs query error:", jobsError.message);
        throw jobsError;
      }

      const openJobs = jobs?.filter(j => j.status === "publicada") || [];
      const jobIds = jobs?.map(j => j.id) || [];

      let totalApps = 0;
      if (jobIds.length > 0) {
        const { count, error: appsError } = await supabase
          .from("applications")
          .select("id", { count: "exact", head: true })
          .in("job_id", jobIds);
        if (appsError) console.warn("[Dashboard] Apps count error:", appsError.message);
        totalApps = count || 0;
      }

      return {
        vagasAbertas: openJobs.length,
        totalCandidatos: totalApps,
        totalJobs: jobs || [],
      };
    },
  });

  const isLoading = companyLoading || statsLoading;
  const error = companyError || statsError;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container flex items-center justify-center py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Carregando dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container flex items-center justify-center py-20">
          <div className="text-center">
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-destructive/60" />
            <h2 className="font-heading text-lg font-bold text-foreground">Erro ao carregar dashboard</h2>
            <p className="mt-1 text-sm text-muted-foreground">{(error as Error).message || "Tente recarregar a página."}</p>
            <button onClick={() => window.location.reload()} className="mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
              Recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!companyId) {
    return (
      <div className="min-h-screen bg-background">
        <PortalHeader />
        <div className="container py-16 text-center">
          <h1 className="font-heading text-2xl font-bold text-foreground">Nenhuma empresa vinculada</h1>
          <p className="mt-2 text-muted-foreground">Seu perfil não está associado a uma empresa. Entre em contato com o administrador.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PortalHeader />
      <SubscriptionGuard softBlock>
      <main className="container py-8">
        {/* Trial Banner */}
        {subscription.subscription_status === 'trialing' && subscription.trial_ends_at && (
          <div className="mb-6 rounded-xl border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                  <Clock className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Período de teste gratuito — {Math.max(0, Math.ceil((new Date(subscription.trial_ends_at).getTime() - Date.now()) / 86400000))} dias restantes
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Você tem acesso completo ao plano Growth. Assine antes do fim do trial para não perder seus recursos.
                  </p>
                </div>
              </div>
              <Link
                to="/planos"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 shrink-0"
              >
                <CreditCard className="h-3 w-3" />
                Assinar agora
              </Link>
            </div>
          </div>
        )}

        <div className="mb-8 flex items-end justify-between">
          <div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Dashboard RH</h1>
            <p className="text-sm text-muted-foreground">Visão geral do recrutamento e seleção</p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/minha-assinatura" className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary capitalize hover:bg-primary/20 transition-colors">
              {subscription.subscription_status === 'trialing' ? '🎁 Trial Growth' : `Plano ${subscription.plan}`}
            </Link>
          </div>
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
      </SubscriptionGuard>
    </div>
  );
};

export default DashboardRH;
