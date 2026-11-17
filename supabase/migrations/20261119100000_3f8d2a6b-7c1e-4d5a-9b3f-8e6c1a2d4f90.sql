-- ============================================================================
-- Análise individual mais crítica: avaliação do gestor, scores auditáveis,
-- histórico de relatório e acesso do RH às respostas comportamentais brutas.
-- ============================================================================
-- Contexto (achado no relatório do Guilherme, SDR): o relatório anterior
-- convertia 100% no questionário teórico em competências "Demonstrado" e
-- recomendava permanência, mesmo com o gestor relatando execução
-- insatisfatória — porque (a) não havia NENHUM jeito de registrar a
-- observação do gestor no sistema, e (b) a análise não distinguia
-- conhecimento teórico de desempenho operacional. Esta migration cria a
-- estrutura de dados para corrigir isso; a lógica de análise é corrigida na
-- edge function analyze-team-evaluation (código, não SQL).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Avaliação estruturada do gestor + histórico versionado do relatório
-- ----------------------------------------------------------------------------
ALTER TABLE public.team_test_participations
  ADD COLUMN IF NOT EXISTS manager_assessment jsonb,
  ADD COLUMN IF NOT EXISTS report_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS report_history jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.team_test_participations.manager_assessment IS
  'Avaliação estruturada do gestor (período, responsabilidades, pontos fortes/dificuldades, exemplos, métricas operacionais por cargo, contexto). Fonte identificada com autor e data dentro do próprio jsonb.';
COMMENT ON COLUMN public.team_test_participations.report_history IS
  'Array de relatórios anteriores (cada um com version, report, report_input_snapshot, scoring, generated_at, trigger_reason) — preservados a cada reanálise.';

-- ----------------------------------------------------------------------------
-- 2. RH passa a poder consultar as respostas comportamentais item a item
--    (pedido explícito desta entrega: "mostre a resposta e a regra de
--    cálculo aplicável" na aba de questionários). Antes, só o próprio
--    candidato/colaborador e o superadmin liam esta tabela — o RH só via os
--    índices agregados. Mantém o isolamento entre empresas: só concede
--    acesso ao RH cuja empresa está de fato ligada à tentativa, pelo mesmo
--    vínculo já usado para os índices agregados (aplicação OU participação
--    de equipe).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "bar_select_company" ON public.behavioral_assessment_responses;
CREATE POLICY "bar_select_company" ON public.behavioral_assessment_responses
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.behavioral_assessment_attempts att
      WHERE att.id = behavioral_assessment_responses.attempt_id
        AND (
          EXISTS (
            SELECT 1 FROM public.applications a JOIN public.jobs j ON j.id = a.job_id
            WHERE a.behavioral_attempt_id = att.id AND j.company_id = public.get_user_company_id(auth.uid())
          )
          OR EXISTS (
            SELECT 1 FROM public.team_test_participations p
            WHERE p.behavioral_attempt_id = att.id AND p.company_id = public.get_user_company_id(auth.uid())
          )
        )
    )
  );
