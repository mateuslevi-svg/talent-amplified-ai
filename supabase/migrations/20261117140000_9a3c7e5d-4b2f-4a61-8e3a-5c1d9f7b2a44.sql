-- ============================================================================
-- Análise de Equipe (avaliação de colaboradores atuais via fluxo seletivo)
-- ============================================================================
-- Resumo:
--   * Permite à empresa cadastrar um colaborador (sem catálogo prévio de
--     cargos), gerar via IA uma proposta de perfil de referência do cargo
--     digitado, revisar/editar essa proposta, convidar o colaborador por um
--     link individual e coletar: confirmação de experiência, autoavaliação,
--     questionário técnico/situacional gerado a partir do perfil aprovado,
--     avaliação comportamental (reaproveita o instrumento já existente) e
--     interesses profissionais.
--   * Toda escrita do colaborador acontece via funções RPC SECURITY DEFINER
--     que verificam o vínculo do convite aceito com auth.uid() — nenhuma
--     policy de SELECT/INSERT/UPDATE é concedida à role "authenticated" nas
--     tabelas de avaliação/convite para além do próprio RH da empresa.
--   * Versões do perfil de referência usadas por uma avaliação não-rascunho
--     ficam protegidas contra edição retroativa (preserva o retrato
--     histórico); revisões geram uma nova versão.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Colaboradores (podem existir antes de qualquer vínculo de conta)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text,
  phone text,
  sector text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_members_company ON public.team_members(company_id);

ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tm_company_all" ON public.team_members;
CREATE POLICY "tm_company_all" ON public.team_members
  FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

DROP POLICY IF EXISTS "tm_superadmin_all" ON public.team_members;
CREATE POLICY "tm_superadmin_all" ON public.team_members
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- Nenhuma policy para o colaborador: ele nunca lê esta tabela diretamente.

-- ----------------------------------------------------------------------------
-- 2. Versões do perfil de referência do cargo (proposta da IA + revisão do RH)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_job_profile_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  team_member_id uuid NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  role_title_input text NOT NULL,
  sector text,
  time_in_role text,
  activities_description text,
  context_notes text,
  ai_profile jsonb NOT NULL,
  reviewed_profile jsonb NOT NULL,
  assumptions text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  approved_by uuid
);

CREATE INDEX IF NOT EXISTS idx_tjpv_member ON public.team_job_profile_versions(team_member_id);
CREATE INDEX IF NOT EXISTS idx_tjpv_company ON public.team_job_profile_versions(company_id);

-- O company_id é sempre derivado do colaborador referenciado, nunca do
-- valor enviado pelo cliente — impede criar uma versão "dentro" de outra
-- empresa só porque a RLS de INSERT checa o valor final da linha.
CREATE OR REPLACE FUNCTION public.fn_set_team_job_profile_version_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  SELECT company_id INTO NEW.company_id FROM public.team_members WHERE id = NEW.team_member_id;
  IF NEW.company_id IS NULL THEN
    RAISE EXCEPTION 'team_member_not_found';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_tjpv_company ON public.team_job_profile_versions;
CREATE TRIGGER trg_set_tjpv_company
  BEFORE INSERT ON public.team_job_profile_versions
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_team_job_profile_version_company();

-- Imutabilidade: uma versão já usada por uma avaliação que saiu do estado
-- "draft" não pode mais ter seus campos centrais alterados — isso preserva o
-- retrato histórico do que foi efetivamente avaliado. Uma revisão deve criar
-- uma nova versão.
CREATE OR REPLACE FUNCTION public.fn_guard_team_job_profile_version_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role_title_input IS DISTINCT FROM OLD.role_title_input
      OR NEW.ai_profile IS DISTINCT FROM OLD.ai_profile
      OR NEW.reviewed_profile IS DISTINCT FROM OLD.reviewed_profile)
     AND EXISTS (
       SELECT 1 FROM public.team_evaluations ev
       WHERE ev.job_profile_version_id = NEW.id AND ev.status <> 'draft'
     )
  THEN
    RAISE EXCEPTION 'job_profile_version_in_use: esta versão já foi usada em uma avaliação em andamento ou concluída; crie uma nova versão para revisar o perfil';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tjpv_immutable ON public.team_job_profile_versions;
