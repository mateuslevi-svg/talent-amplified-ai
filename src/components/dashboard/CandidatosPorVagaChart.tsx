import { motion } from "framer-motion";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/hooks/useCompanyId";

const CandidatosPorVagaChart = () => {
  const { data: companyId } = useCompanyId();

  const { data: chartData = [] } = useQuery({
    queryKey: ["dashboard-candidatos-por-vaga", companyId],
    enabled: !!companyId,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data: jobs } = await supabase
        .from("jobs")
        .select("id, title")
        .eq("company_id", companyId!);
      if (!jobs?.length) return [];

      const jobIds = jobs.map((j) => j.id);
      const jobMap = new Map(jobs.map((j) => [j.id, j.title]));

      // Single query instead of N+1
      const { data: apps } = await supabase
        .from("applications")
        .select("job_id")
        .in("job_id", jobIds);

      const counts: Record<string, number> = {};
      (apps || []).forEach((a) => {
        counts[a.job_id] = (counts[a.job_id] || 0) + 1;
      });

      return jobs
        .map((job) => ({
          vaga: job.title.length > 25 ? job.title.slice(0, 25) + "…" : job.title,
          candidatos: counts[job.id] || 0,
        }))
        .sort((a, b) => b.candidatos - a.candidatos);
    },
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="rounded-xl border border-border bg-card p-5 shadow-card"
    >
      <h3 className="font-heading text-sm font-semibold text-foreground">Candidatos por Vaga</h3>
      <p className="mb-4 text-xs text-muted-foreground">Distribuição atual</p>
      <div className="h-64">
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 16 }}>
              <XAxis type="number" tick={{ fontSize: 11, fill: "hsl(220 9% 46%)" }} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="vaga"
                tick={{ fontSize: 11, fill: "hsl(220 9% 46%)" }}
                axisLine={false}
                tickLine={false}
                width={160}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(0 0% 100%)",
                  border: "1px solid hsl(220 13% 91%)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="candidatos" fill="hsl(222 73% 33%)" radius={[0, 4, 4, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-muted-foreground">Nenhuma candidatura ainda</p>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default CandidatosPorVagaChart;
