-- ============================================================================
-- Análise de Equipe v2: "Testes" compartilháveis (substitui o modelo anterior
-- de convite individual por colaborador pré-cadastrado)
-- ============================================================================
-- Resumo da mudança de modelo:
--   * Antes: o RH cadastrava cada colaborador e criava um convite individual.
--   * Agora: o RH cria um "teste" (uma rodada de avaliação) com UM único link
--     compartilhável (token imprevisível). Cada pessoa que abre o link se
--     identifica (login do projeto) e gera sua própria "participação" —
--     várias pessoas podem usar o mesmo link, inclusive com cargos
--     diferentes quando o teste permite "cada colaborador informa seu cargo".
--   * Como nada em produção depende ainda do modelo anterior (tabelas
--     criadas nesta mesma funcionalidade, na sessão anterior), esta migration
--     remove as tabelas/funções antigas e recria o esquema do zero — não há
--     dado real a preservar.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Remove o esquema anterior (team_members / team_evaluations / convites)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_set_team_eval_company ON public.team_evaluations;
DROP TRIGGER IF EXISTS trg_set_tjpv_company ON public.team_job_profile_versions;
DROP TRIGGER IF EXISTS trg_tjpv_immutable ON public.team_job_profile_versions;

DROP TABLE IF EXISTS public.team_evaluation_invites CASCADE;
DROP TABLE IF EXISTS public.team_evaluations CASCADE;
DROP TABLE IF EXISTS public.team_job_profile_versions CASCADE;
DROP TABLE IF EXISTS public.team_members CASCADE;

DROP FUNCTION IF EXISTS public.renew_team_evaluation_invite(uuid);
DROP FUNCTION IF EXISTS public.start_team_behavioral_attempt(uuid);
DROP FUNCTION IF EXISTS public.save_team_evaluation_step(uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.accept_team_invite(uuid);
DROP FUNCTION IF EXISTS public.get_team_invite_preview(uuid);
DROP FUNCTION IF EXISTS public.fn_build_team_evaluation_state(uuid);
DROP FUNCTION IF EXISTS public.fn_set_team_evaluation_company();
DROP FUNCTION IF EXISTS public.fn_guard_team_job_profile_version_immutable();
DROP FUNCTION IF EXISTS public.fn_set_team_job_profile_version_company();

-- ----------------------------------------------------------------------------
-- 1. Versões do perfil de referência do cargo (geradas pela IA; podem ser
--    revisadas pelo gestor — modo "fixo" — ou confirmadas pelo próprio
--    colaborador — modo "autoinformado").
-- ----------------------------------------------------------------------------
CREATE TABLE public.team_job_profile_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role_title_input text NOT NULL,
  sector text,
  time_in_role text,
  activities_description text,
  context_notes text,
  generated_by text NOT NULL CHECK (generated_by IN ('gestor', 'colaborador')),
  ai_profile jsonb NOT NULL,
  reviewed_profile jsonb NOT NULL,
  assumptions text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  approved_by uuid
);

CREATE INDEX idx_tjpv_company ON public.team_job_profile_versions(company_id);

ALTER TABLE public.team_job_profile_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tjpv_company_all" ON public.team_job_profile_versions
  FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

CREATE POLICY "tjpv_superadmin_all" ON public.team_job_profile_versions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- Um colaborador autoinformando seu cargo nunca escreve aqui diretamente —
-- a linha é criada pela função start_team_test_participation (SECURITY
-- DEFINER, seção 6), já com status 'approved'.

-- Imutabilidade: uma vez aprovada, a versão não muda mais (preserva o
-- retrato histórico de qualquer participação que a usou). Uma revisão deve
-- gerar uma nova versão.
CREATE OR REPLACE FUNCTION public.fn_guard_team_job_profile_version_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'approved' AND (
    NEW.role_title_input IS DISTINCT FROM OLD.role_title_input
    OR NEW.ai_profile IS DISTINCT FROM OLD.ai_profile
    OR NEW.reviewed_profile IS DISTINCT FROM OLD.reviewed_profile
  ) THEN
    RAISE EXCEPTION 'job_profile_version_immutable: versão já aprovada; crie uma nova versão para revisar o perfil';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tjpv_immutable
  BEFORE UPDATE ON public.team_job_profile_versions
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_team_job_profile_version_immutable();

