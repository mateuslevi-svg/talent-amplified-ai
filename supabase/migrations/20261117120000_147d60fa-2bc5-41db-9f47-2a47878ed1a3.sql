-- ============================================================================
-- Avaliação de Perfil Comportamental (instrumento próprio, inspirado em DISC)
-- ============================================================================
-- Resumo:
--   * Instrumento próprio da Amplify Talentos, em desenvolvimento, inspirado
--     nas dimensões D (Dominância) / I (Influência) / S (Estabilidade) /
--     C (Conformidade). NÃO é um teste psicológico validado ou certificado.
--   * Versões do instrumento são imutáveis após publicadas; revisões geram
--     novas versões (histórico preservado).
--   * Cálculo determinístico no servidor (funções SECURITY DEFINER), sem
--     escolha de "perfil predominante" — as 4 dimensões são independentes.
--   * Escrita de tentativas/respostas/resultados só acontece através das
--     funções RPC abaixo (nenhuma policy de INSERT/UPDATE é concedida à role
--     authenticated nessas tabelas) — a gravação depende sempre de respostas
--     validadas no servidor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Configuração por vaga
-- ----------------------------------------------------------------------------
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS requires_behavioral_assessment boolean NOT NULL DEFAULT false;
-- Vagas existentes ficam automaticamente desativadas (DEFAULT false).

-- ----------------------------------------------------------------------------
-- 2. Versões do instrumento
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.behavioral_instrument_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_number integer NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  methodology_notes text NOT NULL,
  calculation_rule text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  published_by uuid,
  archived_at timestamptz,
  UNIQUE (version_number)
);

ALTER TABLE public.behavioral_instrument_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "biv_select_published_or_superadmin" ON public.behavioral_instrument_versions;
CREATE POLICY "biv_select_published_or_superadmin" ON public.behavioral_instrument_versions
  FOR SELECT TO authenticated
  USING (status = 'published' OR public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "biv_superadmin_write" ON public.behavioral_instrument_versions;
CREATE POLICY "biv_superadmin_write" ON public.behavioral_instrument_versions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ----------------------------------------------------------------------------
-- 3. Itens (afirmações) de cada versão
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.behavioral_instrument_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.behavioral_instrument_versions(id) ON DELETE CASCADE,
  item_code text NOT NULL,
  dimension text NOT NULL CHECK (dimension IN ('D', 'I', 'S', 'C')),
  order_index integer NOT NULL,
  statement text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, item_code),
  UNIQUE (version_id, order_index)
);

CREATE INDEX IF NOT EXISTS idx_bii_version ON public.behavioral_instrument_items(version_id);

ALTER TABLE public.behavioral_instrument_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bii_select" ON public.behavioral_instrument_items;
CREATE POLICY "bii_select" ON public.behavioral_instrument_items
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.behavioral_instrument_versions v
      WHERE v.id = behavioral_instrument_items.version_id AND v.status = 'published'
    )
  );

DROP POLICY IF EXISTS "bii_superadmin_write" ON public.behavioral_instrument_items;
CREATE POLICY "bii_superadmin_write" ON public.behavioral_instrument_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- Imutabilidade: itens só podem ser alterados enquanto a versão é 'draft'.
CREATE OR REPLACE FUNCTION public.fn_guard_items_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version_id uuid;
  v_status text;
BEGIN
  v_version_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.version_id ELSE NEW.version_id END;
  SELECT status INTO v_status FROM public.behavioral_instrument_versions WHERE id = v_version_id;
  IF v_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'behavioral_instrument_items: versão % não está em rascunho (status atual: %); itens de uma versão publicada/arquivada são imutáveis', v_version_id, v_status;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_items_immutable ON public.behavioral_instrument_items;
CREATE TRIGGER trg_items_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON public.behavioral_instrument_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_items_immutable();

-- ----------------------------------------------------------------------------
-- 4. Textos de interpretação (revisáveis mesmo após publicação, pois não
--    afetam o cálculo nem a validade histórica do resultado — apenas apoiam
--    a leitura humana do RH).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.behavioral_instrument_interpretations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.behavioral_instrument_versions(id) ON DELETE CASCADE,
  dimension text NOT NULL CHECK (dimension IN ('D', 'I', 'S', 'C')),
  description text NOT NULL,
  suggested_questions text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, dimension)
);

