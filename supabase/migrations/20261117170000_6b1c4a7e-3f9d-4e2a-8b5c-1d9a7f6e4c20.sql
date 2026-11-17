-- ============================================================================
-- Corrige condição de corrida em start_team_test_participation
-- ============================================================================
-- Encontrada em teste real: duas chamadas quase simultâneas (ex.: duplo
-- clique, ou um clique repetido após uma falha transitória do serviço de IA)
-- passavam ambas pelo SELECT "já existe participação?" antes de qualquer uma
-- inserir, e a segunda INSERT falhava com 23505 (unique_violation em
-- team_test_participations_test_id_collaborator_user_id_key) — a função
-- ficava sem efeito nenhum para o usuário, em vez de retomar a participação
-- já criada pela primeira chamada.
--
-- Corrige usando um advisory lock de transação por (test_id, collaborator),
-- que serializa chamadas concorrentes para a MESMA pessoa no MESMO teste
-- (nunca bloqueia pessoas diferentes nem testes diferentes) — a segunda
-- chamada só prossegue depois que a primeira já terminou e commitou, e aí
-- encontra a participação existente e apenas a retorna (idempotente).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.start_team_test_participation(
  p_share_token uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_sector text,
  p_role_title text,
  p_time_in_role text,
  p_activities_description text,
  p_profile_confirmation jsonb,
  p_ai_profile jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_test record;
  v_participation record;
  v_version_id uuid;
  v_new_participation_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_test FROM public.team_tests WHERE share_token = p_share_token;
  IF v_test IS NULL THEN
    RAISE EXCEPTION 'test_not_found';
  END IF;

  -- Serializa chamadas concorrentes para a mesma (teste, pessoa): a segunda
  -- chamada espera a primeira terminar (e commitar) antes de prosseguir.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_test.id::text || ':' || v_uid::text, 0));

  SELECT * INTO v_participation FROM public.team_test_participations
    WHERE test_id = v_test.id AND collaborator_user_id = v_uid;
  IF v_participation IS NOT NULL THEN
    RETURN public.fn_build_team_participation_state(v_participation.id); -- idempotente: retoma
  END IF;

  IF v_test.status <> 'active' THEN
    RAISE EXCEPTION 'test_closed';
  END IF;

  IF p_full_name IS NULL OR length(trim(p_full_name)) = 0 THEN
    RAISE EXCEPTION 'full_name_required';
  END IF;

  IF v_test.role_mode = 'fixed' THEN
    v_version_id := v_test.job_profile_version_id;
  ELSE
    IF p_ai_profile IS NULL THEN
      RAISE EXCEPTION 'ai_profile_required_for_self_reported';
    END IF;
    INSERT INTO public.team_job_profile_versions (
      company_id, role_title_input, sector, time_in_role, activities_description,
      generated_by, ai_profile, reviewed_profile, assumptions, status, created_by, approved_at, approved_by
    ) VALUES (
      v_test.company_id, p_role_title, p_sector, p_time_in_role, p_activities_description,
      'colaborador', p_ai_profile, p_ai_profile, COALESCE((SELECT array_agg(x) FROM jsonb_array_elements_text(p_ai_profile->'assumptions') x), '{}'),
      'approved', v_uid, now(), v_uid
    ) RETURNING id INTO v_version_id;
  END IF;

  INSERT INTO public.team_test_participations (
    test_id, collaborator_user_id, full_name, email, phone, sector,
    role_title_input, time_in_role, activities_description, job_profile_version_id,
    profile_confirmation
  ) VALUES (
    v_test.id, v_uid, trim(p_full_name), p_email, p_phone, p_sector,
    CASE WHEN v_test.role_mode = 'fixed' THEN v_test.fixed_role_title ELSE p_role_title END,
    p_time_in_role, p_activities_description, v_version_id,
    p_profile_confirmation || jsonb_build_object('updated_at', now())
  ) RETURNING id INTO v_new_participation_id;

  RETURN public.fn_build_team_participation_state(v_new_participation_id);
END;
$$;
