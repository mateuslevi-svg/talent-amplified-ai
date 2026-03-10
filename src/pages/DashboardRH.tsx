import { Briefcase, Users, Clock, TrendingUp } from "lucide-react";
import PortalHeader from "@/components/portal/PortalHeader";
import KpiCard from "@/components/dashboard/KpiCard";
import CandidatosPorVagaChart from "@/components/dashboard/CandidatosPorVagaChart";
import PipelineFunnel from "@/components/dashboard/PipelineFunnel";
import RankingTalentos from "@/components/dashboard/RankingTalentos";
import {
  KPI_DATA,
  VAGAS_POR_MES,
  CANDIDATOS_POR_MES,
  TEMPO_MEDIO_POR_MES,
  CONVERSAO_POR_MES,
} from "@/lib/mock-dashboard-data";

const DashboardRH = () => {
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
            value={KPI_DATA.vagasAbertas}
            trend="+3 este mês"
            trendUp
            sparkData={VAGAS_POR_MES.map((d) => ({ value: d.vagas }))}
            sparkColor="hsl(222 73% 33%)"
            icon={<Briefcase className="h-5 w-5" />}
            delay={0}
          />
          <KpiCard
            title="Total Candidatos"
            value={KPI_DATA.totalCandidatos}
            trend="+167 este mês"
            trendUp
            sparkData={CANDIDATOS_POR_MES.map((d) => ({ value: d.candidatos }))}
            sparkColor="hsl(160 84% 39%)"
            icon={<Users className="h-5 w-5" />}
            delay={0.1}
          />
          <KpiCard
            title="Tempo Médio"
            value={KPI_DATA.tempoMedioContratacao}
            suffix="dias"
            trend="-2 dias vs mês anterior"
            trendUp
            sparkData={TEMPO_MEDIO_POR_MES.map((d) => ({ value: d.dias }))}
            sparkColor="hsl(38 92% 50%)"
            icon={<Clock className="h-5 w-5" />}
            delay={0.2}
          />
          <KpiCard
            title="Taxa de Conversão"
            value={`${KPI_DATA.taxaConversao}%`}
            trend="+0.6% vs mês anterior"
            trendUp
            sparkData={CONVERSAO_POR_MES.map((d) => ({ value: d.taxa }))}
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
