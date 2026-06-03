
-- 1) Companies: revoke billing/stripe columns from anonymous
REVOKE SELECT (stripe_customer_id, stripe_subscription_id, subscription_status, plan_code, current_period_end, canceled_at, trial_ends_at) ON public.companies FROM anon;

-- 2) Plans: revoke internal stripe IDs from anon AND authenticated (backend uses service role)
REVOKE SELECT (stripe_price_id, stripe_price_id_yearly, stripe_product_id) ON public.plans FROM anon;
REVOKE SELECT (stripe_price_id, stripe_price_id_yearly, stripe_product_id) ON public.plans FROM authenticated;

-- 3) company_invitations: drop anon-broad policy; create token-based RPC
DROP POLICY IF EXISTS invitations_public_token_read ON public.company_invitations;

CREATE OR REPLACE FUNCTION public.get_invitation_by_token(_token uuid)
RETURNS TABLE (
  id uuid,
  company_id uuid,
  email text,
  role text,
  status text,
  expires_at timestamptz,
  company_name text,
  company_logo_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.id, i.company_id, i.email, i.role::text, i.status::text, i.expires_at, c.name, c.logo_url
  FROM public.company_invitations i
  LEFT JOIN public.companies c ON c.id = i.company_id
  WHERE i.token = _token
    AND i.status = 'pending'
    AND i.expires_at > now()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_invitation_by_token(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invitation_by_token(uuid) TO anon, authenticated;

-- 4) Storage: remove overly permissive resume policies
DROP POLICY IF EXISTS candidates_read_own_resumes ON storage.objects;
DROP POLICY IF EXISTS candidates_update_own_resumes ON storage.objects;
DROP POLICY IF EXISTS candidates_delete_own_resumes ON storage.objects;
DROP POLICY IF EXISTS candidates_upload_resumes ON storage.objects;

-- Ensure upload policy enforces ownership path
DROP POLICY IF EXISTS resume_upload ON storage.objects;
CREATE POLICY resume_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 5) user_roles: restrict admin-all so admins cannot escalate to super_admin and can only manage same-company users
DROP POLICY IF EXISTS roles_admin_all ON public.user_roles;
CREATE POLICY roles_admin_company_manage ON public.user_roles
  FOR ALL
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND role <> 'super_admin'::app_role
    AND user_id IN (
      SELECT p.id FROM public.profiles p
      WHERE p.company_id = get_user_company_id(auth.uid())
    )
  )
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role)
    AND role <> 'super_admin'::app_role
    AND user_id IN (
      SELECT p.id FROM public.profiles p
      WHERE p.company_id = get_user_company_id(auth.uid())
    )
  );
