-- ----------------------------------------------------------------------------
-- Análise de Equipe: diferenciação explícita do estado da etapa comportamental
-- e permissão de completá-la depois do relatório pronto (catch-up), sem
-- retrabalho das demais etapas.
--
-- Estados possíveis de `behavioral_status`:
--   'pending'            -> ainda não chegou/concluiu a etapa (em andamento)
--   'completed'          -> tentativa vinculada está concluída
--   'skipped_unavailable'-> calculado ao vivo, na finalização: a tentativa não
--                           estava concluída E não havia instrumento publicado
--                           naquele momento (fato verificado, não suposição)
--   'unknown_historical' -> inferido só no backfill abaixo, para avaliações
--                           finalizadas ANTES de esta coluna existir. Não dá
--                           para saber com certeza, a partir do dado histórico
--                           disponível, se a etapa foi pulada por
--                           indisponibilidade real ou por outro motivo — então
--                           não assumimos 'skipped_unavailable' para elas.
-- (Não existe estado para "opcional não respondida" porque a etapa
--  comportamental nunca é opcional quando há instrumento publicado — ela só
--  é pulada quando de fato indisponível, e isso fica registrado aqui.)
-- ----------------------------------------------------------------------------

ALTER TABLE public.team_test_participations
  ADD COLUMN IF NOT EXISTS behavioral_status text NOT NULL DEFAULT 'pending'
    CHECK (behavioral_status IN ('pending', 'completed', 'skipped_unavailable', 'unknown_historical'));

-- Backfill: avaliações já finalizadas (completed_at preenchido) antes desta
-- coluna existir. Só registramos 'completed' quando há prova positiva (a
-- tentativa vinculada está, de fato, concluída); no caso contrário,
-- marcamos 'unknown_historical' em vez de presumir indisponibilidade —
-- preservando a incerteza em vez de fabricar um motivo.
UPDATE public.team_test_participations
SET behavioral_status = CASE
  WHEN behavioral_attempt_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.behavioral_assessment_attempts a
    WHERE a.id = team_test_participations.behavioral_attempt_id AND a.status = 'completed'
  ) THEN 'completed'
  WHEN completed_at IS NOT NULL THEN 'unknown_historical'
  ELSE 'pending'
END
WHERE completed_at IS NOT NULL;

-- ----------------------------------------------------------------------------
-- fn_build_team_participation_state: expõe behavioral_status ao cliente.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_build_team_participation_state(p_participation_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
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
    'time_in_role', p.time_in_role,
    'activities_description', p.activities_description,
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
    'behavioral_status', p.behavioral_status,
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
-- save_team_participation_step: na finalização, registra o motivo real de
-- behavioral_status (em vez de só validar se pode seguir em frente).
-- ----------------------------------------------------------------------------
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
  v_behavioral_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  -- Usa FOUND em vez de "v_part IS NULL": para um record genérico, essa
  -- comparação já se mostrou não confiável neste projeto para detectar
  -- "nenhuma linha encontrada" (ver start_team_test_participation).
  SELECT * INTO v_part FROM public.team_test_participations WHERE id = p_participation_id;
  IF NOT FOUND OR v_part.collaborator_user_id IS DISTINCT FROM v_uid THEN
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

    -- Verifica primeiro se a tentativa vinculada já foi concluída — essa é
    -- a única fonte de verdade para "completed". Só quando NÃO está
    -- concluída é que olhamos se há instrumento publicado agora, para
    -- decidir entre "faltou responder" (bloqueia o finalize) e "não havia
    -- instrumento disponível" (não bloqueia, mas fica registrado como tal).
    -- Antes, a ordem era invertida: se não houvesse instrumento publicado
    -- NO MOMENTO DO FINALIZE, a etapa era marcada como pulada mesmo que a
    -- tentativa já estivesse concluída sob uma versão publicada
    -- posteriormente despublicada — perdendo um resultado real.
    SELECT (att.status = 'completed') INTO v_behavioral_done
      FROM public.behavioral_assessment_attempts att
      WHERE att.id = v_part.behavioral_attempt_id;
    v_behavioral_done := COALESCE(v_behavioral_done, FALSE);

    IF v_behavioral_done THEN
      v_behavioral_status := 'completed';
    ELSE
      SELECT EXISTS (SELECT 1 FROM public.behavioral_instrument_versions WHERE status = 'published') INTO v_has_published_instrument;
      IF v_has_published_instrument THEN
        v_behavioral_status := NULL; -- há instrumento, mas não foi respondido: bloqueia abaixo
      ELSE
        v_behavioral_status := 'skipped_unavailable';
      END IF;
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
    IF v_behavioral_status IS NULL THEN
      RAISE EXCEPTION 'incomplete_behavioral_assessment';
    END IF;
    IF v_part.interests IS NULL THEN
      RAISE EXCEPTION 'incomplete_interests';
    END IF;

    UPDATE public.team_test_participations
      SET status = 'responses_completed', completed_at = now(), updated_at = now(),
          behavioral_status = v_behavioral_status
      WHERE id = p_participation_id;

  ELSE
    RAISE EXCEPTION 'invalid_step: %', p_step;
  END IF;

  RETURN public.fn_build_team_participation_state(p_participation_id);
END;
$$;

REVOKE ALL ON FUNCTION public.save_team_participation_step(uuid, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_team_participation_step(uuid, text, jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- record_team_behavioral_catchup: permite ao próprio colaborador, mesmo após
-- o relatório já estar pronto, registrar que concluiu a etapa comportamental
-- que antes foi pulada por indisponibilidade (instrumento publicado depois).
-- Isso NÃO reabre nenhuma outra etapa e NÃO apaga o relatório anterior — só
-- volta o status para 'responses_completed' para que uma reanálise (que já
-- preserva histórico) possa incorporar o novo dado.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_team_behavioral_catchup(p_participation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_part record;
  v_attempt_done boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_part FROM public.team_test_participations WHERE id = p_participation_id;
  IF NOT FOUND OR v_part.collaborator_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'participation_not_found';
  END IF;
  IF v_part.behavioral_status <> 'skipped_unavailable' THEN
    RAISE EXCEPTION 'no_catchup_pending';
  END IF;

  -- Uma reanálise pode estar em voo (status='analyzing') neste exato
  -- instante, com uma cópia da linha já lida antes deste UPDATE. Em vez de
  -- deixar correr a corrida (o relatório gerado por essa análise em voo
  -- poderia registrar um behavioral_status desatualizado), recusamos
  -- explicitamente e pedimos para tentar de novo — sem perder a tentativa
  -- comportamental já concluída, que continua salva de qualquer forma.
  IF v_part.status = 'analyzing' THEN
    RAISE EXCEPTION 'analysis_in_progress';
  END IF;

  SELECT (att.status = 'completed') INTO v_attempt_done
    FROM public.behavioral_assessment_attempts att
    WHERE att.id = v_part.behavioral_attempt_id;
  IF NOT COALESCE(v_attempt_done, FALSE) THEN
    RAISE EXCEPTION 'behavioral_not_completed_yet';
  END IF;

  UPDATE public.team_test_participations
    SET behavioral_status = 'completed',
        status = CASE WHEN status IN ('report_ready', 'analysis_failed') THEN 'responses_completed' ELSE status END,
        updated_at = now()
    WHERE id = p_participation_id;

  RETURN public.fn_build_team_participation_state(p_participation_id);
END;
$$;

REVOKE ALL ON FUNCTION public.record_team_behavioral_catchup(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_team_behavioral_catchup(uuid) TO authenticated;
