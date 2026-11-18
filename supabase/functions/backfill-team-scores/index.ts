import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { buildScoring, scoringVersionState, SCORING_VERSION } from "../_shared/team-scoring.ts";

const stable = (sc: any) => JSON.stringify(sc ? { ...sc, calculated_at: undefined } : null);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Cálculo retroativo dos scores (A/B/C/D) para avaliações concluídas antes do
// modelo de scores auditáveis. Puramente determinístico — nunca chama a IA,
// nunca reescreve o texto do relatório (summary_exec, recomendação etc.),
// só injeta/atualiza o bloco "scoring" com base nas respostas e na avaliação
// do gestor já salvas. Uma avaliação sem dados suficientes recebe
// componentes "Não avaliado" em vez de ser pulada ou inventada.
//
// Dois modos:
//  - { participation_id }: calcula uma avaliação específica (usado quando o
//    gestor abre um relatório pendente e clica "Calcular scores").
//  - { batch: true, limit }: reivindica um lote de avaliações pendentes da
//    empresa do chamador (ou de todas, se superadmin) via
//    claim_team_scores_backfill_batch (SELECT ... FOR UPDATE SKIP LOCKED),
//    processa cada uma e devolve quantas foram calculadas/falharam, além de
//    quantas ainda restam — para progresso incremental no cliente.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Sonda de versão (sem dados sensíveis): permite verificar de fora qual
  // implementação está realmente publicada, antes da checagem de autenticação.
  const peek = await req.clone().json().catch(() => null);
  if (peek?.ping === true) {
    return new Response(JSON.stringify({ function: "backfill-team-scores", formula_version: SCORING_VERSION }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const computeAndSave = async (row: any) => {
      try {
        const managerAssessment = row.manager_assessment || null;
        const { scoring, quizGrading } = buildScoring(row.technical_quiz, managerAssessment);

        // Avaliação comportamental: só os índices agregados são necessários
        // e eles sobrevivem independente da idade da tentativa.
        let behavioralIndices = row.report?.behavioral_indices ?? null;
        if (!behavioralIndices && row.behavioral_attempt_id) {
          const { data: br } = await supabase
            .from("behavioral_assessment_results")
            .select("index_d, index_i, index_s, index_c")
            .eq("attempt_id", row.behavioral_attempt_id)
            .maybeSingle();
          if (br) behavioralIndices = { index_d: br.index_d, index_i: br.index_i, index_s: br.index_s, index_c: br.index_c };
        }

        const previousReport = { ...row.report };
        delete previousReport.scoring_backfill_claimed_at;

        // Idempotência: mesmo cálculo e mesma versão => não grava nada nem
        // duplica histórico. (Se a linha foi reivindicada em lote, só limpa a marca.)
        const unchanged = scoringVersionState(previousReport.scoring) === "current"
          && stable(previousReport.scoring) === stable(scoring)
          && stable(previousReport.quiz_scores?.details) === stable(quizGrading.details);
        if (unchanged) {
          if (row.report?.scoring_backfill_claimed_at) {
            await supabase.from("team_test_participations").update({ report: previousReport }).eq("id", row.id);
          }
          return { id: row.id, status: "unchanged" as const };
        }

        // A narrativa (texto da IA) foi escrita sobre os números anteriores;
        // se os resultados mudaram, sinaliza que ela precisa de reanálise —
        // sem reescrevê-la.
        const scoresChanged = stable(previousReport.scoring?.technical_knowledge) !== stable(scoring.technical_knowledge)
          || stable(previousReport.scoring?.practical_application) !== stable(scoring.practical_application)
          || stable(previousReport.scoring?.role_performance?.score) !== stable(scoring.role_performance.score);
        const hasNarrative = !!previousReport.summary_exec;

        const updatedReport = {
          ...previousReport,
          scoring,
          ...(hasNarrative && scoresChanged ? { narrative_outdated: { at: new Date().toISOString(), reason: "scores_recalculated", formula_version: SCORING_VERSION } } : {}),
          behavioral_indices: behavioralIndices,
          quiz_scores: {
            ...(previousReport.quiz_scores || {}),
            practical_percent: quizGrading.practical_percent,
            situational_percent: quizGrading.situational_percent,
            questions_total: quizGrading.questions_total,
            questions_answered: quizGrading.questions_answered,
            details: quizGrading.details,
            by_competency: quizGrading.by_competency,
          },
        };

        const existingHistory = Array.isArray(row.report_history) ? row.report_history : [];
        // Preserva o relatório original (sem scores) no histórico antes de
        // injetar o cálculo retroativo — nada se perde.
        const newHistory = [...existingHistory, {
          version: row.report_version || 0,
          report: previousReport,
          report_input_snapshot: row.report_input_snapshot,
          generated_at: row.report_generated_at,
          trigger_reason: "scores_backfill",
        }];

        const { error } = await supabase.from("team_test_participations").update({
          report: updatedReport,
          report_history: newHistory,
        }).eq("id", row.id);
        if (error) throw error;

        return { id: row.id, status: "ok" as const };
      } catch (e) {
        console.error("backfill-team-scores: failed for", row.id, e);
        return { id: row.id, status: "failed" as const, error: e instanceof Error ? e.message : "unknown" };
      }
    };

    if (body.participation_id) {
      // Modo individual: verifica autorização (colaborador dono ou RH da empresa).
      const { data: row, error } = await supabase.from("team_test_participations").select("*").eq("id", body.participation_id).single();
      if (error || !row) throw new Error("Evaluation not found");

      const isCollaborator = row.collaborator_user_id === user.id;
      let isCompanyStaff = false;
      if (!isCollaborator) {
        const { data: profile } = await userClient.from("profiles").select("company_id").eq("id", user.id).single();
        isCompanyStaff = !!profile?.company_id && profile.company_id === row.company_id;
      }
      if (!isCollaborator && !isCompanyStaff) {
        return new Response(JSON.stringify({ error: "Não autorizado" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (row.status !== "report_ready") {
        return new Response(JSON.stringify({ error: "evaluation_not_ready", status: row.status }), {
          status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!body.force && scoringVersionState(row.report?.scoring) === "current") {
        return new Response(JSON.stringify({ success: true, already_calculated: true, formula_version: SCORING_VERSION }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const result = await computeAndSave(row);
      return new Response(JSON.stringify({ success: result.status !== "failed", result, formula_version: SCORING_VERSION }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (body.batch) {
      const limit = Math.min(Math.max(Number(body.limit) || 20, 1), 100);
      // Reivindica o lote via RPC autenticada como o próprio usuário (respeita
      // o escopo de empresa/superadmin dentro da função), não como service role.
      const { data: claimedRows, error: claimError } = await userClient.rpc("claim_team_scores_backfill_batch", { p_limit: limit });
      if (claimError) throw claimError;

      const rows = (claimedRows as any[]) || [];
      const results = await Promise.all(rows.map((r) => computeAndSave(r)));
      const succeeded = results.filter((r) => r.status === "ok").length;
      const unchangedCount = results.filter((r) => r.status === "unchanged").length;
      const failed = results.filter((r) => r.status === "failed");

      const { data: remaining } = await userClient.rpc("count_team_scores_backfill_pending");

      return new Response(JSON.stringify({
        success: true,
        processed: rows.length,
        succeeded,
        unchanged: unchangedCount,
        formula_version: SCORING_VERSION,
        failed: failed.length,
        failed_ids: failed.map((f) => f.id),
        remaining: remaining ?? null,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Informe participation_id ou batch:true" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("backfill-team-scores error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