-- ----------------------------------------------------------------------------
-- 2. Testes (rodadas de avaliação com um único link compartilhável)
-- ----------------------------------------------------------------------------
CREATE TABLE public.team_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  sector text,
  deadline timestamptz,
  role_mode text NOT NULL CHECK (role_mode IN ('fixed', 'self_reported')),
  fixed_role_title text,
  job_profile_version_id uuid REFERENCES public.team_job_profile_versions(id),
  share_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by uuid,
  CHECK (role_mode = 'self_reported' OR (fixed_role_title IS NOT NULL AND job_profile_version_id IS NOT NULL))
);

CREATE INDEX idx_team_tests_company ON public.team_tests(company_id);
CREATE INDEX idx_team_tests_share_token ON public.team_tests(share_token);

ALTER TABLE public.team_tests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tt_company_all" ON public.team_tests
  FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

CREATE POLICY "tt_superadmin_all" ON public.team_tests
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- O link público nunca lê esta tabela diretamente: a prévia (título,
-- descrição, empresa, prazo) é servida por get_team_test_preview (seção 6),
-- que devolve só os campos necessários para a página de apresentação.

-- ----------------------------------------------------------------------------
-- 3. Participações (uma por identidade verificada, por rodada de teste)
-- ----------------------------------------------------------------------------
CREATE TABLE public.team_test_participations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.team_tests(id) ON DELETE CASCADE,
  company_id uuid NOT NULL,
  collaborator_user_id uuid NOT NULL,
  full_name text NOT NULL,
  email text,
  phone text,
  sector text,
  role_title_input text NOT NULL,
  time_in_role text,
  activities_description text,
  job_profile_version_id uuid NOT NULL REFERENCES public.team_job_profile_versions(id),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN (
    'in_progress', 'responses_completed', 'analyzing', 'report_ready', 'analysis_failed'
  )),
  resume_url text,
  profile_confirmation jsonb,
  experience_confirmation jsonb,
  self_assessment jsonb,
  technical_quiz jsonb,
  behavioral_attempt_id uuid REFERENCES public.behavioral_assessment_attempts(id),
  interests jsonb,
  report jsonb,
  report_generated_at timestamptz,
  report_input_snapshot jsonb,
  analysis_error text,
  analysis_locked_at timestamptz,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (test_id, collaborator_user_id)
);

CREATE INDEX idx_ttp_test ON public.team_test_participations(test_id);
CREATE INDEX idx_ttp_company ON public.team_test_participations(company_id);
CREATE INDEX idx_ttp_collaborator ON public.team_test_participations(collaborator_user_id);

CREATE OR REPLACE FUNCTION public.fn_set_team_participation_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  SELECT company_id INTO NEW.company_id FROM public.team_tests WHERE id = NEW.test_id;
  IF NEW.company_id IS NULL THEN
    RAISE EXCEPTION 'team_test_not_found';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_ttp_company
  BEFORE INSERT ON public.team_test_participations
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_team_participation_company();

ALTER TABLE public.team_test_participations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ttp_company_all" ON public.team_test_participations
  FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

CREATE POLICY "ttp_superadmin_all" ON public.team_test_participations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- O colaborador NUNCA lê/escreve esta tabela diretamente — toda interação
-- dele acontece pelas funções RPC da seção 6, que verificam
-- collaborator_user_id = auth.uid() internamente e nunca devolvem o
-- relatório final a ele.

-- ----------------------------------------------------------------------------
-- 4. Helper interno: monta o estado completo de uma participação
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_build_team_participation_state(p_participation_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'participation_id', p.id,
    'test_id', p.test_id,
    'status', p.status,
    'company_name', c.name,
    'test_title', t.title,
    'participant', jsonb_build_object('full_name', p.full_name, 'sector', p.sector, 'role_title_input', p.role_title_input),
    'job_profile', jsonb_build_object(
      'role_title_input', v.role_title_input,
      'reviewed_profile', v.reviewed_profile,
      'generated_by', v.generated_by,
      'assumptions', v.assumptions
    ),
    'profile_confirmation', p.profile_confirmation,
    'experience_confirmation', p.experience_confirmation,
    'self_assessment', p.self_assessment,
    'technical_quiz', p.technical_quiz,
    'interests', p.interests,
    'resume_url', p.resume_url,
    'behavioral', CASE WHEN p.behavioral_attempt_id IS NULL THEN NULL ELSE (
      SELECT jsonb_build_object('attempt_id', att.id, 'status', att.status, 'completed_at', att.completed_at)
      FROM public.behavioral_assessment_attempts att WHERE att.id = p.behavioral_attempt_id
    ) END,
    'behavioral_instrument_available', EXISTS (SELECT 1 FROM public.behavioral_instrument_versions WHERE status = 'published'),
    'started_at', p.started_at,
    'completed_at', p.completed_at
  )
  FROM public.team_test_participations p
  JOIN public.team_tests t ON t.id = p.test_id
  JOIN public.team_job_profile_versions v ON v.id = p.job_profile_version_id
  JOIN public.companies c ON c.id = p.company_id
  WHERE p.id = p_participation_id;
