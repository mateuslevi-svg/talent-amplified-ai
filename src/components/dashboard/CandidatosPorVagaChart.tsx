import { motion } from "framer-motion";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { CANDIDATOS_POR_VAGA } from "@/lib/mock-dashboard-data";

const CandidatosPorVagaChart = () => {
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
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={CANDIDATOS_POR_VAGA} layout="vertical" margin={{ left: 8, right: 16 }}>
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
      </div>
    </motion.div>
  );
};

export default CandidatosPorVagaChart;
