CREATE OR REPLACE FUNCTION public.get_public_platform_stats()
RETURNS TABLE (
  job_count bigint,
  candidate_count bigint,
  company_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT COUNT(*) FROM public.jobs WHERE status = 'publicada') AS job_count,
    (SELECT COUNT(*) FROM public.profiles) AS candidate_count,
    (SELECT COUNT(*) FROM public.companies) AS company_count;
$$;