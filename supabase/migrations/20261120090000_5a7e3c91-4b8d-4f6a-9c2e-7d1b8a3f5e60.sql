-- ============================================================================
-- Cálculo retroativo de scores + comparação de cargos
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Permite gerar uma versão de perfil para fins de comparação (não vinculada
--    a um teste), reaproveitando a mesma tabela/estrutura já usada pelo
--    cadastro de teste e pelo fluxo autoinformado.
-- ----------------------------------------------------------------------------
ALTER TABLE public.team_job_profile_versions DROP CONSTRAINT IF EXISTS team_job_profile_versions_generated_by_check;
ALTER TABLE public.team_job_profile_versions ADD CONSTRAINT team_job_profile_versions_generated_by_check
  CHECK (generated_by IN ('gestor', 'colaborador', 'comparacao'));

-- ----------------------------------------------------------------------------
-- 2. Comparações de cargo — cada uma é uma análise independente entre um
--    colaborador (com suas evidências já coletadas) e um cargo desejado
--    pelo gestor, sem exigir cadastro prévio de vaga/cargo.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_role_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participation_id uuid NOT NULL REFERENCES public.team_test_participations(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  compared_role_title text NOT NULL,
  segment text,
  seniority text,
  context_notes text,
  job_profile_version_id uuid REFERENCES public.team_job_profile_versions(id),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'profile_ready', 'calculated', 'analyzing', 'analysis_failed')),
  comparison_result jsonb,
  comparison_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  comparison_version integer NOT NULL DEFAULT 0,
  supplement_test_id uuid REFERENCES public.team_tests(id),
  analysis_locked_at timestamptz,
  analysis_error text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trc_participation ON public.team_role_comparisons(participation_id);
CREATE INDEX IF NOT EXISTS idx_trc_company ON public.team_role_comparisons(company_id);

CREATE OR REPLACE FUNCTION public.fn_set_team_role_comparison_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  SELECT company_id INTO NEW.company_id FROM public.team_test_participations WHERE id = NEW.participation_id;
  IF NEW.company_id IS NULL THEN
    RAISE EXCEPTION 'participation_not_found';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_trc_company ON public.team_role_comparisons;
CREATE TRIGGER trg_set_trc_company
  BEFORE INSERT ON public.team_role_comparisons
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_team_role_comparison_company();

ALTER TABLE public.team_role_comparisons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trc_company_all" ON public.team_role_comparisons;
CREATE POLICY "trc_company_all" ON public.team_role_comparisons
  FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

DROP POLICY IF EXISTS "trc_superadmin_all" ON public.team_role_comparisons;
CREATE POLICY "trc_superadmin_all" ON public.team_role_comparisons
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- Sem policy para colaborador: comparação de cargo é ferramenta do gestor.

-- ----------------------------------------------------------------------------
-- 3. Claim seguro para processamento em lote do cálculo retroativo de scores
--    (paginado, sem processar a mesma avaliação duas vezes em paralelo, e
--    retomável: uma reivindicação "travada" há mais de 5 minutos sem
--    conclusão volta a ficar disponível, cobrindo interrupção do processo).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_team_scores_backfill_batch(p_limit integer DEFAULT 20)
RETURNS SETOF public.team_test_participations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id uuid;
  v_is_super boolean;
BEGIN
  v_is_super := public.has_role(auth.uid(), 'super_admin');
  v_company_id := public.get_user_company_id(auth.uid());
  IF NOT v_is_super AND v_company_id IS NULL THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  RETURN QUERY
  WITH candidates AS (
    SELECT t.id FROM public.team_test_participations t
    WHERE t.status = 'report_ready'
      AND (t.report -> 'scoring') IS NULL
      AND (v_is_super OR t.company_id = v_company_id)
      AND (
        t.report ->> 'scoring_backfill_claimed_at' IS NULL
        OR (t.report ->> 'scoring_backfill_claimed_at')::timestamptz < now() - interval '5 minutes'
      )
    ORDER BY t.created_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.team_test_participations t
  SET report = COALESCE(t.report, '{}'::jsonb) || jsonb_build_object('scoring_backfill_claimed_at', now())
  FROM candidates c
  WHERE t.id = c.id
  RETURNING t.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_team_scores_backfill_batch(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_team_scores_backfill_batch(integer) TO authenticated;

-- Contagem de pendentes, para a barra de progresso no admin/RH.
CREATE OR REPLACE FUNCTION public.count_team_scores_backfill_pending()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id uuid;
  v_is_super boolean;
  v_count integer;
BEGIN
  v_is_super := public.has_role(auth.uid(), 'super_admin');
  v_company_id := public.get_user_company_id(auth.uid());
  IF NOT v_is_super AND v_company_id IS NULL THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT count(*) INTO v_count FROM public.team_test_participations t
  WHERE t.status = 'report_ready'
    AND (t.report -> 'scoring') IS NULL
    AND (v_is_super OR t.company_id = v_company_id);

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.count_team_scores_backfill_pending() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_team_scores_backfill_pending() TO authenticated;