ALTER TABLE public.behavioral_instrument_interpretations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bint_select" ON public.behavioral_instrument_interpretations;
CREATE POLICY "bint_select" ON public.behavioral_instrument_interpretations
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.behavioral_instrument_versions v
      WHERE v.id = behavioral_instrument_interpretations.version_id AND v.status = 'published'
    )
  );

DROP POLICY IF EXISTS "bint_superadmin_write" ON public.behavioral_instrument_interpretations;
CREATE POLICY "bint_superadmin_write" ON public.behavioral_instrument_interpretations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ----------------------------------------------------------------------------
-- 5. Tentativas (uma por candidato por versão — reaproveitável entre vagas)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.behavioral_assessment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL,
  version_id uuid NOT NULL REFERENCES public.behavioral_instrument_versions(id),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  last_updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (candidate_id, version_id)
);

CREATE INDEX IF NOT EXISTS idx_baa_candidate ON public.behavioral_assessment_attempts(candidate_id);

-- Vínculo da candidatura com a tentativa usada (precisa existir já aqui, pois
-- as policies de "RH da empresa" abaixo e na seção de resultados consultam
-- applications.behavioral_attempt_id).
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS behavioral_attempt_id uuid REFERENCES public.behavioral_assessment_attempts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_applications_behavioral_attempt ON public.applications(behavioral_attempt_id);

ALTER TABLE public.behavioral_assessment_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "baa_select_self" ON public.behavioral_assessment_attempts;
CREATE POLICY "baa_select_self" ON public.behavioral_assessment_attempts
  FOR SELECT TO authenticated
  USING (candidate_id = auth.uid());

DROP POLICY IF EXISTS "baa_select_company" ON public.behavioral_assessment_attempts;
CREATE POLICY "baa_select_company" ON public.behavioral_assessment_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.jobs j ON j.id = a.job_id
      WHERE a.behavioral_attempt_id = behavioral_assessment_attempts.id
        AND j.company_id = public.get_user_company_id(auth.uid())
    )
  );

DROP POLICY IF EXISTS "baa_superadmin_all" ON public.behavioral_assessment_attempts;
CREATE POLICY "baa_superadmin_all" ON public.behavioral_assessment_attempts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- Nenhuma policy de INSERT/UPDATE para "authenticated": a criação/avanço de
-- tentativas só ocorre via as funções RPC SECURITY DEFINER desta migration.

-- ----------------------------------------------------------------------------
-- 6. Respostas (uma por item por tentativa)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.behavioral_assessment_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.behavioral_assessment_attempts(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.behavioral_instrument_items(id),
  value smallint NOT NULL CHECK (value BETWEEN 1 AND 5),
  answered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_bar_attempt ON public.behavioral_assessment_responses(attempt_id);

ALTER TABLE public.behavioral_assessment_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bar_select_self" ON public.behavioral_assessment_responses;
CREATE POLICY "bar_select_self" ON public.behavioral_assessment_responses
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.behavioral_assessment_attempts att
      WHERE att.id = behavioral_assessment_responses.attempt_id AND att.candidate_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "bar_superadmin_all" ON public.behavioral_assessment_responses;
CREATE POLICY "bar_superadmin_all" ON public.behavioral_assessment_responses
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
-- RH NÃO tem acesso de leitura às respostas item a item — apenas aos índices
-- agregados em behavioral_assessment_results (ver seção 7).

-- ----------------------------------------------------------------------------
-- 7. Resultados calculados (um por tentativa concluída)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.behavioral_assessment_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL UNIQUE REFERENCES public.behavioral_assessment_attempts(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.behavioral_instrument_versions(id),
  index_d numeric(5,2) NOT NULL,
  index_i numeric(5,2) NOT NULL,
  index_s numeric(5,2) NOT NULL,
  index_c numeric(5,2) NOT NULL,
  calculation_rule text NOT NULL,
  calculated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.behavioral_assessment_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bares_select_self" ON public.behavioral_assessment_results;
CREATE POLICY "bares_select_self" ON public.behavioral_assessment_results
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.behavioral_assessment_attempts att
      WHERE att.id = behavioral_assessment_results.attempt_id AND att.candidate_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "bares_select_company" ON public.behavioral_assessment_results;
CREATE POLICY "bares_select_company" ON public.behavioral_assessment_results
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.jobs j ON j.id = a.job_id
      WHERE a.behavioral_attempt_id = behavioral_assessment_results.attempt_id
        AND j.company_id = public.get_user_company_id(auth.uid())
    )
  );

