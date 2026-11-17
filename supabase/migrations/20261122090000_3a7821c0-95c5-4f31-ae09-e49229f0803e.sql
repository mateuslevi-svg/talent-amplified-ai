-- ----------------------------------------------------------------------------
-- Modelo de scores v2: o componente C (desempenho no cargo) passou a ser
-- obrigatório para existir um "índice composto da avaliação" (ver
-- supabase/functions/_shared/team-scoring.ts). Relatórios calculados com a
-- v1 mostravam um número de "score consolidado" mesmo faltando C — esta
-- migration estende o claim de backfill para também reivindicar avaliações
-- já calculadas com uma versão desatualizada da fórmula, não só as que
-- nunca tiveram "scoring" calculado.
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
      AND (
        (t.report -> 'scoring') IS NULL
        OR (t.report #>> '{scoring,weights,version}') IS DISTINCT FROM '2'
      )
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
    AND (
      (t.report -> 'scoring') IS NULL
      OR (t.report #>> '{scoring,weights,version}') IS DISTINCT FROM '2'
    )
    AND (v_is_super OR t.company_id = v_company_id);

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.count_team_scores_backfill_pending() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_team_scores_backfill_pending() TO authenticated;
