import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { RANKING_TALENTOS } from "@/lib/mock-dashboard-data";

const medalColors = ["text-warning", "text-muted-foreground", "text-warning/60"];

const RankingTalentos = () => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.5 }}
      className="rounded-xl border border-border bg-card p-5 shadow-card"
    >
      <h3 className="font-heading text-sm font-semibold text-foreground">Ranking de Talentos</h3>
      <p className="mb-4 text-xs text-muted-foreground">Top candidatos por score de IA</p>
      <div className="space-y-2">
        {RANKING_TALENTOS.map((candidato, i) => (
          <motion.div
            key={candidato.nome}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: 0.05 * i }}
            className="flex items-center gap-3 rounded-lg border border-border/50 bg-background p-3 transition-colors hover:bg-secondary/50"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 font-heading text-sm font-bold text-primary">
              {i + 1}º
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{candidato.nome}</p>
              <p className="truncate text-xs text-muted-foreground">{candidato.vaga}</p>
            </div>
            <div className="hidden gap-1 sm:flex">
              {candidato.habilidades.slice(0, 2).map((h) => (
                <Badge key={h} variant="secondary" className="text-[10px]">
                  {h}
                </Badge>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <div
                className="h-2 rounded-full bg-accent"
                style={{ width: `${candidato.score * 0.4}px` }}
              />
              <span className="min-w-[2.5rem] text-right font-heading text-sm font-bold text-accent">
                {candidato.score}%
              </span>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
};

export default RankingTalentos;
