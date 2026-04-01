
-- Update register_company to set trial
CREATE OR REPLACE FUNCTION public.register_company(
  _company_name text,
  _slug text,
  _industry text DEFAULT NULL,
  _city text DEFAULT NULL,
  _state text DEFAULT NULL,
  _website text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _company_id uuid;
  _user_id uuid := auth.uid();
  _existing_company uuid;
  _trial_end timestamptz := now() + interval '14 days';
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT company_id INTO _existing_company FROM public.profiles WHERE id = _user_id;
  IF _existing_company IS NOT NULL THEN
    RAISE EXCEPTION 'User already belongs to a company';
  END IF;

  IF EXISTS (SELECT 1 FROM public.companies WHERE slug = _slug) THEN
    RAISE EXCEPTION 'Company slug already taken';
  END IF;

  -- Create company with trial
  INSERT INTO public.companies (name, slug, industry, city, state, website, plan_code, subscription_status, subscription_active, trial_ends_at)
  VALUES (_company_name, _slug, _industry, _city, _state, _website, 'growth', 'trialing', true, _trial_end)
  RETURNING id INTO _company_id;

  UPDATE public.profiles SET company_id = _company_id WHERE id = _user_id;

  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'candidato';
  INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'empresa')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Create plan with Growth limits for trial
  INSERT INTO public.company_plans (company_id, plan_name, max_jobs, max_candidates_per_job, max_ai_analyses_per_month, expires_at)
  VALUES (_company_id, 'growth', 20, 500, 100, _trial_end);

  INSERT INTO public.company_audit_logs (company_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (_company_id, _user_id, 'company_created', 'company', _company_id, jsonb_build_object('trial_ends_at', _trial_end));

  RETURN _company_id;
END;
$function$;

-- Update can_company_access to properly handle trial expiry
CREATE OR REPLACE FUNCTION public.can_company_access(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    (SELECT
      CASE
        WHEN c.plan_code = 'starter' AND c.subscription_status = 'free' THEN true
        WHEN c.subscription_status = 'active' THEN true
        WHEN c.subscription_status = 'trialing' AND c.trial_ends_at > now() THEN true
        WHEN c.subscription_status = 'past_due' AND c.current_period_end > now() THEN true
        ELSE false
      END
    FROM public.companies c WHERE c.id = _company_id),
    false
  )
$function$;
