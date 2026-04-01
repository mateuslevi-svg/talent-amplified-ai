
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Function to reset AI usage counters monthly
CREATE OR REPLACE FUNCTION public.reset_ai_analyses_monthly()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.company_plans
  SET ai_analyses_used = 0, updated_at = now()
  WHERE ai_analyses_used > 0;
END;
$$;