CREATE TRIGGER trg_tjpv_immutable
  BEFORE UPDATE ON public.team_job_profile_versions
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_team_job_profile_version_immutable();

ALTER TABLE public.team_job_profile_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tjpv_company_all" ON public.team_job_profile_versions;
CREATE POLICY "tjpv_company_all" ON public.team_job_profile_versions
  FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

DROP POLICY IF EXISTS "tjpv_superadmin_all" ON public.team_job_profile_versions;
CREATE POLICY "tjpv_superadmin_all" ON public.team_job_profile_versions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ----------------------------------------------------------------------------
-- 3. Avaliações de colaborador
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  team_member_id uuid NOT NULL REFERENCES public.team_members(id) ON DELETE CASCADE,
  job_profile_version_id uuid NOT NULL REFERENCES public.team_job_profile_versions(id),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'invite_sent', 'in_progress', 'responses_completed',
    'analyzing', 'report_ready', 'analysis_failed'
  )),
  collaborator_user_id uuid,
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
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_eval_company ON public.team_evaluations(company_id);
CREATE INDEX IF NOT EXISTS idx_team_eval_member ON public.team_evaluations(team_member_id);
CREATE INDEX IF NOT EXISTS idx_team_eval_collaborator ON public.team_evaluations(collaborator_user_id);

CREATE OR REPLACE FUNCTION public.fn_set_team_evaluation_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  SELECT company_id INTO NEW.company_id FROM public.team_members WHERE id = NEW.team_member_id;
  IF NEW.company_id IS NULL THEN
    RAISE EXCEPTION 'team_member_not_found';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.team_job_profile_versions v
    WHERE v.id = NEW.job_profile_version_id AND v.team_member_id = NEW.team_member_id
  ) THEN
    RAISE EXCEPTION 'job_profile_version_mismatch';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_team_eval_company ON public.team_evaluations;
CREATE TRIGGER trg_set_team_eval_company
  BEFORE INSERT ON public.team_evaluations
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_team_evaluation_company();

ALTER TABLE public.team_evaluations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "te_company_all" ON public.team_evaluations;
CREATE POLICY "te_company_all" ON public.team_evaluations
  FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

DROP POLICY IF EXISTS "te_superadmin_all" ON public.team_evaluations;
CREATE POLICY "te_superadmin_all" ON public.team_evaluations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- O colaborador NUNCA lê/escreve esta tabela diretamente — toda interação
-- dele acontece pelas funções RPC abaixo (seção 6), que verificam
-- collaborator_user_id = auth.uid() internamente e retornam apenas o
-- necessário para responder/retomar a avaliação (nunca o relatório final).

-- ----------------------------------------------------------------------------
-- 4. Convites individuais (token aleatório, com expiração e revogação)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_evaluation_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id uuid NOT NULL UNIQUE REFERENCES public.team_evaluations(id) ON DELETE CASCADE,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  email text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  accepted_at timestamptz,
  accepted_by uuid,
  resend_count integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tei_token ON public.team_evaluation_invites(token);

ALTER TABLE public.team_evaluation_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tei_company_all" ON public.team_evaluation_invites;
CREATE POLICY "tei_company_all" ON public.team_evaluation_invites
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.team_evaluations e
      WHERE e.id = team_evaluation_invites.evaluation_id
        AND e.company_id = public.get_user_company_id(auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.team_evaluations e
      WHERE e.id = team_evaluation_invites.evaluation_id
        AND e.company_id = public.get_user_company_id(auth.uid())
    )
  );

DROP POLICY IF EXISTS "tei_superadmin_all" ON public.team_evaluation_invites;
CREATE POLICY "tei_superadmin_all" ON public.team_evaluation_invites
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- Nem "anon" nem o colaborador autenticado têm policy aqui: o acesso ao
-- convite por token acontece exclusivamente pela função get_team_invite_preview
-- (somente leitura, campos mínimos) e accept_team_invite (seção 6).