$$;

REVOKE ALL ON FUNCTION public.fn_build_team_participation_state(uuid) FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 5. Imutabilidade do item ativo: ajuste necessário, pois o instrumento
--    comportamental continua o mesmo (nenhuma mudança aqui) — apenas
--    documentando que start_team_behavioral_attempt (seção 6) é a única
--    ponte entre participações de equipe e o instrumento já existente.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 6. Funções RPC
-- ----------------------------------------------------------------------------

-- 6.1 Prévia pública do teste (sem exigir autenticação)
CREATE OR REPLACE FUNCTION public.get_team_test_preview(p_share_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_test record;
  v_company_name text;
  v_has_participation boolean := false;
BEGIN
  SELECT * INTO v_test FROM public.team_tests WHERE share_token = p_share_token;
  IF v_test IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'not_found');
  END IF;

  SELECT name INTO v_company_name FROM public.companies WHERE id = v_test.company_id;

  IF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.team_test_participations
      WHERE test_id = v_test.id AND collaborator_user_id = auth.uid()
    ) INTO v_has_participation;
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'test_id', v_test.id,
    'status', v_test.status,
    'company_name', v_company_name,
    'title', v_test.title,
    'description', v_test.description,
    'deadline', v_test.deadline,
    'role_mode', v_test.role_mode,
    'fixed_role_title', v_test.fixed_role_title,
    'already_participating', v_has_participation
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_team_test_preview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_team_test_preview(uuid) TO anon, authenticated;

