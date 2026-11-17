-- ============================================================================
-- Corrige bug de "retrabalho" ao retomar um teste de equipe
-- ============================================================================
-- Causa raiz confirmada: as funções usavam "SELECT * INTO registro ... IF
-- registro IS NOT NULL THEN", mas o teste IS NULL/IS NOT NULL sobre uma
-- variável do tipo record genérico não é confiável para detectar se a
-- consulta encontrou linha (ver nota oficial do manual do PL/pgSQL). Na
-- prática, mesmo com a participação já existindo, a condição falhava,
-- fazendo a função achar que a pessoa nunca tinha começado — e, ao tentar
-- registrar de novo, colidir com a chave única já existente (erro 23505).
--
-- Corrige usando a variável especial FOUND (que o PL/pgSQL mantém de forma
-- confiável após qualquer SELECT INTO), tanto na avaliação de equipe quanto
-- no instrumento comportamental compartilhado, por precaução.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. get_team_test_participation_state — decide se mostra o formulário de
--    identificação ou retoma a participação existente.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_team_test_participation_state(p_share_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_test record;
  v_participation_id uuid;
  v_defaults record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_test FROM public.team_tests WHERE share_token = p_share_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'test_not_found';
  END IF;

  SELECT id INTO v_participation_id FROM public.team_test_participations
    WHERE test_id = v_test.id AND collaborator_user_id = v_uid;

  IF FOUND THEN
    RETURN jsonb_build_object('exists', true, 'state', public.fn_build_team_participation_state(v_participation_id));
  END IF;

  IF v_test.status <> 'active' THEN
    RAISE EXCEPTION 'test_closed';
  END IF;

  SELECT full_name, email, phone, sector INTO v_defaults
    FROM public.team_test_participations
    WHERE collaborator_user_id = v_uid AND company_id = v_test.company_id
    ORDER BY created_at DESC LIMIT 1;

  RETURN jsonb_build_object(
    'exists', false,
    'test', jsonb_build_object(
      'id', v_test.id, 'title', v_test.title, 'role_mode', v_test.role_mode, 'fixed_role_title', v_test.fixed_role_title
    ),
    'defaults', jsonb_build_object(
      'full_name', v_defaults.full_name, 'email', v_defaults.email, 'phone', v_defaults.phone, 'sector', v_defaults.sector
    )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. start_team_test_participation — a mesma falha fazia ignorar a
--    participação já existente e tentar inserir de novo (23505).
-- ----------------------------------------------------------------------------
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
  v_existing_id uuid;
  v_version_id uuid;
  v_new_participation_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_test FROM public.team_tests WHERE share_token = p_share_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'test_not_found';
  END IF;

  -- Serializa chamadas concorrentes para a mesma (teste, pessoa).
  PERFORM pg_advisory_xact_lock(hashtextextended(v_test.id::text || ':' || v_uid::text, 0));

  SELECT id INTO v_existing_id FROM public.team_test_participations
    WHERE test_id = v_test.id AND collaborator_user_id = v_uid;
  IF FOUND THEN
    RETURN public.fn_build_team_participation_state(v_existing_id); -- idempotente: retoma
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

-- ----------------------------------------------------------------------------
-- 3. start_behavioral_attempt / start_team_behavioral_attempt — por
--    precaução (mesmo padrão, mesma correção, embora com menor impacto
--    prático porque o INSERT já usa ON CONFLICT DO NOTHING como rede de
--    segurança). Mantém o comportamento idêntico, só troca IS NULL por FOUND.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_behavioral_attempt(p_job_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_job record;
  v_version record;
  v_attempt record;
  v_items jsonb;
  v_responses jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_job FROM public.jobs WHERE id = p_job_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'job_not_found';
  END IF;
  IF NOT v_job.requires_behavioral_assessment THEN
    RAISE EXCEPTION 'assessment_not_enabled_for_job';
  END IF;

  SELECT * INTO v_version FROM public.behavioral_instrument_versions
    WHERE status = 'published'
    ORDER BY version_number DESC
    LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no_published_version';
  END IF;

  SELECT * INTO v_attempt FROM public.behavioral_assessment_attempts
    WHERE candidate_id = v_uid AND version_id = v_version.id;

  IF NOT FOUND THEN
    INSERT INTO public.behavioral_assessment_attempts (candidate_id, version_id, status)
    VALUES (v_uid, v_version.id, 'in_progress')
    ON CONFLICT (candidate_id, version_id) DO NOTHING;

    SELECT * INTO v_attempt FROM public.behavioral_assessment_attempts
      WHERE candidate_id = v_uid AND version_id = v_version.id;
  END IF;

  SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', i.id, 'item_code', i.item_code, 'dimension', i.dimension,
        'order_index', i.order_index, 'statement', i.statement
      ) ORDER BY i.order_index
    ), '[]'::jsonb)
    INTO v_items
    FROM public.behavioral_instrument_items i
    WHERE i.version_id = v_version.id AND i.is_active = true;

  SELECT COALESCE(jsonb_object_agg(r.item_id::text, r.value), '{}'::jsonb)
    INTO v_responses
    FROM public.behavioral_assessment_responses r
    WHERE r.attempt_id = v_attempt.id;

  RETURN jsonb_build_object(
    'attempt_id', v_attempt.id,
    'status', v_attempt.status,
    'version_id', v_version.id,
    'version_number', v_version.version_number,
    'methodology_notes', v_version.methodology_notes,
    'items', v_items,
    'responses', v_responses,
    'started_at', v_attempt.started_at,
    'completed_at', v_attempt.completed_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.start_team_behavioral_attempt(p_participation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_part record;
  v_version record;
  v_attempt record;
  v_items jsonb;
  v_responses jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_part FROM public.team_test_participations WHERE id = p_participation_id;
  IF NOT FOUND OR v_part.collaborator_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'participation_not_found';
  END IF;

  SELECT * INTO v_version FROM public.behavioral_instrument_versions
    WHERE status = 'published'
    ORDER BY version_number DESC
    LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no_published_version';
  END IF;

  SELECT * INTO v_attempt FROM public.behavioral_assessment_attempts
    WHERE candidate_id = v_uid AND version_id = v_version.id;

  IF NOT FOUND THEN
    INSERT INTO public.behavioral_assessment_attempts (candidate_id, version_id, status)
    VALUES (v_uid, v_version.id, 'in_progress')
    ON CONFLICT (candidate_id, version_id) DO NOTHING;

    SELECT * INTO v_attempt FROM public.behavioral_assessment_attempts
      WHERE candidate_id = v_uid AND version_id = v_version.id;
  END IF;

  UPDATE public.team_test_participations
    SET behavioral_attempt_id = v_attempt.id, updated_at = now()
    WHERE id = p_participation_id AND behavioral_attempt_id IS NULL;

  SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', i.id, 'item_code', i.item_code, 'dimension', i.dimension,
        'order_index', i.order_index, 'statement', i.statement
      ) ORDER BY i.order_index
    ), '[]'::jsonb)
    INTO v_items
    FROM public.behavioral_instrument_items i
    WHERE i.version_id = v_version.id AND i.is_active = true;

  SELECT COALESCE(jsonb_object_agg(r.item_id::text, r.value), '{}'::jsonb)
    INTO v_responses
    FROM public.behavioral_assessment_responses r
    WHERE r.attempt_id = v_attempt.id;

  RETURN jsonb_build_object(
    'attempt_id', v_attempt.id,
    'status', v_attempt.status,
    'version_id', v_version.id,
    'version_number', v_version.version_number,
    'methodology_notes', v_version.methodology_notes,
    'items', v_items,
    'responses', v_responses,
    'started_at', v_attempt.started_at,
    'completed_at', v_attempt.completed_at
  );
END;
$$;