-- ----------------------------------------------------------------------------
-- 5. Helper interno: monta o "estado" completo de uma avaliação para o
--    colaborador (usado pelas RPCs da seção 6). Não é concedido a ninguém
--    diretamente — cada RPC chamadora já valida o vínculo antes de usá-lo.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_build_team_evaluation_state(p_evaluation_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'evaluation_id', e.id,
    'status', e.status,
    'company_name', c.name,
    'member', jsonb_build_object('full_name', m.full_name, 'sector', m.sector),
    'job_profile', jsonb_build_object(
      'role_title_input', v.role_title_input,
      'reviewed_profile', v.reviewed_profile
    ),
    'profile_confirmation', e.profile_confirmation,
    'experience_confirmation', e.experience_confirmation,
    'self_assessment', e.self_assessment,
    'technical_quiz', e.technical_quiz,
    'interests', e.interests,
    'resume_url', e.resume_url,
    'behavioral', CASE WHEN e.behavioral_attempt_id IS NULL THEN NULL ELSE (
      SELECT jsonb_build_object('attempt_id', att.id, 'status', att.status, 'completed_at', att.completed_at)
      FROM public.behavioral_assessment_attempts att WHERE att.id = e.behavioral_attempt_id
    ) END,
    'behavioral_instrument_available', EXISTS (SELECT 1 FROM public.behavioral_instrument_versions WHERE status = 'published'),
    'started_at', e.started_at,
    'completed_at', e.completed_at
  )
  FROM public.team_evaluations e
  JOIN public.team_members m ON m.id = e.team_member_id
  JOIN public.team_job_profile_versions v ON v.id = e.job_profile_version_id
  JOIN public.companies c ON c.id = e.company_id
  WHERE e.id = p_evaluation_id;
$$;

REVOKE ALL ON FUNCTION public.fn_build_team_evaluation_state(uuid) FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 6. Funções RPC do fluxo do colaborador
-- ----------------------------------------------------------------------------

