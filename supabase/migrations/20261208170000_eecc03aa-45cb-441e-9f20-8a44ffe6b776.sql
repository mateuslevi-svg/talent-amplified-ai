-- ----------------------------------------------------------------------------
-- Candidatura sem etapa do funil: a etapa inicial era resolvida só no
-- navegador do candidato, e uma falha nessa consulta (rede instável no
-- celular, por exemplo) resultava em stage_id vazio — a candidatura existia
-- mas não aparecia em nenhuma coluna do pipeline. Agora o banco define a
-- etapa inicial quando o cliente não informa uma.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_set_application_default_stage()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.stage_id IS NULL THEN
    SELECT ps.id INTO NEW.stage_id
    FROM public.pipeline_stages ps
    JOIN public.jobs j ON j.company_id = ps.company_id
    WHERE j.id = NEW.job_id
    ORDER BY ps.is_default_initial DESC, ps.order_index ASC
    LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_application_default_stage ON public.applications;
CREATE TRIGGER trg_set_application_default_stage
  BEFORE INSERT ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_application_default_stage();

-- Reparo das candidaturas já criadas sem etapa válida (somente as ainda em
-- "candidatura_recebida", para não desfazer o progresso de ninguém).
UPDATE public.applications a
SET stage_id = (
  SELECT ps.id
  FROM public.pipeline_stages ps
  JOIN public.jobs j ON j.company_id = ps.company_id
  WHERE j.id = a.job_id
  ORDER BY ps.is_default_initial DESC, ps.order_index ASC
  LIMIT 1
)
WHERE a.stage = 'candidatura_recebida'
  AND (
    a.stage_id IS NULL
    OR NOT EXISTS (
         SELECT 1 FROM public.pipeline_stages ps2
         JOIN public.jobs j2 ON j2.company_id = ps2.company_id
         WHERE j2.id = a.job_id AND ps2.id = a.stage_id
       )
  );
