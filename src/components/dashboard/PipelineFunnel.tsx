import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const STAGE_LABELS: Record<string, string> = {
  candidatura_recebida: "Candidatura",
  triagem_automatica: "Triagem",
  analise_rh: "Análise RH",
  teste_tecnico: "Teste Técnico",
  entrevista: "Entrevista",
  proposta: "Proposta",
  contratado: "Contratado",
};

const STAGE_ORDER = [
  "candidatura_recebida",
  "triagem_automatica",
  "analise_rh",
  "teste_tecnico",
  "entrevista",
  "proposta",
  "contratado",
];

const PipelineFunnel = () => {
  const { user } = useAuth();

  const { data: pipelineData = [] } = useQuery({
    queryKey: ["dashboard-pipeline", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user!.id)
        .single();
      if (!profile?.company_id) return [];

      const { data: jobs } = await supabase
        .from("jobs")
        .select("id")
        .eq("company_id", profile.company_id);
      if (!jobs?.length) return [];

      const jobIds = jobs.map((j) => j.id);
      const { data: apps } = await supabase
        .from("applications")
        .select("stage")
        .in("job_id", jobIds);

      const counts: Record<string, number> = {};
      (apps || []).forEach((a) => {
        counts[a.stage] = (counts[a.stage] || 0) + 1;
      });

      return STAGE_ORDER.map((stage) => ({
        etapa: STAGE_LABELS[stage] || stage,
        count: counts[stage] || 0,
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