-- 6.1 Prévia pública do convite (sem autenticação) — apenas o necessário para
--     renderizar a página de destino antes do login.
CREATE OR REPLACE FUNCTION public.get_team_invite_preview(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite record;
  v_member record;
  v_company record;
  v_eval_status text;
  v_friendly_status text;
BEGIN
  SELECT * INTO v_invite FROM public.team_evaluation_invites WHERE token = p_token;
  IF v_invite IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'not_found');
  END IF;

  SELECT status INTO v_eval_status FROM public.team_evaluations WHERE id = v_invite.evaluation_id;

  IF v_invite.status = 'revoked' THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'revoked');
  END IF;
  IF v_invite.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'expired');
  END IF;

  SELECT m.full_name, m.sector, v.role_title_input
    INTO v_member
    FROM public.team_evaluations e
    JOIN public.team_members m ON m.id = e.team_member_id
    JOIN public.team_job_profile_versions v ON v.id = e.job_profile_version_id
    WHERE e.id = v_invite.evaluation_id;

  SELECT c.name INTO v_company
    FROM public.team_evaluations e JOIN public.companies c ON c.id = e.company_id
    WHERE e.id = v_invite.evaluation_id;

  v_friendly_status := CASE
    WHEN v_eval_status = 'report_ready' THEN 'completed'
    WHEN v_eval_status IN ('responses_completed', 'analyzing', 'analysis_failed') THEN 'completed'
    ELSE 'pending'
  END;

  RETURN jsonb_build_object(
    'valid', true,
    'evaluation_status', v_friendly_status,
    'company_name', v_company.name,
    'member_full_name', v_member.full_name,
    'role_title_input', v_member.role_title_input,
    'accepted_by_someone', v_invite.accepted_by IS NOT NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_team_invite_preview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_team_invite_preview(uuid) TO anon, authenticated;

-- 6.2 Troca segura do convite por uma sessão verificada: exige login e
--     vincula o convite/avaliação à conta autenticada (uma vez vinculado,
--     só a mesma conta pode continuar — evita acesso por posse do link).
CREATE OR REPLACE FUNCTION public.accept_team_invite(p_token uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_invite record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_invite FROM public.team_evaluation_invites WHERE token = p_token;
  IF v_invite IS NULL THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;
  IF v_invite.status = 'revoked' THEN
    RAISE EXCEPTION 'invite_revoked';
  END IF;
  IF v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'invite_expired';
  END IF;
  IF v_invite.accepted_by IS NOT NULL AND v_invite.accepted_by IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'invite_claimed_by_other_account';
  END IF;

  IF v_invite.accepted_by IS NULL THEN
    UPDATE public.team_evaluation_invites
      SET accepted_by = v_uid, accepted_at = now(), updated_at = now()
      WHERE id = v_invite.id;
  END IF;

  UPDATE public.team_evaluations
    SET collaborator_user_id = COALESCE(collaborator_user_id, v_uid),
        status = CASE WHEN status IN ('draft', 'invite_sent') THEN 'in_progress' ELSE status END,
        started_at = COALESCE(started_at, now()),
        updated_at = now()
    WHERE id = v_invite.evaluation_id
      AND (collaborator_user_id IS NULL OR collaborator_user_id = v_uid);

  RETURN public.fn_build_team_evaluation_state(v_invite.evaluation_id);
END;
$$;

REVOKE ALL ON FUNCTION public.accept_team_invite(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_team_invite(uuid) TO authenticated;

-- 6.3 Salva o progresso de uma etapa (tolerante a reenvio). "finalize"
--     valida completude e conclui de forma idempotente.
CREATE OR REPLACE FUNCTION public.save_team_evaluation_step(p_evaluation_id uuid, p_step text, p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_eval record;
  v_has_published_instrument boolean;
  v_behavioral_done boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_eval FROM public.team_evaluations WHERE id = p_evaluation_id;
  IF v_eval IS NULL OR v_eval.collaborator_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'evaluation_not_found';
  END IF;
  IF v_eval.status NOT IN ('in_progress', 'responses_completed') THEN
    RAISE EXCEPTION 'evaluation_not_editable';
  END IF;

  IF p_step = 'profile_ack' THEN
    UPDATE public.team_evaluations
      SET profile_confirmation = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_evaluation_id;

  ELSIF p_step = 'experience' THEN
    UPDATE public.team_evaluations
      SET experience_confirmation = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_evaluation_id;

  ELSIF p_step = 'resume_url' THEN
    UPDATE public.team_evaluations
      SET resume_url = (p_data->>'resume_url'), updated_at = now()
      WHERE id = p_evaluation_id;

  ELSIF p_step = 'self_assessment' THEN
    UPDATE public.team_evaluations
      SET self_assessment = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_evaluation_id;

  ELSIF p_step = 'quiz_answers' THEN
    IF v_eval.technical_quiz IS NULL THEN
      RAISE EXCEPTION 'quiz_not_generated';
    END IF;
    UPDATE public.team_evaluations
      SET technical_quiz = jsonb_set(technical_quiz, '{answers}', COALESCE(p_data->'answers', '{}'::jsonb)) || jsonb_build_object('answered_at', now()),
          updated_at = now()
      WHERE id = p_evaluation_id;

  ELSIF p_step = 'interests' THEN
    UPDATE public.team_evaluations
      SET interests = p_data || jsonb_build_object('updated_at', now()), updated_at = now()
      WHERE id = p_evaluation_id;

  ELSIF p_step = 'finalize' THEN
    IF v_eval.status = 'responses_completed' THEN
      RETURN public.fn_build_team_evaluation_state(p_evaluation_id); -- idempotente
    END IF;

    SELECT EXISTS (SELECT 1 FROM public.behavioral_instrument_versions WHERE status = 'published') INTO v_has_published_instrument;
    v_behavioral_done := TRUE;
    IF v_has_published_instrument THEN
      SELECT (att.status = 'completed') INTO v_behavioral_done
        FROM public.behavioral_assessment_attempts att
        WHERE att.id = v_eval.behavioral_attempt_id;
      v_behavioral_done := COALESCE(v_behavioral_done, FALSE);
    END IF;

    IF v_eval.profile_confirmation IS NULL OR (v_eval.profile_confirmation->>'confirmed')::boolean IS NOT TRUE THEN
      RAISE EXCEPTION 'incomplete_profile_confirmation';
    END IF;
    IF v_eval.experience_confirmation IS NULL THEN
      RAISE EXCEPTION 'incomplete_experience_confirmation';
    END IF;
    IF v_eval.self_assessment IS NULL THEN
      RAISE EXCEPTION 'incomplete_self_assessment';
    END IF;
    IF v_eval.technical_quiz IS NULL OR jsonb_typeof(v_eval.technical_quiz->'answers') IS DISTINCT FROM 'object'
       OR (SELECT count(*) FROM jsonb_object_keys(v_eval.technical_quiz->'answers')) < (SELECT jsonb_array_length(v_eval.technical_quiz->'questions')) THEN
      RAISE EXCEPTION 'incomplete_technical_quiz';
    END IF;
    IF NOT v_behavioral_done THEN
      RAISE EXCEPTION 'incomplete_behavioral_assessment';
    END IF;
    IF v_eval.interests IS NULL THEN
      RAISE EXCEPTION 'incomplete_interests';
    END IF;

    UPDATE public.team_evaluations
      SET status = 'responses_completed', completed_at = now(), updated_at = now()
      WHERE id = p_evaluation_id;

  ELSE
    RAISE EXCEPTION 'invalid_step: %', p_step;
  END IF;

  RETURN public.fn_build_team_evaluation_state(p_evaluation_id);
END;
$$;

REVOKE ALL ON FUNCTION public.save_team_evaluation_step(uuid, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_team_evaluation_step(uuid, text, jsonb) TO authenticated;

-- 6.4 Inicia/retoma a avaliação comportamental no contexto de equipe
--     (mesmo instrumento/tabelas da avaliação comportamental de candidatos;
--     aqui a autorização é pelo vínculo da avaliação de equipe, não pela vaga).
CREATE OR REPLACE FUNCTION public.start_team_behavioral_attempt(p_evaluation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_eval record;
  v_version record;
  v_attempt record;
  v_items jsonb;
  v_responses jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_eval FROM public.team_evaluations WHERE id = p_evaluation_id;
  IF v_eval IS NULL OR v_eval.collaborator_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'evaluation_not_found';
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

  UPDATE public.team_evaluations
    SET behavioral_attempt_id = v_attempt.id, updated_at = now()
    WHERE id = p_evaluation_id AND behavioral_attempt_id IS NULL;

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

-- 6.5 Renovar (gera novo token, preserva progresso) ou revogar um convite —
--     ação do RH, protegida pela RLS de team_evaluation_invites (seção 4).
CREATE OR REPLACE FUNCTION public.renew_team_evaluation_invite(p_evaluation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id uuid;
  v_invite record;
BEGIN
  SELECT company_id INTO v_company_id FROM public.team_evaluations WHERE id = p_evaluation_id;
  IF v_company_id IS NULL OR (v_company_id <> public.get_user_company_id(auth.uid()) AND NOT public.has_role(auth.uid(), 'super_admin')) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  UPDATE public.team_evaluation_invites
    SET token = gen_random_uuid(),
        status = 'active',
        expires_at = now() + interval '14 days',
        resend_count = resend_count + 1,
        updated_at = now()
    WHERE evaluation_id = p_evaluation_id
    RETURNING * INTO v_invite;

  IF v_invite IS NULL THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;

  UPDATE public.team_evaluations
    SET status = CASE WHEN status = 'draft' THEN 'invite_sent' ELSE status END, updated_at = now()
    WHERE id = p_evaluation_id;

  RETURN jsonb_build_object('token', v_invite.token, 'expires_at', v_invite.expires_at);
END;
$$;

REVOKE ALL ON FUNCTION public.renew_team_evaluation_invite(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.renew_team_evaluation_invite(uuid) TO authenticated;