DROP POLICY IF EXISTS "bares_superadmin_all" ON public.behavioral_assessment_results;
CREATE POLICY "bares_superadmin_all" ON public.behavioral_assessment_results
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ----------------------------------------------------------------------------
-- 8. Guarda do vínculo candidatura ↔ tentativa (a coluna em si foi adicionada
--    já na seção 5, antes das policies de RH que dependem dela)
-- ----------------------------------------------------------------------------
-- Mesmo que a candidatura seja inserida diretamente pelo cliente, o vínculo
-- só é aceito se a tentativa referenciada pertencer de fato ao candidato e
-- estiver concluída (defesa em profundidade além da policy de INSERT já
-- existente em applications).
CREATE OR REPLACE FUNCTION public.fn_guard_application_behavioral_attempt()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_candidate_id uuid;
  v_status text;
BEGIN
  IF NEW.behavioral_attempt_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT candidate_id, status INTO v_candidate_id, v_status
    FROM public.behavioral_assessment_attempts
    WHERE id = NEW.behavioral_attempt_id;

  IF v_candidate_id IS NULL THEN
    RAISE EXCEPTION 'behavioral_attempt_not_found';
  END IF;
  IF v_candidate_id IS DISTINCT FROM NEW.candidate_id THEN
    RAISE EXCEPTION 'behavioral_attempt_candidate_mismatch';
  END IF;
  IF v_status IS DISTINCT FROM 'completed' THEN
    RAISE EXCEPTION 'behavioral_attempt_not_completed';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_application_behavioral_attempt ON public.applications;
CREATE TRIGGER trg_application_behavioral_attempt
  BEFORE INSERT OR UPDATE ON public.applications
  FOR EACH ROW
  WHEN (NEW.behavioral_attempt_id IS NOT NULL)
  EXECUTE FUNCTION public.fn_guard_application_behavioral_attempt();

-- ----------------------------------------------------------------------------
-- 9. Ativar a opção em uma vaga exige uma versão publicada
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_guard_job_requires_published_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.behavioral_instrument_versions WHERE status = 'published') THEN
    RAISE EXCEPTION 'no_published_behavioral_version: não é possível solicitar avaliação comportamental sem uma versão publicada do instrumento';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_job_requires_published_version ON public.jobs;
CREATE TRIGGER trg_job_requires_published_version
  BEFORE INSERT OR UPDATE ON public.jobs
  FOR EACH ROW
  WHEN (NEW.requires_behavioral_assessment IS TRUE)
  EXECUTE FUNCTION public.fn_guard_job_requires_published_version();

-- ----------------------------------------------------------------------------
-- 10. Publicação / imutabilidade de versão
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_guard_version_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IS DISTINCT FROM 'draft' THEN
      RAISE EXCEPTION 'cannot_delete_non_draft_version';
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF OLD.status = 'archived' THEN
    RAISE EXCEPTION 'archived_version_immutable';
  END IF;

  IF OLD.status = 'published' THEN
    IF NEW.status NOT IN ('published', 'archived') THEN
      RAISE EXCEPTION 'published_version_immutable_status';
    END IF;
    IF NEW.version_number IS DISTINCT FROM OLD.version_number
       OR NEW.calculation_rule IS DISTINCT FROM OLD.calculation_rule
       OR NEW.methodology_notes IS DISTINCT FROM OLD.methodology_notes THEN
      RAISE EXCEPTION 'published_version_immutable_fields';
    END IF;
    IF NEW.status = 'archived' THEN
      NEW.archived_at := now();
    END IF;
    RETURN NEW;
  END IF;

  -- OLD.status = 'draft'
  IF NEW.status = 'published' THEN
    IF EXISTS (
      SELECT 1 FROM unnest(ARRAY['D', 'I', 'S', 'C']) AS dim
      WHERE NOT EXISTS (
        SELECT 1 FROM public.behavioral_instrument_items i
        WHERE i.version_id = NEW.id AND i.dimension = dim AND i.is_active
      )
    ) THEN
      RAISE EXCEPTION 'version_missing_dimension_items: todas as 4 dimensões (D, I, S, C) precisam ter ao menos um item ativo antes da publicação';
    END IF;
    NEW.published_at := now();
    NEW.published_by := auth.uid();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_version_update_guard ON public.behavioral_instrument_versions;
