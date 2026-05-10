import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyId } from "@/hooks/useCompanyId";

// Labels and order are now dynamic based on company pipeline_stages

const PipelineFunnel = () => {
  const { data: companyId } = useCompanyId();

  const { data: pipelineData = [] } = useQuery({
    queryKey: ["dashboard-pipeline", companyId],
    enabled: !!companyId,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const [jobsRes, stagesRes] = await Promise.all([
        supabase.from("jobs").select("id").eq("company_id", companyId!),
        supabase.from("pipeline_stages").select("id, name").eq("company_id", companyId!).order("order_index", { ascending: true })
      ]);

      if (!jobsRes.data?.length || !stagesRes.data?.length) return [];

      const jobIds = jobsRes.data.map((j) => j.id);
      const { data: apps } = await supabase
        .from("applications")
        .select("stage_id, stage")
        .in("job_id", jobIds);

      const counts: Record<string, number> = {};
      (apps || []).forEach((a) => {
        const stageId = a.stage_id || a.stage;
        counts[stageId] = (counts[stageId] || 0) + 1;
      });

      return (stagesRes.data as any[]).map((stage: any) => ({
        etapa: stage.name,
        count: counts[stage.id] || 0,
      }));
    },
  });

  const max = Math.max(...pipelineData.map((d) => d.count), 1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.4 }}
      className="rounded-xl border border-border bg-card p-5 shadow-card"
    >
      <h3 className="font-heading text-sm font-semibold text-foreground">Pipeline de Seleção</h3>
      <p className="mb-4 text-xs text-muted-foreground">Funil de conversão atual</p>
      <div className="space-y-2.5">
        {pipelineData.map((item, i) => {
          const pct = (item.count / max) * 100;
          return (
            <div key={item.etapa} className="flex items-center gap-3">
              <span className="w-24 text-right text-xs font-medium text-muted-foreground">{item.etapa}</span>
              <div className="relative h-7 flex-1 overflow-hidden rounded-md bg-secondary">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.6, delay: 0.1 * i }}
                  className="absolute inset-y-0 left-0 rounded-md"
                  style={{
                    background: `linear-gradient(90deg, hsl(222 73% 33%), hsl(222 73% ${33 + i * 5}%))`,
                  }}
                />
                <span className="relative z-10 flex h-full items-center pl-2 text-xs font-semibold text-primary-foreground">
                  {item.count}
                </span>
              </div>
            </div>
          );
        })}
        {pipelineData.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma candidatura no pipeline</p>
        )}
      </div>
    </motion.div>
  );
};

export default PipelineFunnel;
