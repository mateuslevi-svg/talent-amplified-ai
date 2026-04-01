
-- Company plans table
CREATE TABLE public.company_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE UNIQUE,
  plan_name text NOT NULL DEFAULT 'free',
  max_jobs integer NOT NULL DEFAULT 3,
  max_candidates_per_job integer NOT NULL DEFAULT 50,
  max_ai_analyses_per_month integer NOT NULL DEFAULT 10,
  ai_analyses_used integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.company_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "plan_own_read" ON public.company_plans
  FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'));

CREATE POLICY "plan_super_admin_all" ON public.company_plans
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'));

-- Company audit logs table
CREATE TABLE public.company_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.company_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "logs_company_read" ON public.company_audit_logs
  FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'));

CREATE POLICY "logs_insert" ON public.company_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (company_id = get_user_company_id(auth.uid()));

-- Function: self-service company registration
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
SET search_path = public
AS $$
DECLARE
  _company_id uuid;
  _user_id uuid := auth.uid();
  _existing_company uuid;
BEGIN
  -- Check user is authenticated
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Check user doesn't already belong to a company
  SELECT company_id INTO _existing_company FROM public.profiles WHERE id = _user_id;
  IF _existing_company IS NOT NULL THEN
    RAISE EXCEPTION 'User already belongs to a company';
  END IF;

  -- Check slug uniqueness
  IF EXISTS (SELECT 1 FROM public.companies WHERE slug = _slug) THEN
    RAISE EXCEPTION 'Company slug already taken';
  END IF;

  -- Create company
  INSERT INTO public.companies (name, slug, industry, city, state, website)
  VALUES (_company_name, _slug, _industry, _city, _state, _website)
  RETURNING id INTO _company_id;

  -- Link user to company
  UPDATE public.profiles SET company_id = _company_id WHERE id = _user_id;

  -- Grant empresa role (remove candidato if present)
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'candidato';
  INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'empresa')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Create free plan
  INSERT INTO public.company_plans (company_id) VALUES (_company_id);

  -- Log
  INSERT INTO public.company_audit_logs (company_id, user_id, action, entity_type, entity_id)
  VALUES (_company_id, _user_id, 'company_created', 'company', _company_id);

  RETURN _company_id;
END;
$$;