CREATE TRIGGER trg_version_update_guard
  BEFORE UPDATE ON public.behavioral_instrument_versions
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_version_mutation();

DROP TRIGGER IF EXISTS trg_version_delete_guard ON public.behavioral_instrument_versions;
CREATE TRIGGER trg_version_delete_guard
  BEFORE DELETE ON public.behavioral_instrument_versions
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_version_mutation();

-- ----------------------------------------------------------------------------
-- 11. Funções RPC — único caminho de escrita para tentativas/respostas/resultados
-- ----------------------------------------------------------------------------

-- 11.1 Inicia ou retoma a tentativa do candidato autenticado para a versão
--      publicada atual. Idempotente: chamar de novo retorna o mesmo estado
--      (em andamento com respostas salvas, ou já concluída para reaproveitar).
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
  IF v_job IS NULL THEN
    RAISE EXCEPTION 'job_not_found';
  END IF;
  IF NOT v_job.requires_behavioral_assessment THEN
    RAISE EXCEPTION 'assessment_not_enabled_for_job';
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

  SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'item_code', i.item_code,
        'dimension', i.dimension,
        'order_index', i.order_index,
        'statement', i.statement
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

-- 11.2 Salva (upsert) um lote de respostas. Valida cada item contra a versão
--      da tentativa e o valor (1 a 5) antes de gravar qualquer coisa.
--      Tolerante a repetição: reenviar a mesma resposta apenas a sobrescreve.
CREATE OR REPLACE FUNCTION public.save_behavioral_responses(p_attempt_id uuid, p_responses jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_attempt record;
  v_entry jsonb;
  v_item_id uuid;
  v_value int;
  v_valid_count int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_attempt FROM public.behavioral_assessment_attempts WHERE id = p_attempt_id;
  IF v_attempt IS NULL OR v_attempt.candidate_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'attempt_not_found';
  END IF;
  IF v_attempt.status IS DISTINCT FROM 'in_progress' THEN
    RAISE EXCEPTION 'attempt_not_editable';
  END IF;

  IF jsonb_typeof(p_responses) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid_payload';
  END IF;

  -- Valida tudo antes de gravar qualquer coisa (tudo ou nada).
  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_responses) LOOP
    IF (v_entry->>'item_id') IS NULL THEN
      RAISE EXCEPTION 'invalid_item_id';
    END IF;
    v_item_id := (v_entry->>'item_id')::uuid;
    v_value := NULLIF(v_entry->>'value', '')::int;

    IF v_value IS NULL OR v_value < 1 OR v_value > 5 THEN
      RAISE EXCEPTION 'invalid_value_for_item_%', v_item_id;
    END IF;

    SELECT count(*) INTO v_valid_count FROM public.behavioral_instrument_items
      WHERE id = v_item_id AND version_id = v_attempt.version_id AND is_active = true;
    IF v_valid_count = 0 THEN
      RAISE EXCEPTION 'invalid_item_%', v_item_id;
    END IF;
  END LOOP;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_responses) LOOP
    v_item_id := (v_entry->>'item_id')::uuid;
    v_value := (v_entry->>'value')::int;
    INSERT INTO public.behavioral_assessment_responses (attempt_id, item_id, value)
    VALUES (p_attempt_id, v_item_id, v_value)
    ON CONFLICT (attempt_id, item_id) DO UPDATE SET value = EXCLUDED.value, answered_at = now();
  END LOOP;

  UPDATE public.behavioral_assessment_attempts
    SET last_updated_at = now()
    WHERE id = p_attempt_id;

  RETURN jsonb_build_object('ok', true, 'saved', jsonb_array_length(p_responses));
