import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const RankingTalentos = () => {
  const { user } = useAuth();

  const { data: ranking = [] } = useQuery({
    queryKey: ["dashboard-ranking", user?.id],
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
        .select("id, title")
        .eq("company_id", profile.company_id);
      if (!jobs?.length) return [];

      const jobIds = jobs.map((j) => j.id);
      const jobMap = Object.fromEntries(jobs.map((j) => [j.id, j.title]));

      const { data: apps } = await (supabase as any)
        .from("applications")
        .select("candidate_id, job_id, ai_score")
        .in("job_id", jobIds)
        .not("ai_score", "is", null)
        .order("ai_score", { ascending: false })
        .limit(10);

      if (!apps?.length) return [];

      const candidateIds = [...new Set(apps.map((a: any) => a.candidate_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", candidateIds as string[]);

      const profileMap = Object.fromEntries(
        (profiles || []).map((p) => [p.id, p.full_name || p.email || "Candidato"])
      );

      // Get skills for candidates
      const { data: skillsData } = await (supabase as any)
        .from("candidate_skills")
        .select("user_id, skill_name")
        .in("user_id", candidateIds);

      const skillsMap: Record<string, string[]> = {};
      (skillsData || []).forEach((s: any) => {
        if (!skillsMap[s.user_id]) skillsMap[s.user_id] = [];
        skillsMap[s.user_id].push(s.skill_name);
      });

      // Get assessment scores for candidates
      const { data: assessments } = await (supabase as any)
        .from("candidate_assessments")
        .select("user_id, score_total")
        .in("user_id", candidateIds);

      const assessmentMap: Record<string, number> = {};
      (assessments || []).forEach((a: any) => {
        assessmentMap[a.user_id] = Number(a.score_total) || 0;
      });

      // Combined score: 60% AI + 40% Assessment (if both available)
      const results = apps.map((a: any) => {
        const aiScore = Number(a.ai_score) || 0;
        const assessScore = assessmentMap[a.candidate_id] || 0;
        let combinedScore: number;
        if (aiScore > 0 && assessScore > 0) {
          combinedScore = Math.round(aiScore * 0.6 + assessScore * 0.4);
        } else if (assessScore > 0) {
          combinedScore = assessScore;
        } else {
          combinedScore = aiScore;
        }
        return {
          nome: profileMap[a.candidate_id] || "Candidato",
          score: combinedScore,
          aiScore,
          assessScore,
          vaga: jobMap[a.job_id] || "",
          habilidades: skillsMap[a.candidate_id] || [],
        };
      });

      return results.sort((a, b) => b.score - a.score).slice(0, 10);
    },
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.5 }}
      className="rounded-xl border border-border bg-card p-5 shadow-card"
    >
      <h3 className="font-heading text-sm font-semibold text-foreground">Ranking de Talentos</h3>
      <p className="mb-4 text-xs text-muted-foreground">Top candidatos por score</p>
      <div className="space-y-2">
        {ranking.length > 0 ? (
          ranking.map((candidato, i) => (
            <motion.div
              key={`${candidato.nome}-${i}`}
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
                  {candidato.aiScore > 0 && candidato.assessScore > 0 && (
                    <span className="ml-1 text-[9px] font-normal text-muted-foreground">
                      (IA:{candidato.aiScore} + Av:{candidato.assessScore})
                    </span>
                  )}
                </span>
              </div>
            </motion.div>
          ))
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhum candidato com score disponível</p>
        )}
      </div>
    </motion.div>
  );
};

export default RankingTalentos;