-- 6.2 Estado da participação do usuário autenticado neste teste (para saber
--     se deve mostrar o formulário de identificação ou retomar direto).
CREATE OR REPLACE FUNCTION public.get_team_test_participation_state(p_share_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_test record;
  v_participation record;
  v_defaults record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_test FROM public.team_tests WHERE share_token = p_share_token;
  IF v_test IS NULL THEN
    RAISE EXCEPTION 'test_not_found';
  END IF;

  SELECT * INTO v_participation FROM public.team_test_participations
    WHERE test_id = v_test.id AND collaborator_user_id = v_uid;

  IF v_participation IS NOT NULL THEN
    RETURN jsonb_build_object('exists', true, 'state', public.fn_build_team_participation_state(v_participation.id));
  END IF;

  IF v_test.status <> 'active' THEN
    RAISE EXCEPTION 'test_closed';
  END IF;

  -- Reaproveita dados de identidade da participação mais recente desta
  -- mesma pessoa na mesma empresa, evitando duplicação por nome.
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

REVOKE ALL ON FUNCTION public.get_team_test_participation_state(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_team_test_participation_state(uuid) TO authenticated;

-- 6.3 Cria (ou retoma, idempotente) a participação do usuário autenticado.
--     No modo "self_reported", recebe o perfil já gerado pela IA (a
--     geração em si acontece na edge function, que não tem acesso ao banco
--     com os privilégios certos para validar o vínculo) e cria a versão do
--     perfil nesta mesma transação.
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

REVOKE ALL ON FUNCTION public.start_team_test_participation(uuid, text, text, text, text, text, text, text, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_team_test_participation(uuid, text, text, text, text, text, text, text, jsonb, jsonb) TO authenticated;

-- 6.4 Salva o progresso de uma etapa (tolerante a reenvio); "finalize"
--     valida completude e conclui de forma idempotente.
CREATE OR REPLACE FUNCTION public.save_team_participation_step(p_participation_id uuid, p_step text, p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_part record;
  v_has_published_instrument boolean;
  v_behavioral_done boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_part FROM public.team_test_participations WHERE id = p_participation_id;
  IF v_part IS NULL OR v_part.collaborator_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'participation_not_found';
  END IF;
  IF v_part.status NOT IN ('in_progress', 'responses_completed') THEN
    RAISE EXCEPTION 'participation_not_editable';
  END IF;

  IF p_step = 'profile_ack' THEN
    UPDATE public.team_test_participations
      SET profile_confirmation = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_participation_id;

  ELSIF p_step = 'experience' THEN
    UPDATE public.team_test_participations
      SET experience_confirmation = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_participation_id;

  ELSIF p_step = 'resume_url' THEN
    UPDATE public.team_test_participations
      SET resume_url = (p_data->>'resume_url'), updated_at = now()
      WHERE id = p_participation_id;

  ELSIF p_step = 'self_assessment' THEN
    UPDATE public.team_test_participations
      SET self_assessment = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_participation_id;

  ELSIF p_step = 'quiz_answers' THEN
    IF v_part.technical_quiz IS NULL THEN
      RAISE EXCEPTION 'quiz_not_generated';
    END IF;
    UPDATE public.team_test_participations
      SET technical_quiz = jsonb_set(technical_quiz, '{answers}', COALESCE(p_data->'answers', '{}'::jsonb)) || jsonb_build_object('answered_at', now()),
          updated_at = now()
      WHERE id = p_participation_id;

  ELSIF p_step = 'interests' THEN
    UPDATE public.team_test_participations
      SET interests = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_participation_id;

  ELSIF p_step = 'finalize' THEN
    IF v_part.status = 'responses_completed' THEN
      RETURN public.fn_build_team_participation_state(p_participation_id); -- idempotente
    END IF;

    SELECT EXISTS (SELECT 1 FROM public.behavioral_instrument_versions WHERE status = 'published') INTO v_has_published_instrument;
    v_behavioral_done := TRUE;
    IF v_has_published_instrument THEN
      SELECT (att.status = 'completed') INTO v_behavioral_done
        FROM public.behavioral_assessment_attempts att
        WHERE att.id = v_part.behavioral_attempt_id;
      v_behavioral_done := COALESCE(v_behavioral_done, FALSE);
    END IF;

    IF v_part.profile_confirmation IS NULL OR (v_part.profile_confirmation->>'confirmed')::boolean IS NOT TRUE THEN
      RAISE EXCEPTION 'incomplete_profile_confirmation';
    END IF;
    IF v_part.experience_confirmation IS NULL THEN
      RAISE EXCEPTION 'incomplete_experience_confirmation';
    END IF;
    IF v_part.self_assessment IS NULL THEN
      RAISE EXCEPTION 'incomplete_self_assessment';
    END IF;
    IF v_part.technical_quiz IS NULL OR jsonb_typeof(v_part.technical_quiz->'answers') IS DISTINCT FROM 'object'
       OR (SELECT count(*) FROM jsonb_object_keys(v_part.technical_quiz->'answers')) < (SELECT jsonb_array_length(v_part.technical_quiz->'questions')) THEN
      RAISE EXCEPTION 'incomplete_technical_quiz';
    END IF;
    IF NOT v_behavioral_done THEN
      RAISE EXCEPTION 'incomplete_behavioral_assessment';
    END IF;
    IF v_part.interests IS NULL THEN
      RAISE EXCEPTION 'incomplete_interests';
    END IF;

    UPDATE public.team_test_participations
      SET status = 'responses_completed', completed_at = now(), updated_at = now()
      WHERE id = p_participation_id;

  ELSE
    RAISE EXCEPTION 'invalid_step: %', p_step;
  END IF;

  RETURN public.fn_build_team_participation_state(p_participation_id);
END;
$$;

REVOKE ALL ON FUNCTION public.save_team_participation_step(uuid, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_team_participation_step(uuid, text, jsonb) TO authenticated;

-- 6.5 Avaliação comportamental no contexto de uma participação de teste de
--     equipe (mesmo instrumento/tabelas já existentes).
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
  IF v_part IS NULL OR v_part.collaborator_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'participation_not_found';
  END IF;

  SELECT * INTO v_version FROM public.behavioral_instrument_versions
    WHERE status = 'published'
    ORDER BY version_number DESC
    LIMIT 1;
  IF v_version IS NULL THEN
    RAISE EXCEPTION 'no_published_version';
  END IF;

  SELECT * INTO v_attempt FROM public.behavioral_assessment_attempts
    WHERE candidate_id = v_uid AND version_id = v_version.id;

  IF v_attempt IS NULL THEN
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

REVOKE ALL ON FUNCTION public.start_team_behavioral_attempt(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_team_behavioral_attempt(uuid) TO authenticated;