END;
$$;

-- 11.3 Conclui a tentativa: valida completude, calcula os 4 índices
--      (determinístico, dimensões independentes) e grava o resultado.
--      Idempotente: se já concluída, apenas retorna o resultado existente.
CREATE OR REPLACE FUNCTION public.complete_behavioral_attempt(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_attempt record;
  v_result record;
  v_total_items int;
  v_answered_items int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_attempt FROM public.behavioral_assessment_attempts WHERE id = p_attempt_id;
  IF v_attempt IS NULL OR v_attempt.candidate_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'attempt_not_found';
  END IF;

  IF v_attempt.status = 'completed' THEN
    SELECT * INTO v_result FROM public.behavioral_assessment_results WHERE attempt_id = p_attempt_id;
    RETURN jsonb_build_object(
      'ok', true, 'already_completed', true,
      'index_d', v_result.index_d, 'index_i', v_result.index_i,
      'index_s', v_result.index_s, 'index_c', v_result.index_c,
      'completed_at', v_attempt.completed_at
    );
  END IF;

  SELECT count(*) INTO v_total_items FROM public.behavioral_instrument_items
    WHERE version_id = v_attempt.version_id AND is_active = true;

  SELECT count(*) INTO v_answered_items FROM public.behavioral_assessment_responses r
    JOIN public.behavioral_instrument_items i ON i.id = r.item_id
    WHERE r.attempt_id = p_attempt_id AND i.version_id = v_attempt.version_id AND i.is_active = true;

  IF v_total_items = 0 OR v_answered_items < v_total_items THEN
    RAISE EXCEPTION 'incomplete_responses: % de % respondidas', v_answered_items, v_total_items;
  END IF;

  INSERT INTO public.behavioral_assessment_results
    (attempt_id, version_id, index_d, index_i, index_s, index_c, calculation_rule)
  SELECT
    p_attempt_id,
    v_attempt.version_id,
    ROUND((((AVG(r.value) FILTER (WHERE i.dimension = 'D')) - 1) / 4) * 100, 2),
    ROUND((((AVG(r.value) FILTER (WHERE i.dimension = 'I')) - 1) / 4) * 100, 2),
    ROUND((((AVG(r.value) FILTER (WHERE i.dimension = 'S')) - 1) / 4) * 100, 2),
    ROUND((((AVG(r.value) FILTER (WHERE i.dimension = 'C')) - 1) / 4) * 100, 2),
    (SELECT calculation_rule FROM public.behavioral_instrument_versions WHERE id = v_attempt.version_id)
  FROM public.behavioral_assessment_responses r
  JOIN public.behavioral_instrument_items i ON i.id = r.item_id
  WHERE r.attempt_id = p_attempt_id
  ON CONFLICT (attempt_id) DO NOTHING;

  UPDATE public.behavioral_assessment_attempts
    SET status = 'completed', completed_at = now(), last_updated_at = now()
    WHERE id = p_attempt_id;

  SELECT * INTO v_result FROM public.behavioral_assessment_results WHERE attempt_id = p_attempt_id;

  RETURN jsonb_build_object(
    'ok', true, 'already_completed', false,
    'index_d', v_result.index_d, 'index_i', v_result.index_i,
    'index_s', v_result.index_s, 'index_c', v_result.index_c,
    'completed_at', v_result.calculated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.start_behavioral_attempt(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_behavioral_responses(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_behavioral_attempt(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_behavioral_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_behavioral_responses(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_behavioral_attempt(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 12. Seed — Versão 1 (rascunho), 24 afirmações (6 por dimensão), para
--     revisão interna. Permanece 'draft' até ativação explícita por
--     superadmin (ver GestaoAvaliacaoComportamental, ou publicar via SQL
--     indicado no procedimento de entrega).
-- ----------------------------------------------------------------------------
INSERT INTO public.behavioral_instrument_versions (version_number, status, methodology_notes, calculation_rule)
SELECT
  1,
  'draft',
  'Instrumento próprio da Amplify Talentos, inspirado nas dimensões D-I-S-C, ainda em desenvolvimento e sujeito a revisão metodológica. Não é um teste psicológico validado, certificado ou clinicamente padronizado. Os índices gerados representam exclusivamente as respostas do candidato a este questionário específico (24 afirmações, escala de concordância de 1 a 5) e servem como ponto de partida para conversas na entrevista — nunca como critério isolado de aprovação ou reprovação. Qualquer alegação futura de validação, precisão preditiva ou equivalência a instrumentos psicométricos reconhecidos exigirá estudo e documentação própria que a sustente.',
  'Para cada dimensão (D, I, S, C), calcula-se a média das respostas (escala 1 a 5) dos itens ativos dessa dimensão e converte-se para um índice de 0 a 100 pela fórmula: índice = ((média - 1) / 4) × 100. As quatro dimensões são calculadas de forma independente — não há cálculo de um "perfil predominante" único, e eventuais empates entre dimensões são apresentados como empates.'
WHERE NOT EXISTS (SELECT 1 FROM public.behavioral_instrument_versions WHERE version_number = 1);

-- Itens — ordem de apresentação intercalada entre dimensões (D,I,S,C,D,I,S,C,...)
-- para reduzir previsibilidade, mas com item_code estável por dimensão (D1..D6 etc.).
WITH v AS (
  SELECT id AS version_id FROM public.behavioral_instrument_versions WHERE version_number = 1
),
items(item_code, dimension, order_index, statement) AS (
  VALUES
    ('D1', 'D', 1,  'Prefiro tomar decisões rapidamente, mesmo com informações incompletas.'),
    ('I1', 'I', 2,  'Gosto de conhecer pessoas novas no ambiente de trabalho.'),
    ('S1', 'S', 3,  'Prefiro seguir uma rotina de trabalho previsível.'),
    ('C1', 'C', 4,  'Prefiro seguir processos e padrões já definidos.'),
    ('D2', 'D', 5,  'Sinto-me à vontade para assumir a liderança em situações desafiadoras.'),
    ('I2', 'I', 6,  'Prefiro conversar com outras pessoas para resolver um problema, em vez de pensar sozinho(a).'),
    ('S2', 'S', 7,  'Gosto de concluir uma tarefa antes de iniciar outra.'),
    ('C2', 'C', 8,  'Reviso meu trabalho com atenção antes de considerá-lo concluído.'),
    ('D3', 'D', 9,  'Gosto de definir metas ambiciosas e buscar resultados rapidamente.'),
    ('I3', 'I', 10, 'Costumo manter o clima do time leve e motivado.'),
    ('S3', 'S', 11, 'Mantenho um ritmo de trabalho constante, mesmo sob pressão.'),
    ('C3', 'C', 12, 'Gosto de analisar dados e detalhes antes de tomar uma decisão.'),
    ('D4', 'D', 13, 'Prefiro ir direto ao ponto nas conversas de trabalho.'),
    ('I4', 'I', 14, 'Sinto-me confortável apresentando ideias para um grupo.'),
    ('S4', 'S', 15, 'Prefiro ambientes de trabalho estáveis, com poucas mudanças repentinas.'),
    ('C4', 'C', 16, 'Prefiro receber instruções claras e específicas sobre o que é esperado.'),
    ('D5', 'D', 17, 'Costumo propor mudanças quando percebo que algo pode ser mais eficiente.'),
    ('I5', 'I', 18, 'Gosto de compartilhar meu entusiasmo com a equipe sobre novos projetos.'),
    ('S5', 'S', 19, 'Costumo ouvir com atenção antes de me posicionar em uma discussão.'),
    ('C5', 'C', 20, 'Costumo organizar minhas tarefas em listas ou planos estruturados.'),
    ('D6', 'D', 21, 'Sinto-me confortável discordando abertamente quando necessário no trabalho.'),
    ('I6', 'I', 22, 'Prefiro ambientes de trabalho com bastante interação social.'),
    ('S6', 'S', 23, 'Sinto-me confortável colaborando nos bastidores, sem buscar destaque.'),
    ('C6', 'C', 24, 'Sinto-me mais seguro(a) quando sigo regras e procedimentos estabelecidos.')
)
INSERT INTO public.behavioral_instrument_items (version_id, item_code, dimension, order_index, statement)
SELECT v.version_id, items.item_code, items.dimension, items.order_index, items.statement
FROM v, items
WHERE NOT EXISTS (
  SELECT 1 FROM public.behavioral_instrument_items bi
  WHERE bi.version_id = v.version_id AND bi.item_code = items.item_code
);

-- Interpretações por dimensão (hipóteses para a entrevista, nunca veredito).
WITH v AS (
  SELECT id AS version_id FROM public.behavioral_instrument_versions WHERE version_number = 1
),
interp(dimension, description, suggested_questions) AS (
  VALUES
    ('D',
     'Reflete as respostas do candidato a afirmações sobre tomada de decisão rápida, assertividade e preferência por ritmo acelerado diante de desafios. Um índice mais alto sugere, como hipótese a explorar na entrevista, maior conforto em decidir e agir com autonomia; um índice mais baixo sugere preferência por mais cautela ou deliberação antes de agir. Não indica, por si só, competência, desempenho ou adequação à vaga.',
     ARRAY[
       'Conte sobre uma decisão importante que você tomou rapidamente no trabalho. O que levou em conta?',
       'Como você se sente ao precisar decidir algo sem ter todas as informações?',
       'Descreva uma situação em que discordou de um colega ou gestor. Como conduziu isso?'
     ]),
    ('I',
     'Reflete as respostas do candidato a afirmações sobre comunicação, sociabilidade e entusiasmo ao interagir com outras pessoas no trabalho. Um índice mais alto sugere, como hipótese a explorar na entrevista, maior conforto em ambientes sociais e na comunicação com grupos; um índice mais baixo sugere preferência por interações mais pontuais ou reservadas. Não indica, por si só, competência, desempenho ou adequação à vaga.',
     ARRAY[
       'Como você costuma se apresentar ou se integrar a um time novo?',
       'Descreva uma situação em que precisou convencer um grupo sobre uma ideia.',
       'Em que tipo de ambiente de trabalho você se sente mais produtivo: mais social ou mais tranquilo?'
     ]),
    ('S',
     'Reflete as respostas do candidato a afirmações sobre estabilidade, ritmo constante, paciência e cooperação. Um índice mais alto sugere, como hipótese a explorar na entrevista, preferência por rotinas previsíveis e colaboração discreta; um índice mais baixo sugere maior conforto com mudanças frequentes e ritmos variáveis. Não indica, por si só, competência, desempenho ou adequação à vaga.',
     ARRAY[
       'Como você reage quando a rotina do dia muda de forma inesperada?',
       'Conte sobre uma situação em que precisou manter o ritmo de trabalho sob pressão.',
       'Como você costuma colaborar com colegas em tarefas de equipe?'
     ]),
    ('C',
     'Reflete as respostas do candidato a afirmações sobre atenção a detalhes, organização e preferência por regras e processos definidos. Um índice mais alto sugere, como hipótese a explorar na entrevista, maior conforto com estrutura e revisão cuidadosa; um índice mais baixo sugere maior flexibilidade em relação a processos e menor apego a regras fixas. Não indica, por si só, competência, desempenho ou adequação à vaga.',
     ARRAY[
       'Como você organiza suas tarefas quando tem várias prioridades ao mesmo tempo?',
       'Conte sobre uma situação em que seguir um processo definido foi importante para o resultado.',
       'Como você se sente em relação a instruções pouco detalhadas? Como lida com isso?'
     ])
)
INSERT INTO public.behavioral_instrument_interpretations (version_id, dimension, description, suggested_questions)
SELECT v.version_id, interp.dimension, interp.description, interp.suggested_questions
FROM v, interp
WHERE NOT EXISTS (
  SELECT 1 FROM public.behavioral_instrument_interpretations bint
  WHERE bint.version_id = v.version_id AND bint.dimension = interp.dimension
);
