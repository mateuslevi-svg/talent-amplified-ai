import { motion } from "framer-motion";
import { PIPELINE_STATUS } from "@/lib/mock-dashboard-data";

const PipelineFunnel = () => {
  const max = PIPELINE_STATUS[0].count;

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
        {PIPELINE_STATUS.map((item, i) => {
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
      </div>
    </motion.div>
  );
};

export default PipelineFunnel;
